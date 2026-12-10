import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { apiFieldNames, normalizeApiFields } from './api-service';
import { generateTotp, normalizeTotp, totpFieldNames } from './totp';

export type VaultKind = 'login' | 'card' | 'api';
export type VaultEntry = { id: string; revision: number; kind: VaultKind; label: string; enabled: boolean; updatedAt: string; fields: Record<string,string> };
export class VaultError extends Error { constructor(public status: number, message: string) { super(message); } }
const requiredCardFields = ['holder','number','month','year'];
const fields = { login: ['username','password','url',...totpFieldNames], card: [...requiredCardFields,'cvc'], api: apiFieldNames };
const privateFields = new Set(['password','number','key','totpSecret']);
const invalid = (message: string): never => {throw new VaultError(400,message);};
const prefix = (id: string) => 'VAULT_'+id.replaceAll('-','').toUpperCase();

/** One server writer; atomic replacement lets independent workers read a complete generation. */
export class SharedVault {
  private readonly dataPath: string;
  private readonly keyPath: string;
  constructor(private readonly directory = process.env.OPENTEAM_VAULT_DIR ?? '/var/lib/openteam-vault') {
    this.dataPath=join(directory,'vault.enc'); this.keyPath=join(directory,'master.key');
  }
  private key(create=false) {
    if(!existsSync(this.keyPath)) {
      if(!create || existsSync(this.dataPath)) throw new VaultError(503,'Der Tresorschlüssel ist nicht verfügbar.');
      mkdirSync(this.directory,{recursive:true,mode:0o700});
      try {const fd=openSync(this.keyPath,'wx',0o600);try{writeFileSync(fd,randomBytes(32));fsyncSync(fd);}finally{closeSync(fd);}}
      catch(error: any) {if(error.code!=='EEXIST')throw error;}
    }
    const key=readFileSync(this.keyPath);
    if(key.length!==32)throw new VaultError(503,'Der Tresorschlüssel ist ungültig.');
    return key;
  }
  private read(): VaultEntry[] {
    if(!existsSync(this.dataPath))return [];
    try {
      const envelope=JSON.parse(readFileSync(this.dataPath,'utf8'));
      if(envelope.version!==1)throw new Error('version');
      const decipher=createDecipheriv('aes-256-gcm',this.key(),Buffer.from(envelope.nonce,'base64'));
      decipher.setAAD(Buffer.from('OpenTeam shared vault v1'));
      decipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
      const entries=JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.data,'base64')),decipher.final()]).toString('utf8'));
      if(!Array.isArray(entries))throw new Error('format');
      return entries;
    } catch {throw new VaultError(503,'Der Tresor konnte nicht entschlüsselt werden. Vorhandene Daten bleiben unverändert.');}
  }
  private write(entries: VaultEntry[]) {
    const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key(true),nonce);
    cipher.setAAD(Buffer.from('OpenTeam shared vault v1'));
    const data=Buffer.concat([cipher.update(JSON.stringify(entries),'utf8'),cipher.final()]);
    const envelope={version:1,nonce:nonce.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')};
    const temp=join(this.directory,randomUUID()+'.tmp');
    const fd=openSync(temp,'wx',0o600);
    try {writeFileSync(fd,JSON.stringify(envelope));fsyncSync(fd);}finally{closeSync(fd);}
    renameSync(temp,this.dataPath);
    if(process.platform!=='win32'){const dir=openSync(this.directory,'r');try{fsyncSync(dir);}finally{closeSync(dir);}}
  }
  private summary(entry: VaultEntry) {
    return {id:entry.id,revision:entry.revision,kind:entry.kind,label:entry.label,enabled:entry.enabled,updatedAt:entry.updatedAt,
      ...(entry.kind==='login'?{totpEnabled:entry.fields.totpEnabled==='true'}:{}),
      ...(entry.kind==='api'?{service:entry.fields.service,baseUrl:entry.fields.baseUrl||'',description:entry.fields.description||'',configured:entry.fields.service==='2captcha'||!!entry.fields.baseUrl}:{}),
      hint:entry.kind==='card' ? '•••• '+(entry.fields.number??'').slice(-4) : entry.kind==='api' ? entry.fields.service : entry.fields.url,
      variables:Object.fromEntries(Object.keys(entry.fields).filter(k=>k!=='service').map(k=>[k,prefix(entry.id)+'_'+k.toUpperCase()]))};
  }
  list() {return this.read().map(entry=>this.summary(entry));}
  reveal(id:string) {const entry=this.read().find(e=>e.id===id);if(!entry)throw new VaultError(404,'Eintrag nicht gefunden.');return entry;}
  totp(id:string) {const entry=this.reveal(id);if(entry.kind!=='login')throw new VaultError(400,'2FA gehört zu einem Zugang.');try{return generateTotp(entry.fields);}catch(error){throw new VaultError(400,(error as Error).message);}}
  save(input:unknown,id?:string) {
    if(!input || typeof input!=='object' || Array.isArray(input))return invalid('Eintrag fehlt.');
    const value=input as Record<string,unknown>, entries=this.read(), old=id?entries.find(e=>e.id===id):undefined;
    if(id&&!old)throw new VaultError(404,'Eintrag nicht gefunden.');
    if(old && value.revision!==old.revision)throw new VaultError(409,'Der Eintrag wurde inzwischen geändert. Bitte neu öffnen.');
    if(Object.keys(value).some(k=>!['label','kind','enabled','fields','revision'].includes(k)))return invalid('Unbekanntes Feld.');
    const kind=value.kind as VaultKind;
    if(!Object.hasOwn(fields,kind) || (old&&old.kind!==kind))return invalid('Ungültiger Eintragstyp.');
    if(typeof value.label!=='string'||!value.label.trim()||value.label.length>120)return invalid('Bitte eine Bezeichnung mit höchstens 120 Zeichen eingeben.');
    if(typeof value.enabled!=='boolean')return invalid('Freigabe fehlt.');
    if(!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields))return invalid('Felder fehlen.');
    let next={...(old?.fields??{})};
    for(const [name,content] of Object.entries(value.fields)) {
      if(!fields[kind].includes(name)||typeof content!=='string'||content.length>4096||content.includes('\0'))return invalid('Ungültiges Feld.');
      if(content || !privateFields.has(name)) next[name]=content;
    }
    if(kind!=='api')for(const name of kind==='login'?['username','password','url']:requiredCardFields)if(!next[name])return invalid('Bitte alle Felder ausfüllen.');
    if(kind==='api'){try{next=normalizeApiFields(next);}catch(error){return invalid((error as Error).message);}}
    if(kind==='login') {
      try {const u=new URL(next.url??'');if(u.protocol!=='https:'||u.username||u.password)throw new Error();next.url=u.origin;}catch{return invalid('Bitte eine HTTPS-Webadresse ohne Zugangsdaten eingeben.');}
      try {const settings=normalizeTotp(next);for(const field of totpFieldNames)delete next[field];Object.assign(next,settings);}catch(error){return invalid((error as Error).message);}
    }
    if(kind==='card') {
      // Unlike required secrets, an explicitly empty optional CVC removes it.
      if(next.cvc==='')delete next.cvc;
      if(next.cvc!==undefined&&!/^\d{3,4}$/.test(next.cvc))return invalid('Die CVC/CVV muss aus 3 oder 4 Ziffern bestehen.');
      next.number=(next.number??'').replace(/[ -]/g,'');
      if(!/^\d{12,19}$/.test(next.number))return invalid('Ungültige Kartennummer.');
      const digits=[...next.number].reverse().map(Number);if(digits.reduce((sum,n,i)=>sum+(i%2?(n*2>9?n*2-9:n*2):n),0)%10!==0)return invalid('Die Prüfsumme der Kartennummer stimmt nicht.');
      if(!/^(0?[1-9]|1[0-2])$/.test(next.month??'')||!/^20\d{2}$/.test(next.year??''))return invalid('Bitte Monat und vierstelliges Jahr eingeben.');
    }
    if(kind==='api'&&!['2captcha','custom'].includes(next.service??''))return invalid('Unbekannter API-Dienst.');
    if(kind==='api'&&next.service==='2captcha'&&entries.some(e=>e.id!==id&&e.kind==='api'&&e.fields.service==='2captcha'))return invalid('2Captcha ist bereits angelegt. Bitte den vorhandenen Eintrag bearbeiten.');
    if(!old&&entries.length>=200)return invalid('Der Tresor enthält bereits 200 Einträge.');
    const entry:VaultEntry={id:old?.id??randomUUID(),revision:(old?.revision??0)+1,kind,label:value.label.trim(),enabled:value.enabled,updatedAt:new Date().toISOString(),fields:next};
    this.write([...entries.filter(e=>e.id!==id),entry]);return this.summary(entry);
  }
  remove(id:string,revision:unknown) {
    const entries=this.read(),entry=entries.find(e=>e.id===id);
    if(!entry)throw new VaultError(404,'Eintrag nicht gefunden.');
    if(entry.revision!==revision)throw new VaultError(409,'Der Eintrag wurde inzwischen geändert. Bitte neu öffnen.');
    this.write(entries.filter(e=>e.id!==id));return {deleted:true};
  }
  environment() {
    const values:Record<string,string>={},index:ReturnType<SharedVault['list']>=[];
    for(const entry of this.read().filter(e=>e.enabled)) {
      const meta=this.summary(entry);index.push(meta);
      for(const [name,variable] of Object.entries(meta.variables))values[variable]=entry.fields[name]??'';
      if(entry.kind==='api'&&entry.fields.service==='2captcha')values.TWOCAPTCHA_API_KEY=entry.fields.key??'';
    }
    values.SHARED_VAULT_INDEX=JSON.stringify(index);return values;
  }
}
export const sharedVault=new SharedVault();
