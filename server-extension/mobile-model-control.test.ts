import { describe,expect,test } from 'bun:test';
import { createAssistantMessageEventStream } from '@earendil-works/pi-ai';
import { withModelFallback } from '../src/model-fallback';
import { recentModels } from '../src/model-control';
import { SearchProviderClient } from '../src/search-provider';
import { FetchProviderClient } from '../src/fetch-provider';

const primary:any={id:'primary',provider:'one',api:'openai-completions',input:['text']};
const fallback:any={id:'backup',provider:'two',api:'openai-completions',input:['text']};
const message=(m:any,reason='stop',error=''):any=>({role:'assistant',content:[],provider:m.provider,model:m.id,api:m.api,stopReason:reason,errorMessage:error});
async function collect(stream:any){const events=[];for await(const event of stream)events.push(event);return events;}
describe('Mobile model routing',()=>{
  test('uses the configured fallback before any output',async()=>{
    const calls:string[]=[];
    const stream=(model:any)=>{calls.push(model.id);const s=createAssistantMessageEventStream();if(model===primary)s.push({type:'error',reason:'error',error:message(model,'error','HTTP 429 quota')});else s.push({type:'done',reason:'stop',message:message(model)});return s;};
    const wrapped=withModelFallback(stream,async()=>[{providerId:'two',modelId:'backup'}],()=>fallback,()=>({}));
    const events=await collect(wrapped(primary,{messages:[]},{}));expect(calls).toEqual(['primary','backup']);expect(events.at(-1).message.model).toBe('backup');
  });
  test('never retries completed output or a tool-call start',async()=>{
    let calls=0;
    const stream=(model:any)=>{calls++;const s=createAssistantMessageEventStream();s.push({type:'toolcall_start',contentIndex:0,partial:message(model)});s.push({type:'error',reason:'error',error:message(model,'error','HTTP 503')});return s;};
    await collect(withModelFallback(stream,async()=>[{providerId:'two',modelId:'backup'}],()=>fallback,()=>({}))(primary,{messages:[]},{}));expect(calls).toBe(1);
  });
  test('does not switch for invalid requests or cancellation',async()=>{
    for(const error of ['invalid schema 400','HTTP 503']){
      let calls=0;const controller=new AbortController();if(error==='HTTP 503')controller.abort();
      const stream=(model:any)=>{calls++;const s=createAssistantMessageEventStream();s.push({type:'error',reason:'error',error:message(model,'error',error)});return s;};
      await collect(withModelFallback(stream,async()=>[{providerId:'two',modelId:'backup'}],()=>fallback,()=>({}))(primary,{messages:[]},{signal:controller.signal}));expect(calls).toBe(1);
    }
  });
  test('missing fallback never breaks successful primary',async()=>{
    const stream=(m:any)=>{const s=createAssistantMessageEventStream();s.push({type:'done',reason:'stop',message:message(m)});return s;};
    expect((await collect(withModelFallback(stream,async()=>[{}],()=>{throw Error('removed');},()=>({}))(primary,{messages:[]},{}))).at(-1).type).toBe('done');
  });
  test('keeps current general models, excludes dated and specialist catalog entries',()=>{
    const models=['gpt-4o','gpt-5.4','gpt-6-astra','gpt-6.2-sol','gpt-6.2-astra-healthcare','gpt-6-astra-2026-01-01'].map(id=>({id}));expect(recentModels(models,'openai').map(m=>m.id)).toEqual(['gpt-6-astra','gpt-6.2-sol']);
  });
});
test('Tavily searches and extracts through real adapter contracts',async()=>{
  const calls:any[]=[];const request:any=async(url:any,init:any)=>{calls.push({url,init});return new Response(JSON.stringify(String(url).endsWith('/search')?{results:[{title:'Example',url:'https://example.com',content:'Source text'}]}:{results:[{url:'https://example.com',raw_content:'Extracted text'}]}),{status:200});};
  const search=new SearchProviderClient(()=>({provider:'tavily',apiKey:'test-secret'}),request);
  expect(JSON.stringify(await search.search('example'))).toContain('Source text');
  const fetcher=new FetchProviderClient(()=>({provider:'tavily',apiKey:'test-secret'}),request,async(value)=>new URL(value));
  expect(JSON.stringify(await fetcher.fetch('https://example.com'))).toContain('Extracted text');
  expect(calls[0].init.headers.authorization).toBe('Bearer test-secret');
  expect(JSON.stringify(await search.search('example'))).not.toContain('test-secret');
});
