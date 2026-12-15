import test from 'node:test';
import assert from 'node:assert/strict';
import {Bridge,parseTable,validateTarget,VENUE_NAME} from './bridge.mjs';

const data=()=>({name:VENUE_NAME,business_id:'23372',category_id:'1',book_date:1795104000,min_hour:1,goods_list:[{course_id:'429572',course_name:'11号场',group_list:[],items:['38958997237989643,12:00,45,0,0,45,48,0,13:00,0,0,48,0,48,0,0']}]});
test('Preserves large slot IDs and distinguishes display price from base price',()=>{
  const r=parseTable(data(),'2026-11-20',11,12);
  assert.equal(r.target.goodsId,'38958997237989643');assert.equal(r.target.displayPrice,48);assert.equal(r.target.available,true);
});
test('Sold and unknown states fail closed',()=>{
  for(const state of ['1','2','99']){const d=data();d.goods_list[0].items[0]=d.goods_list[0].items[0].replace(',45,0,0,45,',`,45,${state},0,45,`);assert.equal(parseTable(d,'2026-11-20',11,12).target.available,false);}
});
test('Rejects wrong venue, sport and date responses',()=>{
  for(const change of [{name:'Other venue'},{business_id:'1'},{category_id:'13'},{book_date:1795190400}])assert.throws(()=>parseTable({...data(),...change},'2026-11-20',11,12),/mismatch/);
});
test('Requires the exact requested court and hour',()=>{
  assert.equal(parseTable(data(),'2026-11-20',10,12).target,null);assert.equal(parseTable(data(),'2026-11-20',11,13).target,null);
});
test('Rejects malformed configuration before device evaluation',()=>{
  for(const c of [{court:0},{hour:24},{date:"';alert(1)//"},{court:1.5}])assert.throws(()=>validateTarget(c));
});
test('The query wrapper rejects order operations before evaluation',async()=>{
  const b=new Bridge();b.evaluate=()=>{throw Error('Evaluation must not be reached');};
  for(const method of ['insert','confirmOrder','addOrder','cancelOrder','requestPayment'])await assert.rejects(b.read(method,{}),/Only court information/);
});
test('An unresponsive review reports the stage and does not retry the native call',async()=>{
 const b=new Bridge();let calls=0;
 b.evaluate=async()=>{calls++;throw Error('Mini-program response timed out; no retry performed');};
 await assert.rejects(b.openReview({target:{}},{}),/timed out while opening the order review/);
 assert.equal(calls,1);
});
test('Unavailable target never opens the mini-program grid',async()=>{
  const b=new Bridge();b.query=async()=>({target:{available:false}});b.evaluate=()=>{throw Error('Evaluation must not be reached');};
  await assert.rejects(b.preview({}),/unavailable/);
});
test('Bundled slots never enter selection preview',async()=>{
  const b=new Bridge();b.query=async()=>({target:{available:true,grouped:true},minHours:1});b.evaluate=()=>{throw Error('Evaluation must not be reached');};
  await assert.rejects(b.preview({}),/single independent/);
});
