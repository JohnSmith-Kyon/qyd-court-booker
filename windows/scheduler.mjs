import {randomUUID} from 'node:crypto';
import {validateTarget} from './bridge.mjs';

export const defaults={court:11,hour:12,date:'',weekday:0,ceiling:60,releaseGrace:15};
const DAY=86400000,OFFSET=8*3600000;
export const shanghaiDate=ms=>new Date(ms+OFFSET).toISOString().slice(0,10);
export function parseWhen(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(value))throw Error('Use a Shanghai date and time');
  const normalized=value.length===16?value+':00':value;
  const ms=Date.parse(normalized+'+08:00');
  if(!Number.isFinite(ms)||new Date(ms+OFFSET).toISOString().slice(0,19)!==normalized)throw Error('Invalid scheduled time');
  return ms;
}
export function validateConfig(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw Error('Unknown target parameter');
  const c={...defaults,...input,...validateTarget(input)};
  for(const k of ['weekday','ceiling','releaseGrace'])c[k]=Number(c[k]);
  if(!Number.isInteger(c.weekday)||c.weekday< -1||c.weekday>6)throw Error('Invalid weekday');
  if(!Number.isFinite(c.ceiling)||c.ceiling<=0||c.ceiling>1000)throw Error('Invalid price ceiling');
  if(!Number.isFinite(c.releaseGrace)||c.releaseGrace<0||c.releaseGrace>60)throw Error('Release grace must be 0–60 seconds');
  return c;
}
export function expectedDate(c,when){
  const date=c.date||shanghaiDate(when+6*DAY);
  const ms=Date.parse(date+'T00:00:00+08:00');
  if(!Number.isFinite(ms)||shanghaiDate(ms)!==date)throw Error('Invalid target date');
  if(c.weekday!==-1&&new Date(ms+OFFSET).getUTCDay()!==c.weekday)throw Error('Target date does not match the expected weekday');
  if(ms+(c.hour+1)*3600000<=when)throw Error('Target time has already ended');
  return date;
}
export function nextMonday(now){
  const d=new Date(now+OFFSET),days=(8-d.getUTCDay())%7||7;
  return shanghaiDate(now+days*DAY)+'T00:00:00';
}

