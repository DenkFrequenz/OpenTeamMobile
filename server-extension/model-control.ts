import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { type ModelRuntime } from '@earendil-works/pi-coding-agent';
import { normalizeInferenceProviderId, serverInferenceSettings, type ServerInferenceSettings } from '@openteam/contracts';
import { ChatProviderRegistry, CHAT_PROVIDERS, modelsEndpoint, KEYLESS_API_KEY } from './chat-provider-registry';
import { readModelsConfig, updateModelsConfig } from './models-config';
import { reasoningCapabilities } from './reasoning-capabilities';

type Check = { status:'ready'|'denied'|'failed'; checkedAt:string; message:string; fingerprint:string };
type Control = { checks?:Record<string,Check>; fallbacks?:ServerInferenceSettings[] };
export const recentModels = (models:any[], providerId:string) => {
  if(providerId!=='openai') return models.filter(m=>!m.id.match(/\d{4}-\d{2}-\d{2}$/));
  const normal=models.filter(m=>!/(?:healthcare|search|codex|\d{4}-\d{2}-\d{2}$)/i.test(m.id));
  const major=Math.max(0,...normal.map(m=>Number(/^gpt-(\d+)/.exec(m.id)?.[1]||0)));
  return normal.filter(m=>m.id.startsWith(`gpt-${major}`));
};
export class ModelControl {
  private readonly path:string;
  private readonly registry:ChatProviderRegistry;
  private readonly jobs=new Map<string,Promise<void>>();
  private readonly jobErrors=new Map<string,string>();
  constructor(private runtime:()=>ModelRuntime, private modelsPath:string) {
    this.path=join(dirname(modelsPath),'mobile-control.json');
    this.registry=new ChatProviderRegistry(runtime,modelsPath);
  }
  private async document():Promise<Control>{return await readModelsConfig(this.path) as Control;}
  private async fingerprint(provider:string){
    const auth=await this.runtime().getAuth(provider,{signal:AbortSignal.timeout(8000)});
    const config=(await readModelsConfig(this.modelsPath)).providers?.[provider];
    return createHash('sha256').update(JSON.stringify({auth:auth?.auth,base:config?.baseUrl,api:config?.api})).digest('hex');
  }
  async view(provider:string){
    const [catalog,document]=await Promise.all([this.registry.catalog(provider),this.document()]);
    const fingerprint=await this.fingerprint(provider);
    const recent=new Set(recentModels(catalog.models,provider).map(m=>m.id));
    return {...catalog,models:catalog.models.map(m=>{
      const saved=document.checks?.[`${provider}/${m.id}`];
      const check=saved?.fingerprint===fingerprint?{status:saved.status,checkedAt:saved.checkedAt,message:saved.message}:undefined;
      return {providerId:provider,modelId:m.id,name:m.name,input:m.input,contextWindow:m.contextWindow,...reasoningCapabilities(m),recent:recent.has(m.id),check};
    }),fallbacks:document.fallbacks??[],checking:this.jobs.has(provider),checkError:this.jobErrors.get(provider)??null};
  }
  async probe(settings:ServerInferenceSettings){
    const id=`${settings.providerId}/${settings.modelId}`,fingerprint=await this.fingerprint(settings.providerId);
    let check:Check;
    try {
      await this.registry.verify(settings);
      const model=this.runtime().getModel(settings.providerId,settings.modelId);
      if(!model)throw new Error('Modell nicht gefunden.');
      const stream=this.runtime().streamSimple(model,{messages:[{role:'user',content:'Reply with the single word OK. Do not call tools.',timestamp:Date.now()}],tools:[{name:'connection_check',description:'Connection test; do not call.',parameters:{type:'object',properties:{},additionalProperties:false}}]}, {maxTokens:64,signal:AbortSignal.timeout(25000)});
      const result=await stream.result();
      if(result.stopReason==='error'||result.stopReason==='aborted')throw new Error(result.errorMessage||'Modellanfrage fehlgeschlagen.');
      check={status:'ready',checkedAt:new Date().toISOString(),message:'Modellanfrage mit Werkzeugdefinition erfolgreich.',fingerprint};
    }catch(error){
      const detail=error instanceof Error?error.message:String(error);
      check={status:/403|401|404|permission|not.*(?:access|exist)|unauthorized|denied|not allowed|model_not_found/i.test(detail)?'denied':'failed',checkedAt:new Date().toISOString(),message:/403|401|permission|denied|not allowed|unauthorized/i.test(detail)?'Mit diesem Zugang nicht freigegeben.':/404|not.*exist|model_not_found/i.test(detail)?'Modell für diesen Zugang nicht verfügbar.':'Die Modellanfrage war nicht erfolgreich. Erneut prüfen oder ein anderes Modell wählen.',fingerprint};
    }
    await updateModelsConfig(this.path,d=>{const state=d as Control;state.checks??={};state.checks[id]=check;return true;});
    return {status:check.status,checkedAt:check.checkedAt,message:check.message};
  }
  discover(provider:string){
    if(this.jobs.has(provider))return {checking:true};
    this.jobErrors.delete(provider);
    const job=(async()=>{
      const catalog=await this.registry.catalog(provider);
      const candidates=recentModels(catalog.models,provider);
      const doc=await this.document(),fingerprint=await this.fingerprint(provider);
      const queue=candidates.filter(m=>{
        const c=doc.checks?.[`${provider}/${m.id}`];
        return !c||c.fingerprint!==fingerprint||Date.now()-Date.parse(c.checkedAt)> (c.status==='ready'?6*3600000:60000);
      });
      // Small requests, bounded concurrency; no user content is sent by discovery.
      await Promise.all([0,1].map(async()=>{for(;;){const m=queue.shift();if(!m)return;await this.probe({providerId:provider,modelId:m.id,reasoning:reasoningCapabilities(m).defaultReasoningLevel});}}));
    })().catch(()=>{this.jobErrors.set(provider,'Die Modellprüfung konnte nicht abgeschlossen werden. Bitte erneut starten.');}).finally(()=>this.jobs.delete(provider));
    this.jobs.set(provider,job);return {checking:true};
  }
  async saveFallbacks(value:unknown){
    if(!Array.isArray(value)||value.length>8)throw new Error('Bis zu acht Ersatzmodelle sind möglich.');
    const list=value.map(v=>serverInferenceSettings(v?.providerId,v?.modelId,v?.reasoning));
    if(new Set(list.map(s=>`${s.providerId}/${s.modelId}`)).size!==list.length)throw new Error('Ersatzmodelle dürfen nicht doppelt vorkommen.');
    for(const settings of list){const check=await this.probe(settings);if(check.status!=='ready')throw new Error(`${settings.modelId}: ${check.message}`);}
    await updateModelsConfig(this.path,d=>{(d as Control).fallbacks=list;return true;});
    return {fallbacks:list};
  }
  async fallbacks(){return (await this.document()).fallbacks??[];}
  async addProvider(input:any){
    const id=normalizeInferenceProviderId(String(input.id||''));
    if(CHAT_PROVIDERS.has(id)||this.runtime().getProvider(id))throw new Error('Dieser Anbieter existiert bereits.');
    const name=String(input.name||'').trim();if(!name||name.length>100)throw new Error('Bitte einen Anbieternamen angeben.');
    const api=String(input.api||'');
    if(!['openai-completions','openai-responses','anthropic-messages','google-generative-ai'].includes(api))throw new Error('Nicht unterstütztes API-Protokoll.');
    const base=new URL(String(input.baseUrl||''));modelsEndpoint(base.toString(),api==='anthropic-messages');
    if(api.startsWith('openai-')&&base.pathname==='/')base.pathname='/v1';
    if(!input.noAuth&&(!input.apiKey||typeof input.apiKey!=='string'))throw new Error('Bitte den API-Schlüssel angeben.');
    if(String(input.apiKey||'').length>20000)throw new Error('Schlüssel zu lang.');
    await updateModelsConfig(this.modelsPath,d=>{d.providers??={};if(d.providers[id])throw new Error('Anbieter existiert bereits.');d.providers[id]={name,baseUrl:base.toString().replace(/\/$/,''),api,apiKey:input.noAuth?KEYLESS_API_KEY:input.apiKey,models:[]};return true;});
    await this.runtime().refresh({allowNetwork:false});
    return {id};
  }
  async removeProvider(id:string){
    if(CHAT_PROVIDERS.has(id))throw new Error('Eingebaute Anbieter können getrennt, aber nicht entfernt werden.');
    const root=process.env.OPENTEAM_AGENT_DATA_ROOT||'/home/box/agent-data';
    const settings=await readFile(join(root,'settings.json'),'utf8').then(JSON.parse).catch(()=>null);
    if(settings?.inference?.providerId===id)throw new Error('Wähle zuerst ein anderes Hauptmodell.');
    if((await this.fallbacks()).some(s=>s.providerId===id))throw new Error('Entferne diesen Anbieter zuerst aus den Ersatzmodellen.');
    await updateModelsConfig(this.modelsPath,d=>{if(!d.providers?.[id])throw new Error('Anbieter nicht gefunden.');delete d.providers[id];return true;});
    await updateModelsConfig(this.path,d=>{const state=d as Control;for(const key of Object.keys(state.checks??{}))if(key.startsWith(id+'/'))delete state.checks![key];return true;});
    await this.runtime().logout(id).catch(()=>{});await this.runtime().refresh({allowNetwork:false});return {ok:true};
  }
}
