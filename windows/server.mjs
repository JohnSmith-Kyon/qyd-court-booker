import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {Bridge} from './bridge.mjs';
import {PaymentMonitor} from './payment-monitor.mjs';
import {Scheduler,defaults,nextMonday,validateConfig} from './scheduler.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
export function createService({bridge=new Bridge(),port=18766,persist=true}={}){
  const token=crypto.randomBytes(32).toString('hex');
  const folder=path.join(root,'runtime'),file=path.join(folder,'last-run.json');
  let previous=null;
  if(persist){try{previous=JSON.parse(fs.readFileSync(file,'utf8'));}catch{}}
  const save=state=>{
    if(!persist)return;
    fs.mkdirSync(folder,{recursive:true});
    fs.writeFileSync(file+'.tmp',JSON.stringify(state,null,2));
    fs.renameSync(file+'.tmp',file);
  };
  const runner=new Scheduler(bridge,{save,previous});
  const payments=new PaymentMonitor(bridge);
  let busy=false;
  const server=http.createServer(async(req,res)=>{
    const send=(status,data,type='application/json')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'"});
      res.end(Buffer.isBuffer(data)?data:JSON.stringify(data));
    };
    const origin=`http://127.0.0.1:${server.address()?.port||port}`;
    if(req.headers.host!==new URL(origin).host)return send(403,{error:'Invalid host'});
    let url;try{url=new URL(req.url,origin);}catch{return send(400,{error:'Invalid URL'});}
    if(req.method==='GET'){
      if(url.pathname==='/api/state')return send(200,{app:'qyd-query',version:3,token,busy,connected:bridge.contextId!==null,payment:payments.snapshot(runner.state),
        last:bridge.last,events:bridge.events,run:runner.state,defaults,now:Date.now(),nextWhen:nextMonday(Date.now())});
      const files={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
      const file=files[url.pathname];if(!file)return send(404,{error:'Not found'});
      return send(200,fs.readFileSync(path.join(root,file[0])),file[1]);
    }
    if(req.method!=='POST')return send(405,{error:'Method not allowed'});
    if(req.headers.origin!==origin||req.headers['x-session-token']!==token)return send(403,{error:'Invalid local session'});
    if(!['/api/connect','/api/query','/api/start','/api/stop','/api/payment-status'].includes(url.pathname))return send(404,{error:'Unsupported action'});
    if(url.pathname==='/api/stop'){
      await runner.stop();return send(200,{stopping:true});
    }
    if(busy||runner.state.active)return send(409,{error:'A run or operation is already active; stop it first'});
    const paymentCheck=url.pathname==='/api/payment-status';
    if(!paymentCheck)busy=true;
    try{
      let raw='';for await(const part of req){raw+=part;if(raw.length>2048)throw Error('Request too large');}
      const input=JSON.parse(raw||'{}');
      if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Expected an object');
      let result;
      if(url.pathname==='/api/start'){
        if(Object.keys(input).some(k=>!['mode','config','when'].includes(k)))throw Error('Unknown run parameter');
        result=runner.start(input);
      }else if(paymentCheck){
        if(Object.keys(input).length)throw Error('Payment check accepts no parameters');
        await payments.refresh(runner.state);
        result={checked:true};
      }else if(url.pathname==='/api/query')result=await bridge.query(validateConfig(input));
      else{
        if(Object.keys(input).length)throw Error('Connection check accepts no parameters');
        result=await bridge.preflight();
      }
      send(200,result);
    }catch(e){send(400,{error:e.message});}
    finally{if(!paymentCheck)busy=false;}
  });
  return {server,runner};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {server}=createService();
  server.listen(18766,'127.0.0.1',()=>console.log('QYD Court Booker: http://127.0.0.1:18766'));
  server.on('error',e=>{console.error(e.code||'Server failed');process.exitCode=1;});
}