export class Scheduler {
  constructor(bridge,{now=Date.now,wait,save=()=>{},previous=null}={}){
    this.bridge=bridge;this.now=now;this.save=save;this.controller=null;this.task=null;
    this.wait=wait||((ms,signal)=>new Promise((resolve,reject)=>{
      if(signal.aborted)return reject(Error('Stopped'));
      const cancel=()=>{clearTimeout(timer);reject(Error('Stopped'));};
      const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);
      signal.addEventListener('abort',cancel,{once:true});
    }));
    this.state=previous?{...previous,active:false,stage:previous.active?'interrupted':previous.stage,
      message:previous.active?'Service restarted. The run was not resumed; inspect WeChat before starting again.':previous.message}
      :{active:false,stage:'idle',message:'No run armed.',logs:[],result:null};
  }
  log(message){this.state.logs.push(`${new Date(this.now()+OFFSET).toISOString().slice(11,23)}  ${message}`);this.state.logs=this.state.logs.slice(-120);this.save(this.state);}
  stage(stage,message){Object.assign(this.state,{stage,message});this.log(message);}
  start({mode='dry',config={},when=''}={}){
    if(this.state.active)throw Error('A run is already active');
    if(!['dry','book'].includes(mode))throw Error('Invalid run mode');
    const c=validateConfig(config),at=when?parseWhen(when):this.now();
    if(when&&(at<=this.now()||at-this.now()>8*DAY))throw Error('Schedule must be in the future and within eight days');
    const date=expectedDate(c,at),id=randomUUID();
    this.controller=new AbortController();
    this.state={id,active:true,stage:'preparing',message:'Checking WeChat before arming.',mode,config:c,expectedDate:date,
      runAt:at,scheduled:!!when,startedAt:null,triggerLatenessMs:null,orderAttempted:false,logs:[],result:null,error:null};
    this.save(this.state);
    this.task=this.execute(this.state,this.controller.signal);
    return this.state;
  }
  check(signal){if(signal.aborted)throw Error('Stopped');}
  async stop(){
    if(!this.state.active)return;
    this.controller.abort();this.stage('stopping','Stop requested. An in-flight call cannot be undone.');
    await this.bridge.cancelJob(this.state.id).catch(()=>{});
  }
  async execute(run,signal){
    try{
      await this.bridge.preflight();this.check(signal);
      this.stage('armed',`Ready for ${new Date(run.runAt+OFFSET).toISOString().slice(0,19)} Shanghai; target ${run.expectedDate}, court ${run.config.court}, ${run.config.hour}:00–${run.config.hour+1}:00, ceiling CNY ${run.config.ceiling}, mode ${run.mode}.`);
      let warmed=false;
      while(run.runAt>this.now()){
        this.check(signal);
        const left=run.runAt-this.now();
        if(left<=5000&&!warmed){warmed=true;await this.bridge.preflight();continue;}
        await this.wait(Math.min(left,left>1000?500:20),signal);
      }
      this.check(signal);
      const late=this.now()-run.runAt;
      if(run.scheduled&&late>5000)throw Error('Missed scheduled time by more than five seconds; no catch-up run performed');
      run.startedAt=this.now();run.triggerLatenessMs=late;
      this.stage('querying',`Triggered ${late} ms after the requested time. Reading released dates.`);
      await this.bridge.beginJob(run.id);this.check(signal);
      const deadline=this.now()+run.config.releaseGrace*1000;
      let result;
      for(;;){
        this.check(signal);
        try{
          result=await this.bridge.query(run.config,{expectedDate:run.expectedDate,requireLatest:!run.config.date});
          break;
        }catch(e){
          if(e.code!=='NOT_RELEASED'||run.config.date||this.now()>=deadline)throw e;
          this.log(`Waiting for ${run.expectedDate} to be released.`);
          await this.wait(Math.min(500,deadline-this.now()),signal);
        }
      }
      this.check(signal);
      this.stage('selecting',`Selecting court ${run.config.court}, ${run.config.hour}:00–${run.config.hour+1}:00.`);
      result=await this.bridge.select(result,{id:run.id,ceiling:run.config.ceiling});
      run.result=result;this.check(signal);
      if(run.mode==='dry'){
        this.stage('selected','Exact selection verified. No order submitted; the court is not locked.');return;
      }
      this.stage('openingReview','Opening the order review for the selected court.');
      await this.bridge.openReview(result,{id:run.id,ceiling:run.config.ceiling});this.check(signal);
      this.stage('reviewing','Order review opened. Checking the quote, slot and price ceiling.');
      await this.bridge.review(result,{id:run.id,ceiling:run.config.ceiling});this.check(signal);
      this.log('Ordinary payment quote and exact slot verified.');
      // Persist before the one order attempt. Never retry an uncertain response.
      run.orderAttempted=true;this.stage('submitting','Creating one unpaid order. No retry will be performed.');
      const payment=await this.bridge.submit(result,{id:run.id,ceiling:run.config.ceiling});
      run.result={...result,payment};this.check(signal);
      this.stage('locked','The order was awaiting payment when verified.');
    }catch(e){
      run.error=e.message;
      this.stage(run.orderAttempted?'uncertain':signal.aborted?'stopped':'failed',run.orderAttempted?
        'Order outcome needs checking in WeChat. No retry or cancellation performed.':
        run.mode==='book'&&!signal.aborted?'Booking stopped before order submission.':e.message);
    }finally{
      await this.bridge.cancelJob(run.id).catch(()=>{});
      run.active=false;run.finishedAt=this.now();this.save(run);
    }
  }
}
