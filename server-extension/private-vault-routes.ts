import { ApiError } from '@openteam/contracts';
import { json } from '../http';
import type { RouteContext } from './context';
import { sharedVault, VaultError } from '../services/shared-vault';
import { checkApi } from '../services/api-service';

export async function privateVaultRoutes(context:RouteContext):Promise<Response|undefined> {
  const {path,request}=context;
  if(!path.startsWith('/api/private-vault'))return;
  if(!context.authenticatedSessionId)throw new ApiError(401,'vault_session_required','Eine persönliche Anmeldung ist erforderlich.');
  const match=path.match(/^\/api\/private-vault(?:\/([\da-f-]{36})(?:\/(reveal|check|totp))?)?$/i);
  if(!match)throw new ApiError(404,'vault_not_found','Eintrag nicht gefunden.');
  try {
    const id=match[1],action=match[2];
    if(!id&&request.method==='GET')return json({entries:sharedVault.list()});
    if(action==='reveal'&&request.method==='POST')return json(sharedVault.reveal(id!));
    if(action==='totp'&&request.method==='POST')return new Response(JSON.stringify(sharedVault.totp(id!)),{headers:{'content-type':'application/json','cache-control':'no-store, private','pragma':'no-cache'}});
    if(action==='check'&&request.method==='POST') {
      const entry=sharedVault.reveal(id!);
      if(entry.kind==='api'&&entry.fields.service==='custom')return json(await checkApi(entry.fields));
      if(entry.kind!=='api'||entry.fields.service!=='2captcha')throw new VaultError(400,'Für diesen Eintrag gibt es keinen Verbindungstest.');
      const response=await fetch('https://api.2captcha.com/getBalance',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientKey:entry.fields.key}),redirect:'error',signal:AbortSignal.timeout(20000)});
      const result=await response.json() as {errorId?:number;balance?:number};
      if(!response.ok||result.errorId!==0||typeof result.balance!=='number')throw new VaultError(400,'2Captcha hat den Schlüssel nicht akzeptiert. Bitte den Schlüssel im Anbieter-Konto prüfen.');
      return json({ok:true,message:'2Captcha ist erreichbar und hat den Schlüssel akzeptiert.'});
    }
    if(!action&&['POST','PUT','DELETE'].includes(request.method)) {
      if(Number(request.headers.get('content-length'))>65536)throw new VaultError(413,'Eintrag zu groß.');
      const raw=await request.text();if(raw.length>65536)throw new VaultError(413,'Eintrag zu groß.');
      let input:any;try {input=JSON.parse(raw);}catch{throw new VaultError(400,'Ungültiger Eintrag.');}
      if(!id&&request.method==='POST')return json(sharedVault.save(input),201);
      if(id&&request.method==='PUT')return json(sharedVault.save(input,id));
      if(id&&request.method==='DELETE')return json(sharedVault.remove(id,input?.revision));
    }
    throw new VaultError(405,'Diese Aktion wird nicht unterstützt.');
  } catch(error) {
    if(error instanceof VaultError)throw new ApiError(error.status,'private_vault',error.message);
    throw new ApiError(503,'private_vault_unavailable','Der Tresor ist derzeit nicht verfügbar. Es wurden keine Zugangsdaten ausgegeben.');
  }
}
