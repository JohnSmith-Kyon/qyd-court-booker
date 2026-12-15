// This function is serialized into the identified mini-program context.
// It must remain self-contained; tests execute the same function in an isolated VM.
export async function miniOperation(action,target={},options={}) {
  const APP='wxbb9c3b35727d8ce8',VENUE='23372',NAME='三林体育中心室内综合馆';
  const GRID='pages/court/book',REVIEW='pages/order/confirmOrder/bookConfirmOrder/bookConfirmOrder',PAY='pages/order/pay/pay';
  if(wx.getAccountInfoSync().miniProgram.appId!==APP)throw Error('Wrong mini-program');
  const current=()=>getCurrentPages().slice(-1)[0];
  const api=global.__qydRequire('e9ee').default;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  if(action==='paymentStatus'){
    const orderId=options.orderId;
    if(typeof orderId!=='string'||!/^\d+$/.test(orderId))throw Error('Missing booking order ID');
    const detail=await api.orderDetail({order_id:orderId,ver:1.5});
    if(String(detail?.order_id)!==orderId||String(detail.venues_id)!==VENUE||String(detail.order_type)!=='0')return {status:'unknown'};
    const seconds=Number(detail.pay_expire_left);
    if(detail.pay_expire_left==null||String(detail.pay_expire_left).trim()===''||!Number.isFinite(seconds))return {status:'unknown'};
    if(seconds<=0)return {status:'closed'};
    if(String(detail.pay_status)==='0'&&String(detail.order_status)==='0')return {status:'unpaid',seconds};
    if(String(detail.pay_status)==='2'||String(detail.order_status)==='1')return {status:'closed'};
    return {status:'unknown'};
  }
  if(action==='cancel'){
    if(global.__qydJob?.id===options.id)global.__qydJob.cancelled=true;
    return {cancelled:true};
  }
  if(action==='begin'){
    global.__qydJob={id:options.id,cancelled:false,attempted:false,createdOrderId:null,expiresAt:Date.now()+12000};
    return {ready:true};
  }
  const job=global.__qydJob;
  const check=()=>{
    if(!job||global.__qydJob!==job||job.id!==options.id||job.cancelled)throw Error('Stopped');
    if(Date.now()>job.expiresAt)throw Error('Operation expired; no further action performed');
  };
  const amount=value=>{
    if(value===null||value===''||!Number.isFinite(Number(value))||Number(value)<=0||Number(value)>options.ceiling)throw Error('Price is invalid or exceeds the ceiling');
    return Number(value);
  };
  const sameTime=(a,b)=>String(a).padStart(5,'0')===String(b).padStart(5,'0');
  const exactSlot=items=>{
    if(!Array.isArray(items)||items.length!==1)throw Error('Expected exactly one selected slot');
    const s=items[0];
    if(String(s.goods_id)!==target.goodsId||s.course_name!==target.court||!sameTime(s.startTime,target.start)||!sameTime(s.endTime,target.end))throw Error('Selected court or time mismatch');
    return s;
  };
  const venueGrid=v=>{
    if(String(v?.query?.business_id)!==VENUE||String(v?.query?.category_id)!=='1')throw Error('Wrong venue or sport in the grid');
  };
  const allowedStart=()=>{
    const p=current(),v=p?.$vm;
    if(!['pages/index/index','pages/tool/expand/search','pages/courtDetail/courtDetail',GRID].includes(p?.route))throw Error('Return to the search, venue or court page before starting');
    if(p.route===GRID){venueGrid(v);if(v.courtListByCart?.length)throw Error('Clear the existing selection in WeChat first');}
    return p;
  };
  const noUnpaid=async()=>{
    const d=await api.getOrderDueCount({});
    if(!d||!Object.prototype.hasOwnProperty.call(d,'order'))throw Error('Unable to verify unpaid-order status');
    if(Number(d.count)>0||d.order?.name||d.order?.order_id)throw Error('An unpaid order exists; resolve it manually');
  };
  if(action==='preflight'){
    allowedStart();await noUnpaid();allowedStart();
    return {ready:true,route:current().route};
  }
  if(!['select','openReview','review','submit'].includes(action))throw Error('Unsupported mini-program operation');
  if(!job||job.id!==options.id||job.cancelled)throw Error('Stopped');
  job.expiresAt=options.validUntil??Date.now()+18000;
  check();
  const waitFor=async (predicate,error)=>{
    while(Date.now()<job.expiresAt){check();const value=predicate();if(value)return value;await sleep(50);}
    throw Error(error);
  };
  const readyGrid=()=>{
    const p=current(),v=p?.$vm;
    if(p?.route!==GRID||String(v?.query?.book_date)!==String(target.timestamp))return;
    if(v.bookTableState==='error')throw Error('The court grid failed to load');
    if(v.bookTableState==='ready'&&v.info?.name===NAME&&String(v.info.book_date)===String(target.timestamp)&&v.goods_list?.length)return v;
  };
  const gridSelection=()=>{
    const p=current(),v=p?.$vm;
    if(p?.route!==GRID)throw Error('Expected court grid');
    if(v.bookTableState!=='ready')throw Error('The target court grid did not become ready');
    venueGrid(v);
    if(v.info?.name!==NAME||String(v.info.book_date)!==String(target.timestamp)||String(v.query.book_date)!==String(target.timestamp))throw Error('Selected date or venue mismatch');
    exactSlot(v.courtListByCart);amount(v.total);
    if(v.orderDueCount?.name||v.transferInfo||v.activityInfo||v.openLightList?.length||v.delayLightList?.length)throw Error('Unsupported selection or unpaid order');
    return v;
  };
  const reviewSelection=()=>{
    const p=current(),v=p?.$vm,c=v?.shoppingCart;
    if(p?.route!==REVIEW||!v.info?.token)throw Error('Order review is not ready');
    if(String(c?.venues_id)!==VENUE||String(c?.category_id)!=='1'||c.shop_name!==NAME||String(c.book_date)!==String(target.timestamp))throw Error('Order venue or date mismatch');
    exactSlot(c.court_list);
    if(String(v.goods_ids)!==target.goodsId)throw Error('Order goods mismatch');
    if(Number(v.activeTab)!==2||Number(v.is_relay)||Number(c.old_order_id)||Number(c.is_reschedule)||Number(c.buy_type)||c.buy_for_order_sn)throw Error('Only ordinary unpaid court bookings are supported');
    if(v.sale_list||v.self_list||v.curSelfProduct||v.goodsList?.some(g=>Number(g.num)>0)||v.secondHouOfferObj?.trace_id)throw Error('Extra goods or slots are not allowed');
    if(!v.info.order_package?.[v.activePackage])throw Error('Order package is not ready');
    amount(v.total);amount(v.info.order_amount);
    return v;
  };
  if(action==='select'){
    let p=allowedStart();
    amount(target.displayPrice);
    // Fetch the unpaid-order check alongside the normal grid refresh.
    const due=noUnpaid().then(()=>null,e=>e);
    if(p.route===GRID){
      const v=p.$vm;
      const index=v.dateList.findIndex(d=>String(d.time)===String(target.timestamp));
      if(index>=0)v.selectDate(index);
      else {v.query.book_date=String(target.timestamp);v.dateList=[];v.refresh();}
    }else{
      await new Promise((resolve,reject)=>wx.navigateTo({
        url:'/pages/court/book?business_id=23372&category_id=1&book_date='+target.timestamp,
        success:resolve,fail:()=>reject(Error('WeChat could not open the target court grid'))
      }));
    }
    const dueError=await due;if(dueError)throw dueError;
    const v=await waitFor(readyGrid,'The target court grid did not become ready');
    check();venueGrid(v);
    const col=v.goods_list.find(c=>c.course_name===target.court);
    const item=col?.items.find(x=>String(x.goods_id)===target.goodsId);
    if(!item||String(item.state)!=='0'||item.transferInfo||item.huodong||item.groupInfo||item.good_type&&item.good_type!=='book')throw Error('Slot unavailable or not an independent booking');
    exactSlot([item]);
    if(v.courtListByCart?.length)throw Error('Selection changed while loading');
    check();await v.onNewSelected(item);check();gridSelection();
    return {court:item.course_name,start:item.startTime,end:item.endTime,displayTotal:Number(v.total),route:GRID};
  }
  if(action==='openReview'){
    await waitFor(readyGrid,'The target court grid did not become ready');
    const v=gridSelection();check();
    // The inspected onSave handler prepares the cart and opens review only.
    await v.onSave();
    await waitFor(()=>current()?.route===REVIEW,'The order review did not open; check WeChat for a prompt');
    return {route:REVIEW};
  }
  if(action==='review'){
    const quote=()=>{
      const p=current(),v=p?.$vm;
      if(p?.route!==REVIEW)throw Error('Left the order review before submission');
      if(v?.info?.token&&Number(v.activeTab)>0&&v.info.order_package?.[v.activePackage])return v;
    };
    let review=await waitFor(quote,'The order review opened but the quote did not become ready');
    if(Number(review.activeTab)!==2){
      const previous=review.info;review.selectTab(2);
      await waitFor(()=>quote()===review&&review.info!==previous&&Number(review.activeTab)===2,'The ordinary payment quote did not become ready');
    }
    check();review=reviewSelection();
    return {reviewed:true,total:Number(review.total),route:REVIEW};
  }
  const v=reviewSelection();check();
  if(job.attempted)throw Error('Order already attempted; no retry allowed');
  job.attempted=true;
  const original=api.insertField;
  if(typeof original!=='function')throw Error('Order method unavailable');
  let called=false;
  // Validate the exact parameters produced by the native review handler.
  // Credentials and the quote token stay inside this mini-program context.
  const guarded=function(params){
    api.insertField=original;
    if(called)throw Error('Duplicate order attempt');
    called=true;check();reviewSelection();
    if(String(params.goods_ids)!==target.goodsId||Number(params.goods_number)!==1||String(params.venues_id)!==VENUE||String(params.cat_id)!=='1'||String(params.category_id)!=='1'||Number(params.order_type)!==0||params.card_no||params.old_order_id||params.buy_type||params.sale_list||params.self_list)throw Error('Unexpected order parameters');
    if(params.token!==v.info.token||String(params.raise_package_id)!==String(v.info.order_package[v.activePackage].id))throw Error('Order quote changed');
    return original.call(api,params).then(r=>{
      if(!r?.order_id||Number(r.order_type)!==0||Number(r.is_pay))throw Error('Unexpected order result; inspect WeChat');
      job.createdOrderId=String(r.order_id);return r;
    });
  };
  api.insertField=guarded;
  try{
    v.onInsertOrder();
    if(!called)throw Error('Native order handler did not submit');
    const pay=await waitFor(()=>{
      const p=current(),v=p?.$vm;
      return p?.route===PAY&&job.createdOrderId&&v?.info?.order_id?v:null;
    },'The new payment page did not become ready; inspect WeChat');
    const info=pay.info;
    if(String(pay.query?.order_id)!==job.createdOrderId||String(info.order_id)!==job.createdOrderId||String(info.venues_id)!==VENUE||Number(info.order_type)!==0||!(Number(info.pay_expire_left)>0)||pay.isPaySuccess)throw Error('Unpaid order could not be verified; inspect WeChat');
    amount(info.order_amount);
    return {orderId:job.createdOrderId,amount:Number(info.order_amount),verifiedAt:Date.now(),expiresIn:Number(info.pay_expire_left),route:PAY};
  }finally{
    if(api.insertField===guarded)api.insertField=original;
  }
}
