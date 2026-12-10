import { createAssistantMessageEventStream, type AssistantMessage, type AssistantMessageEvent } from '@earendil-works/pi-ai';

export const fallbackError = (text:string) => /(?:401|403|404|408|429|50[0234]|unauthorized|permission|rate.limit|quota|overload|unavailable|timeout|timed.out|model.not.found|fetch failed|ECONN)/i.test(text);

/** Switch only before the request emits content. Completed tool calls are never replayed. */
export function withModelFallback(stream:any, candidates:()=>Promise<any[]>, resolve:(ref:any)=>any, optionsFor:(model:any,reasoning:any)=>any, notify:(model:any)=>void=()=>{}) {
  return (model:any,context:any,options:any) => {
    const output=createAssistantMessageEventStream();
    void (async()=>{
      let active=model;
      try {
        const refs=await candidates();
        const choices=[{model,reasoning:undefined,ref:null},...refs.filter(r=>`${r.providerId}/${r.modelId}`!==`${model.provider}/${model.id}`).map(ref=>({model:null,ref,reasoning:ref.reasoning}))];
        for(let index=0;index<choices.length;index++){
          const choice=choices[index]; if(!choice)continue;
          try{active=choice.model??resolve(choice.ref);}catch{continue;}
          if(index&&context.messages.some((m:any)=>Array.isArray(m.content)&&m.content.some((c:any)=>c.type==='image'))&&!active.input.includes('image'))continue;
          const opts=index?{...options,...optionsFor(active,choice.reasoning),apiKey:undefined,headers:undefined,sessionId:undefined}:options;
          const buffered:AssistantMessageEvent[]=[];let emitted=false;let failed:AssistantMessageEvent|undefined;
          try {
            const input=await stream(active,context,opts);
            for await(const event of input as AsyncIterable<AssistantMessageEvent>){
              if(event.type==='error'){failed=event;break;}
              if(event.type==='start'){buffered.push(event);continue;}
              if(!emitted){for(const item of buffered)output.push(item);emitted=true;if(index)notify(active);}
              output.push(event);
              if(event.type==='done')return;
            }
            if(!failed){output.end(await input.result());return;}
          }catch(error){failed={type:'error',reason:'error',error:errorMessage(active,error)};}
          if(options?.signal?.aborted||emitted||index===choices.length-1||!fallbackError((failed as any).error.errorMessage||'')){
            for(const item of !emitted?buffered:[])output.push(item);
            output.push(failed!);return;
          }
        }
        output.push({type:'error',reason:'error',error:errorMessage(active,'Kein geeignetes Ersatzmodell verfügbar.')});
      }catch(error){output.push({type:'error',reason:'error',error:errorMessage(active,error)});}
    })();
    return output;
  };
}
function errorMessage(model:any,error:unknown):AssistantMessage{return {
  role:'assistant',content:[],api:model.api,provider:model.provider,model:model.id,
  usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}},
  timestamp:Date.now(),stopReason:'error',errorMessage:error instanceof Error?error.message:String(error),
};}
