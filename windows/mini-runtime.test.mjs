import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {miniOperation} from './mini-runtime.mjs';
const GRID='pages/court/book',REVIEW='pages/order/confirmOrder/bookConfirmOrder/bookConfirmOrder',PAY='pages/order/pay/pay';
const target={goodsId:'38958997237989643',court:'11号场',start:'12:00',end:'13:00',timestamp:1795104000,displayPrice:48};
function fixture(onTick=()=>{}){
 let now=1000,page;const calls={select:0,review:0,insert:0,pay:0,cancel:0};
 const item={goods_id:target.goodsId,course_name:target.court,startTime:target.start,endTime:target.end,state:'0',good_type:'book'};
 const cart={venues_id:'23372',category_id:'1',shop_name:'三林体育中心室内综合馆',book_date:target.timestamp,court_list:[item],old_order_id:0,is_reschedule:0,buy_type:0};
 const pay={query:{order_id:'123'},info:{order_id:'123',venues_id:'23372',order_type:0,pay_expire_left:600,order_amount:46},isPaySuccess:false,onPay:()=>calls.pay++};
 const api={getOrderDueCount:async()=>({order:{}}),insertField:async()=>{calls.insert++;return {order_id:'123',order_type:0,is_pay:0};}};
 const review={shoppingCart:cart,info:{token:'fixture-quote',order_amount:46,order_package:[{id:'1'}]},activePackage:0,activeTab:2,total:46,goods_ids:target.goodsId,sale_list:'',self_list:'',goodsList:[],is_relay:0,
  selectTab(tab){this.activeTab=tab;this.info={...this.info};},
  onInsertOrder(){return api.insertField({goods_ids:this.goods_ids,goods_number:1,venues_id:'23372',cat_id:'1',category_id:'1',order_type:0,raise_package_id:'1',token:this.info.token}).then(()=>{page={route:PAY,$vm:pay};});}
 };
 const grid={bookTableState:'ready',query:{business_id:'23372',category_id:'1',book_date:target.timestamp},info:{name:cart.shop_name,book_date:target.timestamp},dateList:[],goods_list:[{course_name:target.court,items:[item]}],courtListByCart:[],total:0,
  refresh(){this.info={...this.info,book_date:this.query.book_date};},selectDate(i){this.query.book_date=this.dateList[i].time;this.refresh();},
  async onNewSelected(i){calls.select++;this.courtListByCart=[i];this.total=46;},
  async onSave(){calls.review++;page={route:REVIEW,$vm:review};}
 };
 page={route:GRID,$vm:grid};
 const global={__qydRequire:()=>({default:api})};
 const sandbox={global,wx:{getAccountInfoSync:()=>({miniProgram:{appId:'wxbb9c3b35727d8ce8'}}),navigateTo:({success})=>{page={route:GRID,$vm:grid};success();}},getCurrentPages:()=>[page],Date:{now:()=>now},setTimeout:fn=>{now+=50;onTick(now);queueMicrotask(fn);}};
 const context=vm.createContext(sandbox);
 const run=(action,opts={})=>vm.runInContext(`(${miniOperation.toString()})(${JSON.stringify(action)},${JSON.stringify(target)},${JSON.stringify({id:'test-run',ceiling:60,...opts})})`,context);
 return {run,global,grid,review,pay,api,calls,target,setPage:p=>page=p,getPage:()=>page};
}
test('Refreshes a stale date list and selects exactly one slot without review or order calls',async()=>{
 const f=fixture();f.grid.query.book_date=1795017600;f.grid.info.book_date=1795017600;
 await f.run('begin');const r=await f.run('select');assert.equal(r.route,GRID);assert.equal(f.grid.query.book_date,String(target.timestamp));
 assert.deepEqual(f.calls,{select:1,review:0,insert:0,pay:0,cancel:0});
});
test('An unpaid order, price ceiling or changed selection prevents selecting',async()=>{
 for(const kind of ['due','count','price','existing']){
  const f=fixture();if(kind==='due')f.api.getOrderDueCount=async()=>({order:{name:'Other booking'}});
  if(kind==='count')f.api.getOrderDueCount=async()=>({count:'1',order:[]});
  if(kind==='existing')f.grid.courtListByCart=[{}];await f.run('begin');
  await assert.rejects(f.run('select',{ceiling:kind==='price'?30:60}));assert.equal(f.calls.select,0);assert.equal(f.calls.insert,0);
 }
});
test('Stop while waiting for a query and expired commands prevent the next selection',async()=>{
 const f=fixture();f.api.getOrderDueCount=async()=>{f.global.__qydJob.cancelled=true;return {order:{}};};
 await f.run('begin');await assert.rejects(f.run('select'),/Stopped/);assert.equal(f.calls.select,0);
 const g=fixture();await g.run('begin');await assert.rejects(g.run('select',{validUntil:1}),/expired/);assert.equal(g.calls.select,0);
});
test('Review verifies slot and price and switches out of member-card mode before any order attempt',async()=>{
 const f=fixture();await f.run('begin');await f.run('select');await f.run('openReview');f.review.activeTab=1;
 const r=await f.run('review');assert.equal(r.reviewed,true);assert.equal(f.review.activeTab,2);assert.equal(f.calls.insert,0);
});
test('An exact booking invokes insert once and stops at unpaid payment page without paying',async()=>{
 const f=fixture();await f.run('begin');await f.run('select');await f.run('openReview');await f.run('review');
 const r=await f.run('submit');assert.equal(r.route,PAY);assert.equal(r.orderId,'123');assert.equal(r.expiresIn,600);
 assert.equal(f.calls.insert,1);assert.equal(f.calls.pay,0);assert.equal(f.calls.cancel,0);
 await assert.rejects(f.run('submit'));assert.equal(f.calls.insert,1);
});
test('Wrong date, extra slots, changed quote, member-card mode and over-limit price block insertion',async()=>{
 for(const change of [f=>f.review.shoppingCart.book_date++,f=>f.review.shoppingCart.court_list.push({}),f=>f.review.goods_ids='other',f=>f.review.activeTab=1,f=>f.review.total=999,f=>f.review.sale_list='extra']){
  const f=fixture();await f.run('begin');f.setPage({route:REVIEW,$vm:f.review});change(f);
  await assert.rejects(f.run('submit'));assert.equal(f.calls.insert,0);
 }
});
test('Rendered slots wait for the native ready state and a slow quote before submission',async()=>{
 let now=0;
 const f=fixture(time=>{now=time;if(time===10500)f.grid.bookTableState='ready';if(time===22000)f.review.info.token='ready-quote';});
 f.grid.bookTableState='loading';
 f.review.info.token='';
 await f.run('begin');await f.run('select');assert.equal(now,10500);
 await f.run('openReview');await f.run('review');assert.equal(now,22000);
 assert.equal(f.calls.select,1);assert.equal(f.calls.review,1);assert.equal(f.calls.insert,0);
});
test('A native early return reports the missing review page and never resubmits',async()=>{
 const f=fixture();f.grid.onSave=async()=>{f.calls.review++;};
 await f.run('begin');await f.run('select');
 await assert.rejects(f.run('openReview'),/review did not open/);
 assert.equal(f.calls.review,1);assert.equal(f.calls.insert,0);
});
test('A missing quote after navigation reports the stage without submitting',async()=>{
 const f=fixture();f.review.info.token='';
 await f.run('begin');await f.run('select');await f.run('openReview');
 await assert.rejects(f.run('review'),/quote did not become ready/);
 assert.equal(f.calls.insert,0);
});
test('Payment status reads the exact order detail independently of the cached payment page',async()=>{
 const f=fixture(),open={...f.pay.info,pay_status:'0',order_status:'0'};
 f.setPage({route:PAY,$vm:f.pay});
 for(const [change,status] of [[{},'unpaid'],[{pay_status:'2'},'closed'],[{order_status:'1'},'closed'],[{pay_expire_left:0},'closed'],[{order_id:'999'},'unknown'],[{pay_status:null},'unknown'],[{pay_expire_left:''},'unknown']]){
   f.api.orderDetail=async params=>{assert.equal(params.order_id,'123');return {...open,...change};};
   assert.equal((await f.run('paymentStatus',{orderId:'123'})).status,status);
 }
 assert.deepEqual(f.calls,{select:0,review:0,insert:0,pay:0,cancel:0});
});
test('Final request guard rejects a native handler producing unexpected order parameters',async()=>{
 const f=fixture();await f.run('begin');f.setPage({route:REVIEW,$vm:f.review});
 f.review.onInsertOrder=()=>f.api.insertField({goods_ids:'wrong'});
 await assert.rejects(f.run('submit'),/Unexpected order parameters/);assert.equal(f.calls.insert,0);
});
test('Cancellation after insertion never pays, retries or reports a verified lock',async()=>{
 const f=fixture();await f.run('begin');f.setPage({route:REVIEW,$vm:f.review});
 f.api.insertField=async()=>{f.calls.insert++;f.global.__qydJob.cancelled=true;return {order_id:'123',order_type:0,is_pay:0};};
 await assert.rejects(f.run('submit'),/Stopped/);assert.equal(f.calls.insert,1);assert.equal(f.calls.pay,0);
});
