// Restricted operations through the user's existing WeChat mini-program session.
import WebSocket from 'ws';
import {miniOperation} from './mini-runtime.mjs';
import {randomUUID} from 'node:crypto';

export const APP_ID='wxbb9c3b35727d8ce8';
export const VENUE_ID='23372';
export const VENUE_NAME='三林体育中心室内综合馆';
export const allowedPaths=new Set(['/api/venues/details','/api/venues/booktable','/api/venues/booktableextra']);

export function validateTarget(c={}) {
  const court=Number(c.court??11),hour=Number(c.hour??12),date=c.date||'';
  if(!Number.isInteger(court)||court<1||court>13||!Number.isInteger(hour)||hour<7||hour>21)throw Error('Invalid court or hour');
  if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Invalid date');
  return {court,hour,date};
}

export function parseTable(data,date,court,hour) {
  if(data.name!==VENUE_NAME||String(data.business_id)!==VENUE_ID||String(data.category_id)!=='1')throw Error('Venue response mismatch');
  const actualDate=new Date(Number(data.book_date)*1000+8*3600000).toISOString().slice(0,10);
  if(actualDate!==date)throw Error('Date response mismatch');
  if(!Array.isArray(data.goods_list))throw Error('Unexpected table response');
  const slots=[];
  for(const col of data.goods_list){
    for(const raw of col.items||[]){
      const v=String(raw).split(',');
      if(v.length<9||!/^\d+$/.test(v[0]))throw Error('Unexpected slot schema');
      slots.push({goodsId:v[0],courtId:String(col.course_id),court:col.course_name,start:v[1],end:v[8],state:v[3],available:v[3]==='0',displayPrice:Number(v[6]),grouped:(col.group_list||[]).some(g=>(g.goods_ids||[]).includes(v[0]))});
    }
  }
  const target=slots.find(s=>s.court===`${court}号场`&&s.start.padStart(5,'0')===`${hour}:00`.padStart(5,'0')&&s.end.padStart(5,'0')===`${hour+1}:00`.padStart(5,'0'));
  return {date,name:data.name,minHours:Number(data.min_hour)||1,target:target||null,slots};
}

