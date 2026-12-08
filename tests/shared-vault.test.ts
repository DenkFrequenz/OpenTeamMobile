import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SharedVault } from '../server-extension/shared-vault';
const dirs:string[]=[];
function setup(){const dir=mkdtempSync(join(tmpdir(),'ot-vault-test-'));dirs.push(dir);return {dir,v:new SharedVault(dir)};}
afterEach(()=>{for(const d of dirs.splice(0))rmSync(d,{recursive:true,force:true});});
const input={kind:'login',label:'Testkonto',enabled:true,fields:{username:'test@example.com',password:'unique-vault-test-password',url:'https://example.com/login'}};
describe('shared credential vault',()=>{
  it('encrypts credentials at rest and excludes values from list and index',()=>{
    const {dir,v}=setup(),entry=v.save(input),text=readFileSync(join(dir,'vault.enc'),'utf8');
    expect(text).not.toContain(input.fields.password);expect(text).not.toContain(input.fields.username);
    expect(JSON.stringify(v.list())).not.toContain(input.fields.password);
    expect(v.reveal(entry.id).fields.password).toBe(input.fields.password);
    const env=v.environment();expect(env[entry.variables.password!]).toBe(input.fields.password);
    expect(env.SHARED_VAULT_INDEX).not.toContain(input.fields.password);
  });
  it('protects concurrent edits, keeps omitted passwords, revokes access and deletes durably',()=>{
    const {dir,v}=setup(),entry=v.save(input);
    const next=v.save({...input,revision:entry.revision,enabled:false,fields:{...input.fields,password:''}},entry.id);
    expect(v.reveal(entry.id).fields.password).toBe(input.fields.password);
    expect(v.environment()[entry.variables.password!]).toBeUndefined();
    expect(()=>v.remove(entry.id,entry.revision)).toThrow('inzwischen');
    v.remove(entry.id,next.revision);expect(new SharedVault(dir).list()).toEqual([]);
  });
  it('rejects tampering and missing keys without overwriting existing data',()=>{
    const {dir,v}=setup();v.save(input);const file=join(dir,'vault.enc'),original=readFileSync(file,'utf8');
    const body=JSON.parse(original);body.tag=Buffer.alloc(16).toString('base64');writeFileSync(file,JSON.stringify(body));
    expect(()=>v.list()).toThrow('entschlüsselt');expect(()=>v.save(input)).toThrow();
    writeFileSync(file,original);rmSync(join(dir,'master.key'));expect(()=>v.save(input)).toThrow();expect(readFileSync(file,'utf8')).toBe(original);
  });
  it('keeps cards without CVC compatible and validates card details',()=>{
    const {v}=setup(),card={kind:'card',label:'Testkarte',enabled:true,fields:{holder:'Test Person',number:'4242 4242 4242 4242',month:'12',year:'2030'}};
    expect(v.save(card).hint).toBe('•••• 4242');
    expect(v.reveal(v.list()[0].id).fields.cvc).toBeUndefined();
    expect(()=>v.save({...card,fields:{...card.fields,unknown:'123'}})).toThrow('Ungültiges');
    expect(()=>v.save({...card,fields:{...card.fields,number:'4242424242424243'}})).toThrow('Prüfsumme');
  });
  it('encrypts an optional CVC, reveals it only explicitly and shares it only with enabled cards',()=>{
    const {dir,v}=setup(), card={kind:'card',label:'Private Karte',enabled:false,fields:{holder:'Test Person',number:'4242424242424242',month:'12',year:'2030',cvc:'0123'}};
    const entry=v.save(card);
    expect(new SharedVault(dir).reveal(entry.id).fields.cvc).toBe('0123');
    expect(readFileSync(join(dir,'vault.enc'),'utf8')).not.toContain('"cvc":"0123"');
    expect(JSON.stringify(entry)).not.toContain('0123');
    expect(JSON.stringify(v.list())).not.toContain('0123');
    expect(v.environment()[entry.variables.cvc!]).toBeUndefined();
    const shared=v.save({...card,enabled:true,revision:entry.revision},entry.id);
    expect(v.environment()[shared.variables.cvc!]).toBe('0123');
    expect(v.environment().SHARED_VAULT_INDEX).not.toContain('0123');
    v.save({...card,enabled:false,revision:shared.revision},entry.id);
    expect(v.environment()[entry.variables.cvc!]).toBeUndefined();
  });
  it('preserves an omitted CVC but lets the owner change and remove it durably',()=>{
    const {dir,v}=setup(),card={kind:'card',label:'Testkarte',enabled:true,fields:{holder:'Test Person',number:'4242424242424242',month:'12',year:'2030'}};
    const entry=v.save({...card,fields:{...card.fields,cvc:'012'}});
    const kept=v.save({...card,revision:entry.revision},entry.id);
    expect(v.reveal(entry.id).fields.cvc).toBe('012');
    const changed=v.save({...card,revision:kept.revision,fields:{...card.fields,cvc:'0042'}},entry.id);
    expect(v.reveal(entry.id).fields.cvc).toBe('0042');
    expect(()=>v.save({...card,revision:kept.revision,fields:{...card.fields,cvc:''}},entry.id)).toThrow('inzwischen');
    v.save({...card,revision:changed.revision,fields:{...card.fields,cvc:''}},entry.id);
    expect(new SharedVault(dir).reveal(entry.id).fields.cvc).toBeUndefined();
    expect(v.environment()[entry.variables.cvc!]).toBeUndefined();
    expect(v.list()[0].variables.cvc).toBeUndefined();
  });
  it('rejects malformed optional codes without saving or changing the card',()=>{
    const {v}=setup(),card={kind:'card',label:'Testkarte',enabled:true,fields:{holder:'Test Person',number:'4242424242424242',month:'12',year:'2030'}};
    const entry=v.save(card);
    for(const cvc of ['1','12','12345','abc',' 123','123 ','12\n','１２３']) {
      expect(()=>v.save({...card,revision:entry.revision,fields:{...card.fields,cvc}},entry.id)).toThrow('3 oder 4 Ziffern');
    }
    expect(v.reveal(entry.id).revision).toBe(entry.revision);
    expect(v.reveal(entry.id).fields.cvc).toBeUndefined();
  });
  it('exports API credentials to every new agent process only when enabled',()=>{
    const {v}=setup();const api=v.save({kind:'api',label:'2Captcha',enabled:true,fields:{service:'2captcha',key:'test-key-123'}});
    expect(v.environment().TWOCAPTCHA_API_KEY).toBe('test-key-123');
    expect(()=>v.save({kind:'api',label:'Doppelt',enabled:true,fields:{service:'2captcha',key:'abc'}})).toThrow('bereits');
    v.remove(api.id,api.revision);expect(v.environment().TWOCAPTCHA_API_KEY).toBeUndefined();
  });
});
