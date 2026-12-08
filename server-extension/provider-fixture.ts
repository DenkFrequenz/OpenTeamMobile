// Isolated protocol server used only by integration tests; not part of the application.
const server=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(req){
  if(req.headers.get('authorization')!=='Bearer synthetic-provider-proof')return Response.json({error:{message:'Access denied'}},{status:401});
  if(new URL(req.url).pathname==='/v1/models')return Response.json({data:[{id:'fixture-ok',task:'chat'},{id:'fixture-denied',task:'chat'}]});
  if(new URL(req.url).pathname==='/v1/chat/completions'){
    const body=await req.json() as any;
    if(body.model==='fixture-denied')return Response.json({error:{message:'This model is not allowed',code:'permission_denied'}},{status:403});
    const chunk=(delta:any,finish_reason:any=null)=>JSON.stringify({id:'fixture',object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),model:body.model,choices:[{index:0,delta,finish_reason}]});
    return new Response('data: '+chunk({role:'assistant',content:'OK'})+'\n\ndata: '+chunk({},'stop')+'\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
  }
  return new Response('Not found',{status:404});
}});console.log(server.port);
