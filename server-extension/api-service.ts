export const apiFieldNames = ['service','key','baseUrl','authType','authName','username','headers','description','documentationUrl','testPath'];
const fail = (message:string):never => {throw new Error(message);};
const headerName = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
export function apiHeaders(value:string) {
  let parsed:unknown;try{parsed=JSON.parse(value||'{}');}catch{return fail('Zusätzliche Header sind ungültig.');}
  if(!parsed||typeof parsed!=='object'||Object.keys(parsed).length>24)return fail('Bitte höchstens 24 Header mit Namen und Textwert angeben.');
  const rows=Array.isArray(parsed)?parsed.map(row=>{if(!row||typeof row!=='object')return fail('Ein Header ist ungültig.');return [row.name,row.value];}):Object.entries(parsed);
  const result:Record<string,string>={};
  for(const [name,value] of rows) {
    if(name===''&&value==='')continue;
    if(typeof name!=='string')return fail('Ein Headername fehlt.');
    if(!headerName.test(name)||['host','content-length','connection','transfer-encoding'].includes(name.toLowerCase())||typeof value!=='string'||/[\r\n\0]/.test(value))return fail('Ein Headername oder Headerwert ist ungültig.');
    if(Object.hasOwn(result,name.toLowerCase()))return fail('Ein Header ist mehrfach angegeben.');
    result[name.toLowerCase()]=value;
  }
  return result;
}
export function apiTarget(baseUrl:string,path:string='') {
  let base:URL;try{base=new URL(baseUrl);}catch{return fail('Bitte eine vollständige API-Adresse mit http:// oder https:// eingeben.');}
  if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash)return fail('Die API-Adresse darf keine Zugangsdaten, Suchparameter oder Sprungmarke enthalten.');
  if(/[\r\n\0\\]/.test(path)||path.startsWith('//')||/^[a-z][a-z0-9+.-]*:/i.test(path))return fail('Der Anfragepfad muss relativ zur API-Adresse sein.');
  base.pathname=base.pathname.replace(/\/+$/,'')+'/';
  const url=path?new URL(path.replace(/^\//,''),base):new URL(baseUrl);
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname)&&url.pathname!==base.pathname.slice(0,-1))return fail('Der Anfragepfad darf die API-Basisadresse nicht verlassen.');
  if(url.hash)return fail('Der Anfragepfad darf keine Sprungmarke enthalten.');
  return url;
}
export function normalizeApiFields(fields:Record<string,string>) {
  const next:Record<string,string>&{baseUrl:string;authName:string;authType:string;key:string;username:string}={...fields,baseUrl:fields.baseUrl??'',authName:fields.authName??'',authType:fields.authType??'',key:fields.key??'',username:fields.username??''};
  if(next.service==='2captcha') {
    if(!next.key)return fail('Bitte den 2Captcha-Schlüssel eingeben.');
    return {...next,baseUrl:'https://api.2captcha.com',authType:'body',testPath:'getBalance'};
  }
  if(next.service!=='custom')return fail('Unbekannter API-Dienst.');
  next.baseUrl=(next.baseUrl||'').trim();apiTarget(next.baseUrl,next.testPath||'');
  next.authType=next.authType||'bearer';
  if(!['none','bearer','header','query','basic'].includes(next.authType))return fail('Unbekannte Authentifizierungsart.');
  if(next.authType!=='none'&&!next.key)return fail('Bitte einen Schlüssel oder ein Passwort eingeben.');
  if(next.authType==='basic'&&(!next.username||next.username.includes(':')||/[\r\n]/.test(next.username)))return fail('Bitte einen gültigen Benutzernamen für Basic Auth eingeben.');
  if(['header','query'].includes(next.authType)&&(!headerName.test(next.authName||'')||['host','content-length','connection','transfer-encoding'].includes(next.authName.toLowerCase())))return fail('Bitte einen gültigen Namen für den Schlüssel-Header oder Parameter eingeben.');
  if(['bearer','header'].includes(next.authType)&&/[\r\n]/.test(next.key))return fail('Der Schlüssel darf keine Zeilenumbrüche enthalten.');
  const headers=apiHeaders(next.headers||'{}');
  const reserved=next.authType==='header'?next.authName.toLowerCase():['bearer','basic'].includes(next.authType)?'authorization':null;
  if(reserved&&Object.hasOwn(headers,reserved))return fail('Den Authentifizierungs-Header bitte nur einmal angeben.');
  next.headers=JSON.stringify(headers);
  if(next.documentationUrl){const doc=apiTarget(next.documentationUrl);if(doc.protocol!=='https:')return fail('Die Dokumentationsadresse muss HTTPS verwenden.');}
  if(next.authType==='none'){next.key='';next.username='';next.authName='';}
  return next;
}
export function buildApiRequest(fields:Record<string,string>,path:string='') {
  const config=normalizeApiFields(fields),url=apiTarget(config.baseUrl,path),headers=apiHeaders(config.headers||'{}');
  if(config.authType==='bearer')headers.authorization='Bearer '+config.key;
  if(config.authType==='basic')headers.authorization='Basic '+Buffer.from(config.username+':'+config.key).toString('base64');
  if(config.authType==='header')headers[config.authName.toLowerCase()]=config.key;
  if(config.authType==='query')url.searchParams.set(config.authName,config.key);
  return {url,headers};
}
export async function checkApi(fields:Record<string,string>) {
  const {url,headers}=buildApiRequest(fields,fields.testPath||'');
  const started=Date.now();
  let response:Response;
  try {response=await fetch(url,{headers,method:'GET',redirect:'manual',signal:AbortSignal.timeout(20000)});}
  catch {return {ok:false,message:'Die API konnte nicht erreicht werden. Adresse, Netzwerk und TLS-Zertifikat prüfen.'};}
  await response.body?.cancel();
  const suffix=response.status>=300&&response.status<400?' Weiterleitungen werden zum Schutz des Schlüssels nicht verfolgt.':'';
  return {ok:response.ok,status:response.status,latencyMs:Date.now()-started,message:`Der Testpfad hat auf GET mit HTTP ${response.status} geantwortet.${suffix}`};
}