export class Bridge {
  constructor(){this.ws=null;this.pending=new Map();this.contexts=new Map();this.id=Math.floor(Math.random()*1000000)+1000000;this.contextId=null;this.events=[];this.last=null;}
  async connect(){
    if(this.connecting)return this.connecting;
    if(this.ws?.readyState===WebSocket.OPEN)return;
    this.connecting=this.openConnection();
    try{await this.connecting;}finally{this.connecting=null;}
  }
  async openConnection(){
    this.contexts.clear();this.contextId=null;
    const ws=this.ws=new WebSocket('ws://127.0.0.1:62000');
    ws.on('message',raw=>{
      let m;try{m=JSON.parse(raw);}catch{return;}
      if(m.id&&this.pending.has(m.id)){
        const p=this.pending.get(m.id);clearTimeout(p.timer);this.pending.delete(m.id);
        m.error?p.reject(Error(m.error.message||'CDP failure')):p.resolve(m.result);return;
      }
      const p=m.params||{};
      if(m.method==='Runtime.executionContextCreated')this.contexts.set(p.context.id,p.context);
      if(m.method==='Runtime.executionContextDestroyed'){this.contexts.delete(p.executionContextId);if(this.contextId===p.executionContextId)this.contextId=null;}
      if(m.method==='Runtime.executionContextsCleared'){this.contexts.clear();this.contextId=null;}
      if(m.method==='Network.requestWillBeSent'){
        try{
          const u=new URL(p.request.url);
          if(u.hostname==='xapi.quyundong.com'){
            this.events.push({time:new Date().toISOString(),method:p.request.method,path:u.pathname});
            this.events=this.events.slice(-80);
          }
        }catch{}
      }
    });
    ws.on('close',()=>{this.contextId=null;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error('Debugger disconnected'));}this.pending.clear();});
    ws.on('error',()=>{});
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Debugger not available on port 62000')),5000);ws.once('open',()=>{clearTimeout(timer);resolve();});ws.once('error',()=>{clearTimeout(timer);reject(Error('Start the debugger and reopen 趣运动 in Windows WeChat'));});});
    await this.call('Runtime.disable').catch(()=>{});
    await this.call('Runtime.enable');
    await this.call('Network.enable');
  }
  call(method,params={},timeoutMs=12000){
    return new Promise((resolve,reject)=>{
      if(this.ws?.readyState!==WebSocket.OPEN)return reject(Error('Debugger disconnected'));
      const id=++this.id,timer=setTimeout(()=>{this.pending.delete(id);reject(Error('Mini-program response timed out; no retry performed'));},timeoutMs);
      this.pending.set(id,{resolve,reject,timer});this.ws.send(JSON.stringify({id,method,params}));
    });
  }
  async evaluate(expression,contextId=this.contextId,timeoutMs){
    const result=await this.call('Runtime.evaluate',{expression,contextId,returnByValue:true,awaitPromise:true},timeoutMs);
    if(result.exceptionDetails){
      const v=result.result?.value,details=result.exceptionDetails;
      const description=details.exception?.description||result.result?.description;
      throw Error(v?.msg||v?.message||description?.split('\n')[0]||details.text||'Mini-program operation failed');
    }
    return result.result?.value;
  }
  async ready(){
    await this.connect();
    const candidates=this.contextId?[this.contextId]:[...this.contexts.keys()];
    for(const id of candidates){
      try{
        const good=await this.evaluate(`typeof wx!=='undefined'&&typeof getCurrentPages==='function'&&wx.getAccountInfoSync().miniProgram.appId===${JSON.stringify(APP_ID)}`,id);
        if(good){this.contextId=id;break;}
      }catch{}
    }
    if(this.contextId===null)throw Error('Open 趣运动 in Windows WeChat after starting the debugger');
    return await this.evaluate(`(()=>{
      if(wx.getAccountInfoSync().miniProgram.appId!==${JSON.stringify(APP_ID)})throw Error('Wrong mini-program');
      if(!global.__qydRequire)global.webpackJsonp.push([['qyd_read_probe'],{'qyd_read_probe':function(m,e,r){global.__qydRequire=r;}},[['qyd_read_probe']]]);
      const store=global.__qydRequire('4261').default.getters;
      return {connected:true,loggedIn:!!store.qydTokenInfo.loginTokenInfo.token,signPlan:store.uniCloudSignInfo.use_sign_plan,route:getCurrentPages().slice(-1)[0]?.route};
    })()`);
  }
  async read(method,params){
    if(!['venuesDetail','bookTable','bookTableExtra'].includes(method))throw Error('Only court information queries are allowed');
    // The public HTTP service cannot supply JavaScript or an endpoint name.
    return await this.evaluate(`(async()=>{
      if(wx.getAccountInfoSync().miniProgram.appId!==${JSON.stringify(APP_ID)})throw Error('Wrong mini-program');
      const start=Date.now(),d=await global.__qydRequire('e9ee').default[${JSON.stringify(method)}](${JSON.stringify(params)});
      ${method==='venuesDetail'?`return {ms:Date.now()-start,data:{name:d.info.name,venueId:d.info.venues_id,dates:d.book.book_lists.map(x=>({timestamp:x.book_date,available:x.surplus_count}))}};`:
      `return {ms:Date.now()-start,data:{name:d.name,business_id:d.business_id,category_id:d.category_id,book_date:d.book_date,min_hour:d.min_hour,goods_list:(d.goods_list||[]).map(c=>({course_id:c.course_id,course_name:c.course_name,group_list:c.group_list,items:c.items}))}};`}
    })()`);
  }
  async dates(){
    await this.ready();
    const r=await this.read('venuesDetail',{venues_id:VENUE_ID,cat_id:'1',venues_cat_id:'26413',ver:'4.06',group_page_size:1024,random:Math.random().toFixed(8)});
    if(r.data.name!==VENUE_NAME||String(r.data.venueId)!==VENUE_ID)throw Error('Venue mismatch');
    return {ms:r.ms,name:r.data.name,dates:r.data.dates.map(d=>({...d,date:new Date(d.timestamp*1000+8*3600000).toISOString().slice(0,10)})).sort((a,b)=>a.timestamp-b.timestamp)};
  }
  async query(config,{expectedDate='',requireLatest=false}={}){
    const c=validateTarget(config),start=performance.now(),d=await this.dates();
    const chosen=c.date?d.dates.find(d=>d.date===c.date):d.dates.at(-1);
    if(!chosen||expectedDate&&chosen.date<expectedDate){const e=Error(`Requested date ${expectedDate||c.date} is not released`);e.code='NOT_RELEASED';throw e;}
    if(expectedDate&&chosen.date!==expectedDate||requireLatest&&chosen.date!==d.dates.at(-1)?.date)throw Error('Released date does not match the intended target');
    const r=await this.read('bookTable',{ver:'2.9',venues_id:VENUE_ID,cat_id:'1',book_date:chosen.date,raise_package_id:0,target_user_id:0});
    const parsed=parseTable(r.data,chosen.date,c.court,c.hour);
    this.last={...parsed,dates:d.dates,config:c,timestamp:chosen.timestamp,timings:{datesMs:d.ms,tableMs:r.ms,totalMs:Math.round(performance.now()-start)},queriedAt:new Date().toISOString(),mode:'query-only'};
    return this.last;
  }
  async operation(action,target={},options={}){
    const budget=['select','openReview','review'].includes(action)?18000:10500;
    const bounded={...options,validUntil:Date.now()+budget};
    const expression=`(${miniOperation.toString()})(${JSON.stringify(action)},${JSON.stringify(target)},${JSON.stringify(bounded)})`;
    // Some WeChat runtimes omit the Error description from CDP exceptionDetails.
    let reply;
    try{
      reply=await this.evaluate(expression+'.then(value=>({ok:true,value}),e=>({ok:false,error:String(e?.message||e?.msg||"Mini-program operation failed")}))',this.contextId,budget+1500);
    }catch(e){
      const stage={select:'selecting the court',openReview:'opening the order review',review:'checking the order quote'}[action];
      if(stage&&e.message==='Mini-program response timed out; no retry performed')throw Error(`WeChat timed out while ${stage}. Bring the mini-program to the foreground and inspect the page.`);
      throw e;
    }
    if(!reply?.ok)throw Error(reply?.error||'Mini-program operation failed');
    return reply.value;
  }
  async paymentStatus(orderId){
    const session=await this.ready();
    if(!session.loggedIn)return {status:'unknown'};
    return this.operation('paymentStatus',{}, {orderId});
  }
  async preflight(){
    const status=await this.ready();
    if(!status.loggedIn)throw Error('Log in to 趣运动 first');
    return this.operation('preflight');
  }
  async beginJob(id){await this.ready();return this.operation('begin',{}, {id});}
  async cancelJob(id){if(this.contextId!==null)return this.operation('cancel',{}, {id});}
  targetOf(result){return {...result.target,timestamp:result.timestamp};}
  async select(result,options){
    const t=result.target;
    if(!t?.available)throw Error('Target is unavailable; no selection performed');
    if(t.grouped||result.minHours!==1)throw Error('This preview supports a single independent one-hour slot');
    const start=performance.now(),selection=await this.operation('select',this.targetOf(result),options);
    this.last={...result,selection,timings:{...result.timings,previewMs:Math.round(performance.now()-start)},mode:'selected-without-order'};
    return this.last;
  }
  async review(result,options){return this.operation('review',this.targetOf(result),options);}
  async openReview(result,options){return this.operation('openReview',this.targetOf(result),options);}
  async submit(result,options){return this.operation('submit',this.targetOf(result),options);}
  async preview(config){
    const result=await this.query(config);
    // Validate availability before opening or changing the mini-program page.
    if(!result.target?.available)throw Error('Target is unavailable; no selection performed');
    if(result.target.grouped||result.minHours!==1)throw Error('This preview supports a single independent one-hour slot');
    const id=randomUUID();await this.beginJob(id);
    try{return await this.select(result,{id,ceiling:Number(config.ceiling??60)});}
    finally{await this.cancelJob(id).catch(()=>{});}
  }
}
