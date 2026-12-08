// Test transport only: every application response comes from the real OpenTeam server.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
const root=path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i,'$1'));
const tls=path.join(root,'acceptance-tls');
let offline=false,dropNext=false;
const counts={requests:0,upgrades:0,uploads:0,lostAcknowledgements:0,offlineRequests:0};
const log=fs.createWriteStream(path.join(root,'acceptance-proxy.jsonl'),{flags:'a'});
function proxy(req,res){
  counts.requests++;
  if(offline){counts.offlineRequests++;res.writeHead(503,{'content-type':'application/json'});res.end('{"error":{"message":"Test: Verbindung unterbrochen"}}');return;}
  const pathname=new URL(req.url,'http://localhost').pathname;
  const lose=dropNext&&req.method==='POST'&&/\/(channels|conversations)\/[^/]+\/messages$/.test(pathname);
  if(lose)dropNext=false;
  if(req.method==='POST'&&/asset|upload/.test(pathname))counts.uploads++;
  const upstream=http.request({hostname:'127.0.0.1',port:8787,path:req.url,method:req.method,headers:{...req.headers,host:'127.0.0.1:8787'}},r=>{
    log.write(JSON.stringify({at:Date.now(),method:req.method,path:pathname,status:r.statusCode})+'\n');
    if(lose){r.resume();r.on('end',()=>{counts.lostAcknowledgements++;log.write(JSON.stringify({at:Date.now(),fault:'acknowledgement-dropped',path:pathname,status:r.statusCode})+'\n');res.destroy();});return;}
    res.writeHead(r.statusCode,r.headers);r.pipe(res);
  });
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});
  req.on('aborted',()=>upstream.destroy());req.pipe(upstream);
}
const server=https.createServer({key:fs.readFileSync(path.join(tls,'server.key')),cert:fs.readFileSync(path.join(tls,'server.crt'))},proxy);
server.on('upgrade',(req,socket,head)=>{
  if(offline){socket.destroy();return;}
  const upstream=http.request({hostname:'127.0.0.1',port:8787,path:req.url,method:'GET',headers:{...req.headers,host:'127.0.0.1:8787'}});
  upstream.on('upgrade',(res,remote,remoteHead)=>{
    counts.upgrades++;
    socket.write(`HTTP/1.1 ${res.statusCode} ${res.statusMessage}\r\n`+Object.entries(res.headers).map(([k,v])=>`${k}: ${v}\r\n`).join('')+'\r\n');
    if(remoteHead.length)socket.write(remoteHead);if(head.length)remote.write(head);
    socket.pipe(remote);remote.pipe(socket);socket.on('error',()=>remote.destroy());remote.on('error',()=>socket.destroy());
  });
  upstream.on('response',()=>socket.destroy());upstream.on('error',()=>socket.destroy());upstream.end();
});
server.listen(18787,'127.0.0.1',()=>console.log('Real-server HTTPS transport listening on 127.0.0.1:18787'));
http.createServer((req,res)=>{
  if(req.method==='POST'){
    if(req.url==='/offline')offline=true;
    else if(req.url==='/online')offline=false;
    else if(req.url==='/drop-next')dropNext=true;
    else {res.writeHead(404);res.end();return;}
  }
  res.setHeader('content-type','application/json');res.end(JSON.stringify({offline,dropNext,...counts}));
}).listen(19890,'127.0.0.1');
