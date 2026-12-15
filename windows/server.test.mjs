import test from 'node:test';
import assert from 'node:assert/strict';
import {createService} from './server.mjs';
import {PaymentMonitor} from './payment-monitor.mjs';
async function service(){
  const calls=[];
  const bridge={contextId:null,last:null,events:[],preflight:async()=>{calls.push('preflight');return {ready:true};},query:async()=>{calls.push('query');return {};},cancelJob:async()=>{},beginJob:async()=>{},select:async()=>{calls.push('select');},submit:async()=>{calls.push('submit');}};
  const s=createService({bridge,persist:false,port:0});await new Promise(r=>s.server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+s.server.address().port;
  const state=await(await fetch(base+'/api/state')).json();
  const post=(url,body,headers={Origin:base,'X-Session-Token':state.token})=>fetch(base+url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {...s,calls,post};
}
test('HTTP rejects unauthorized calls and arbitrary method or endpoint parameters',async()=>{
  const s=await service();try{
    assert.equal((await s.post('/api/start',{},{})).status,403);
    assert.equal((await s.post('/api/order',{})).status,404);
    assert.equal((await s.post('/api/query',{method:'insert'})).status,400);
    assert.equal((await s.post('/api/start',{mode:'payment'})).status,400);
    assert.equal((await s.post('/api/start',{mode:'dry',code:'alert(1)'})).status,400);
    assert.equal(s.calls.length,0);
  }finally{await new Promise(r=>s.server.close(r));}
});
test('An armed run excludes other starts and queries while allowing Stop',async()=>{
  const s=await service();try{
    const when=new Date(Date.now()+30000+8*3600000).toISOString().slice(0,19);
    assert.equal((await s.post('/api/start',{mode:'dry',when,config:{weekday:-1}})).status,200);
    assert.equal((await s.post('/api/start',{mode:'book',when,config:{weekday:-1}})).status,409);
    assert.equal((await s.post('/api/query',{})).status,409);
    assert.equal((await s.post('/api/stop',{})).status,200);await s.runner.task;
    assert.equal(s.runner.state.stage,'stopped');assert.equal(s.calls.includes('select'),false);assert.equal(s.calls.includes('submit'),false);
  }finally{await s.runner.stop();await new Promise(r=>s.server.close(r));}
});
test('Restored bookings require a fresh detail check and retire at the recorded deadline',async()=>{
 let now=1000,calls=0;
 const run={stage:'locked',finishedAt:1000,result:{payment:{orderId:'123',expiresIn:60}}};
 const monitor=new PaymentMonitor({paymentStatus:async id=>{assert.equal(id,'123');calls++;return {status:'unpaid',seconds:10};}},()=>now);
 assert.equal(monitor.snapshot(run).status,'unknown');
 await Promise.all([monitor.refresh(run),monitor.refresh(run)]);
 assert.equal(calls,1);assert.equal(monitor.snapshot(run).status,'unpaid');
 now+=5000;
 assert.equal(monitor.snapshot(run).status,'unknown');
 monitor.bridge.paymentStatus=async()=>{throw Error('Disconnected');};
 await monitor.refresh(run);assert.equal(monitor.snapshot(run).status,'unknown');
 now+=5000;monitor.bridge.paymentStatus=async()=>({status:'closed'});
 await monitor.refresh(run);assert.equal(monitor.snapshot(run).status,'closed');
 assert.equal(monitor.snapshot({...run}).status,'unknown');
 now=61000;assert.equal(monitor.snapshot(run).status,'history');
});
test('Payment refresh accepts no caller-supplied order ID and requires a local session',async()=>{
 const s=await service();try{
   assert.equal((await s.post('/api/payment-status',{},{})).status,403);
   assert.equal((await s.post('/api/payment-status',{orderId:'999'})).status,400);
   assert.equal((await s.post('/api/payment-status',{})).status,200);
   assert.deepEqual(s.calls,[]);
 }finally{await new Promise(r=>s.server.close(r));}
});
test('A live deadline ends a reminder even when the old booking record has time left',async()=>{
 let now=1000;
 const run={stage:'locked',result:{payment:{orderId:'123',verifiedAt:1000,expiresIn:180}}};
 const monitor=new PaymentMonitor({paymentStatus:async()=>({status:'unpaid',seconds:1})},()=>now);
 await monitor.refresh(run);
 assert.equal(monitor.snapshot(run).status,'unpaid');now+=1000;
 assert.equal(monitor.snapshot(run).status,'history');
 assert.equal(monitor.snapshot({stage:'failed'}),null);
});
