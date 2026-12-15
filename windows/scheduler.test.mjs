import test from 'node:test';
import assert from 'node:assert/strict';
import {Scheduler,parseWhen,expectedDate,validateConfig,nextMonday} from './scheduler.mjs';
const start=Date.parse('2026-11-15T23:59:58+08:00');
function fixture(overrides={}){
 let now=start;const events=[],saved=[];
 const bridge={
  preflight:async()=>events.push(['preflight',now]),beginJob:async()=>{},cancelJob:async()=>{},
  query:async(c,guard)=>{events.push(['query',now,guard]);return {date:guard.expectedDate,target:{goodsId:'1'}};},
  select:async r=>{events.push(['select',now]);return {...r,selection:{}};},
  openReview:async()=>events.push(['openReview',now]),review:async()=>events.push(['review',now]),submit:async()=>{events.push(['submit',now]);return {orderId:'123'};},...overrides
 };
 const runner=new Scheduler(bridge,{now:()=>now,wait:async ms=>{now+=ms;},save:s=>saved.push(structuredClone(s))});
 return {runner,bridge,events,saved,setNow:n=>now=n,getNow:()=>now};
}
test('Shanghai scheduling and Monday-to-Sunday target are independent of OS timezone',()=>{
 assert.equal(parseWhen('2026-11-16T00:00:00'),Date.parse('2026-11-15T16:00:00Z'));
 assert.equal(expectedDate(validateConfig({}),parseWhen('2026-11-16T00:00')),'2026-11-22');
 assert.equal(nextMonday(start),'2026-11-16T00:00:00');
 for(const t of ['2026-02-30T00:00','2026-11-15T25:00','2026-11-15T00:00Z'])assert.throws(()=>parseWhen(t));
});
test('Rejects wrong weekday, invalid configuration and past schedules before device calls',()=>{
 const f=fixture();
 assert.throws(()=>f.runner.start({mode:'book'}),/weekday/);
 assert.throws(()=>f.runner.start({when:'2026-11-15T00:00'}),/future/);
 for(const c of [{ceiling:0},{releaseGrace:61},{weekday:7},{method:'insert'},{date:'2026-02-30',weekday:-1}])assert.throws(()=>expectedDate(validateConfig(c),start));
 assert.equal(f.events.length,0);
});
test('Scheduled dry run fires once at the deadline, never opens review, and snapshots its configuration',async()=>{
 const f=fixture(),c={court:11};f.runner.start({mode:'dry',when:'2026-11-16T00:00:00',config:c});c.court=1;
 assert.throws(()=>f.runner.start({}),/already/);await f.runner.task;
 assert.equal(f.runner.state.stage,'selected');assert.equal(f.runner.state.config.court,11);
 assert.equal(f.events.filter(x=>x[0]==='query').length,1);
 assert.equal(f.events.find(x=>x[0]==='query')[1],parseWhen('2026-11-16T00:00:00'));
 assert.deepEqual(f.events.find(x=>x[0]==='query')[2],{expectedDate:'2026-11-22',requireLatest:true});
 assert.equal(f.events.some(x=>['submit','review'].includes(x[0])),false);
 assert.equal(f.runner.state.active,false);
});
test('Stopping while armed prevents all selection and order calls',async()=>{
 const f=fixture();f.runner.wait=async()=>{await f.runner.stop();};
 f.runner.start({when:'2026-11-16T00:00:00'});await f.runner.task;
 assert.equal(f.runner.state.stage,'stopped');assert.equal(f.events.some(x=>x[0]==='query'),false);
});
test('A sleeping PC or late clock jump does not execute a stale schedule',async()=>{
 const f=fixture();f.runner.wait=async()=>f.setNow(parseWhen('2026-11-16T00:00:00')+6000);
 f.runner.start({when:'2026-11-16T00:00:00'});await f.runner.task;
 assert.equal(f.runner.state.stage,'failed');assert.match(f.runner.state.error,/Missed/);
 assert.equal(f.events.some(x=>x[0]==='query'),false);
});
test('Retries only an unreleased date within the grace period',async()=>{
 const f=fixture();let calls=0;
 f.bridge.query=async()=>{calls++;if(calls<3){const e=Error('Not released');e.code='NOT_RELEASED';throw e;}return {};};
 f.runner.start({mode:'dry',when:'2026-11-16T00:00:00'});await f.runner.task;
 assert.equal(calls,3);assert.equal(f.runner.state.stage,'selected');
 const g=fixture({query:async()=>{throw Error('Network error');}});
 g.runner.start({when:'2026-11-16T00:00:00'});await g.runner.task;
 assert.equal(g.runner.state.stage,'failed');assert.equal(g.events.some(x=>x[0]==='select'),false);
});
test('Grace expiry stops without selecting an old date',async()=>{
 const f=fixture();let calls=0;
 f.bridge.query=async()=>{calls++;const e=Error('Not released');e.code='NOT_RELEASED';throw e;};
 f.runner.start({when:'2026-11-16T00:00:00',config:{releaseGrace:1}});await f.runner.task;
 assert.equal(calls,3);assert.equal(f.runner.state.stage,'failed');
 assert.equal(f.events.some(x=>x[0]==='select'),false);
});
test('Booking attempts once, persists the attempt first and never retries an uncertain response',async()=>{
 const f=fixture();let submits=0;
 f.bridge.submit=async()=>{submits++;assert.equal(f.saved.at(-1).orderAttempted,true);throw Error('Timed out');};
 f.runner.start({mode:'book',when:'2026-11-16T00:00:00'});await f.runner.task;
 assert.equal(submits,1);assert.equal(f.runner.state.stage,'uncertain');assert.equal(f.runner.state.active,false);
});
test('A review navigation failure stops before the quote and order attempt',async()=>{
 const f=fixture({openReview:async()=>{throw Error('The order review did not open');}});
 f.runner.start({mode:'book',when:'2026-11-16T00:00:00'});await f.runner.task;
 assert.equal(f.runner.state.stage,'failed');assert.equal(f.runner.state.orderAttempted,false);
 assert.match(f.runner.state.message,/before order submission/);assert.match(f.runner.state.error,/did not open/);
 assert.equal(f.events.some(x=>['review','submit'].includes(x[0])),false);
});
test('Manual rehearsal date does not require the latest date',async()=>{
 const f=fixture();f.runner.start({mode:'dry',config:{date:'2026-11-20',weekday:5}});await f.runner.task;
 assert.deepEqual(f.events.find(x=>x[0]==='query')[2],{expectedDate:'2026-11-20',requireLatest:false});
});
test('Service restart records interruption and never resumes an armed or uncertain run',()=>{
 const f=fixture();const r=new Scheduler(f.bridge,{previous:{active:true,stage:'submitting',orderAttempted:true,logs:[]}});
 assert.equal(r.state.active,false);assert.equal(r.state.stage,'interrupted');assert.equal(r.state.orderAttempted,true);assert.equal(r.task,null);assert.equal(f.events.length,0);
});
