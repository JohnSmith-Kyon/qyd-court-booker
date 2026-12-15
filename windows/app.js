const $=s=>document.querySelector(s);
const UI={
  title:['趣运动抢场助手 · Windows','QYD Court Booker · Windows'],
  eyebrow:['Windows 微信 · 已登录会话','WINDOWS WECHAT / LIVE SESSION'],
  heading:['趣运动抢场助手','QYD Court Booker'],
  subtitle:['选定场地，定时执行，手动付款。','Choose one court. Schedule one attempt. Pay manually.'],
  badge:['无需滚动 · 无需 OCR','NO SCROLLING · NO OCR'],
  target:['预约目标','Booking target'],venue:['场馆','Venue'],court:['场号','Court'],timeSlot:['时段','Time slot'],weekday:['目标星期','Expected weekday'],
  sun:['周日','Sunday'],mon:['周一','Monday'],tue:['周二','Tuesday'],wed:['周三','Wednesday'],thu:['周四','Thursday'],fri:['周五','Friday'],sat:['周六','Saturday'],anyDay:['不限 · 演练用','Any · rehearsal'],
  ceiling:['价格上限 · 元','Price ceiling · CNY'],
  dateHint:['选择最新开放日期，并校验为执行日期加 6 天。周一零点对应周日，预约时长为 1 小时。','Latest released date, verified against run date + 6 days. Monday 00:00 targets Sunday. Duration: one hour.'],
  rehearsal:['演练与放场设置','Rehearsal & release settings'],manualDate:['手动指定日期 · 可选','Manual date override · optional'],grace:['等待新日期开放 · 秒','Release grace · seconds'],
  graceHint:['仅在新日期尚未开放时限时重试查询；场地售罄或下单后不重试。正式抢场前请清空手动日期。','Only an unreleased date is retried, at bounded intervals. Sold-out slots and order attempts are never retried. Clear the manual date before a release run.'],
  connect:['检查就绪状态','Check readiness'],query:['查询目标场次','Query target'],dry:['选场演练 · 不下单','Dry run · no order'],when:['执行时间 · 上海时间（UTC+8）','Run once at · Shanghai time (UTC+8)'],mode:['定时执行方式','Scheduled action'],
  bookMode:['创建待付款订单 · 手动付款','Create unpaid booking · manual payment'],dryMode:['仅选场 · 不下单','Select only · no order'],schedule:['启动定时任务','Arm scheduled run'],book:['立即锁单 · 待付款','Book now · unpaid order'],
  readyHint:['保持电脑唤醒、趣运动已登录，停留在搜索页、场馆页或未选场的场地表。执行期间不要操作小程序；请先清除上次演练的选场。','Keep this PC awake and 趣运动 logged in. Leave WeChat on the search, venue or empty court grid. Do not operate the mini-program during a run. Clear a previous dry-run selection first.'],
  connection:['连接与付款说明','Connection & payment boundary'],
  connectionHint:['先启动工具，再打开 Windows 微信中的趣运动。若调试连接刚启动，请重新打开小程序。锁单后停在确认支付页，不自动付款或取消订单。下单流程已核对源码并通过模拟测试，真实演练仅验证到选场。','Start this tool before opening 趣运动 in Windows WeChat. If the debugger has just started, reopen the mini-program. Booking stops on the payment confirmation page; no payment or cancellation is performed. The booking path is source-reviewed and simulation-tested; live tests have stopped at selection.'],
  monitor:['执行状态','Run monitor'],stop:['停止任务','Stop run'],lastResult:['最近结果','Last result'],apiPaths:['已观测到的接口路径','Observed API paths'],
  serviceHint:['关闭浏览器后，本地服务仍会执行已启动的定时任务，请用“停止任务”解除定时。服务重启后不会恢复任务。已发出的请求无法撤回，下单结果不确定时请先在微信中检查。','The local service keeps an armed run active even if this browser closes. Use Stop run to disarm. Restarting the service does not resume a run. An in-flight action cannot be undone; check WeChat after an uncertain order result.'],
  noRun:['尚未执行任务。','No run yet.'],noQuery:['尚未查询。','No query yet.'],noRequests:['尚未观测到请求。','No observed requests.'],noTiming:['暂无耗时数据。','No timing data.'],
  datePlaceholder:['待选日期','date'],intent:['目标 {date} · {court} 号场 · {time} · 上限 ¥{ceiling}。','Target {date} · court {court} · {time} · ceiling ¥{ceiling}. '],
  dryIntent:['仅选场，不锁场。','Stops at selection; does not lock the court.'],bookIntent:['创建一笔待付款订单，请在微信中手动付款。','Creates one unpaid order; pay manually in WeChat.'],
  available:['查询时可订','available when queried'],unavailable:['查询时不可订','unavailable'],noSlot:['未找到完全匹配的场次。','Exact slot not found.'],
  cellPrice:['场次标价：¥{amount}','Cell price: ¥{amount}'],selection:['已在微信中选中 · 合计 ¥{amount}。仅选中场地不代表锁单。','Selected in WeChat · total ¥{amount}. Selection alone does not lock the court.'],
  payment:['锁单记录 · ¥{amount} · 核验时付款剩余 {seconds} 秒。','Booking record · ¥{amount} · {seconds}s remained at verification.'],
  paymentWindow:['刚刚核实这笔订单仍待付款。请在微信倒计时结束前手动付款。','This order was just verified as unpaid. Pay manually before the WeChat countdown ends.'],
  paymentUnknown:['当前付款状态未核实，请在微信中查看。','Current payment status unverified. Check the order in WeChat.'],
  paymentClosed:['已核实，上次锁单的订单当前无需付款。','The last booking was checked and is no longer awaiting payment.'],
  pastPayment:['当前没有执行中的任务。上次锁单记录的付款时限已过。','No run is active. The payment window recorded for the last booking has ended.'],
  lockedRecord:['锁单时已核验待付款状态。','The order was awaiting payment when verified.'],
  timing:['日期查询：{dates} 毫秒\n场地查询：{table} 毫秒\n查询合计：{total} 毫秒','Dates: {dates} ms\nCourt table: {table} ms\nQuery: {total} ms'],selectionTiming:['\n选场：{ms} 毫秒','\nSelection: {ms} ms'],
  triggerDelay:['触发延迟：{ms} 毫秒','Trigger delay: {ms} ms'],executing:['正在执行','Executing'],countdown:['距执行还有 {h} 小时 {m} 分 {s} 秒','Starts in {h}h {m}m {s}s']
};
// Keep service logs and errors in English; translate their presentation in the browser.
const ZH_MESSAGES={
  'Opening the order review for the selected court.':'正在打开所选场次的订单确认页。',
  'Order review opened. Checking the quote, slot and price ceiling.':'已进入确认页，正在核对报价、场次和价格上限。',
  'Ordinary payment quote and exact slot verified.':'已核对普通付款报价和目标场次。',
  'Booking stopped before order submission.':'任务已停止，助手尚未提交订单。',
  'The order was awaiting payment when verified.':'锁单时已核验待付款状态。',
  'The court grid failed to load':'场地表加载失败。',
  'WeChat could not open the target court grid':'微信未能打开目标场地表。',
  'WeChat timed out while selecting the court. Bring the mini-program to the foreground and inspect the page.':'选场时微信响应超时。请将小程序切到前台，检查场地表。',
  'WeChat timed out while opening the order review. Bring the mini-program to the foreground and inspect the page.':'打开确认页时微信响应超时。请将小程序切到前台，查看场地页是否有提示。',
  'WeChat timed out while checking the order quote. Bring the mini-program to the foreground and inspect the page.':'核对报价时微信响应超时。请将小程序切到前台，检查确认页。',
  'The target court grid did not become ready':'目标日期的场地表未加载就绪。',
  'The order review did not open; check WeChat for a prompt':'确认页未打开，请查看微信场地页是否有提示。',
  'Left the order review before submission':'提交前已离开订单确认页。',
  'The order review opened but the quote did not become ready':'确认页已打开，报价未加载就绪。',
  'The ordinary payment quote did not become ready':'普通付款报价未加载就绪。',
  'The new payment page did not become ready; inspect WeChat':'新订单付款页未加载就绪，请在微信中核实。',
  'Connecting to local service…':'正在连接本地服务…',
  'No run armed.':'尚未启动定时任务。',
  'Checking WeChat before arming.':'正在检查微信是否就绪。',
  'Stop requested. An in-flight call cannot be undone.':'已请求停止。已发出的请求无法撤回。',
  'Exact selection verified. No order submitted; the court is not locked.':'已核对并选中目标场次。未提交订单，场地尚未锁定。',
  'Checking the order review, exact slot and price ceiling.':'正在核对订单场次和价格上限。',
  'Creating one unpaid order. No retry will be performed.':'正在创建一笔待付款订单，不会重试下单。',
  'Order outcome needs checking in WeChat. No retry or cancellation performed.':'下单结果需在微信中核实。工具未重试，也未取消订单。',
  'Service restarted. The run was not resumed; inspect WeChat before starting again.':'服务已重启，任务未恢复。再次执行前请先检查微信。',
  'Restart the local service to load this version.':'请重启本地服务以加载此版本。',
  'Local service disconnected. Inspect WeChat before starting again.':'本地服务已断开。再次执行前请先检查微信。',
  'Readiness check passed. No unpaid order or selected slot was found.':'上次就绪检查通过，当时没有待付款订单或已选场次。',
  'Query complete. No selection or order created.':'查询完成，未选场或创建订单。',
  'Use a Shanghai date and time':'请填写上海时间的日期和时刻。',
  'Invalid scheduled time':'执行时间无效。',
  'Unknown target parameter':'目标参数无法识别。',
  'Invalid weekday':'目标星期无效。',
  'Invalid price ceiling':'价格上限无效。',
  'Release grace must be 0–60 seconds':'等待新日期开放的时间须为 0–60 秒。',
  'Invalid target date':'目标日期无效。',
  'Target date does not match the expected weekday':'目标日期与所选星期不符，请检查星期或手动日期。',
  'Target time has already ended':'目标时段已经结束。',
  'A run is already active':'已有任务正在等待或执行。',
  'Invalid run mode':'执行方式无效。',
  'Schedule must be in the future and within eight days':'执行时间必须晚于当前时间，且在未来 8 天内。',
  'Stopped':'已停止。',
  'Missed scheduled time by more than five seconds; no catch-up run performed':'已错过设定时间超过 5 秒，未补执行任务。',
  'Invalid host':'本地服务地址无效。',
  'Invalid URL':'请求地址无效。',
  'Not found':'未找到请求的内容。',
  'Method not allowed':'不支持此请求方式。',
  'Invalid local session':'本地会话已失效，请刷新页面。',
  'Unsupported action':'不支持此操作。',
  'A run or operation is already active; stop it first':'已有任务或操作正在进行，请先停止。',
  'Request too large':'请求内容过大。',
  'Expected an object':'请求数据格式无效。',
  'Unknown run parameter':'执行参数无法识别。',
  'Connection check accepts no parameters':'连接检查不接受附加参数。',
  'Wrong mini-program':'当前连接的不是趣运动小程序。',
  'Operation expired; no further action performed':'操作已超时，未继续执行。',
  'Price is invalid or exceeds the ceiling':'金额无效或超过设定上限。',
  'Expected exactly one selected slot':'必须且只能选择一个场次。',
  'Selected court or time mismatch':'已选场号或时段与目标不符。',
  'Wrong venue or sport in the grid':'当前场地表的场馆或运动项目不符。',
  'Return to the search, venue or court page before starting':'请先返回搜索页、场馆页或选场页。',
  'Clear the existing selection in WeChat first':'请先在微信中清除已有的选场。',
  'Unable to verify unpaid-order status':'无法确认是否存在待付款订单。',
  'An unpaid order exists; resolve it manually':'已有待付款订单，请先在微信中手动处理。',
  'Unsupported mini-program operation':'不支持此小程序操作。',
  'Page did not reach the expected state; no retry performed':'页面未进入预期状态，未重试操作。',
  'Expected court grid':'当前应停留在选场页。',
  'Selected date or venue mismatch':'已选日期或场馆与目标不符。',
  'Unsupported selection or unpaid order':'选场类型不受支持，或已有待付款订单。',
  'Order review is not ready':'订单核对页尚未就绪。',
  'Order venue or date mismatch':'订单场馆或日期与目标不符。',
  'Order goods mismatch':'订单场次与目标不符。',
  'Only ordinary unpaid court bookings are supported':'仅支持普通场地预约并停在待付款，不支持当前订单类型。',
  'Extra goods or slots are not allowed':'不支持额外加购商品或场次。',
  'Order package is not ready':'订单套餐信息尚未就绪。',
  'Slot unavailable or not an independent booking':'场次已不可订，或不是独立场次。',
  'Selection changed while loading':'加载期间已选场次发生变化。',
  'Order already attempted; no retry allowed':'已经尝试下单，不允许重复尝试。',
  'Order method unavailable':'下单功能暂不可用。',
  'Duplicate order attempt':'检测到重复下单操作。',
  'Unexpected order parameters':'下单参数与预期不符。',
  'Order quote changed':'订单报价已变化。',
  'Unexpected order result; inspect WeChat':'下单结果与预期不符，请检查微信。',
  'Native order handler did not submit':'小程序未提交订单。',
  'Unpaid order could not be verified; inspect WeChat':'无法确认待付款订单，请检查微信。',
  'Invalid court or hour':'场号或时段无效。',
  'Invalid date':'日期无效。',
  'Venue response mismatch':'返回的场馆信息不符。',
  'Date response mismatch':'返回的日期不符。',
  'Unexpected table response':'场地表数据格式与预期不符。',
  'Unexpected slot schema':'场次数据格式与预期不符。',
  'CDP failure':'调试连接发生错误。',
  'Debugger disconnected':'调试连接已断开。',
  'Debugger not available on port 62000':'调试服务未就绪，请用启动脚本重新打开工具。',
  'Start the debugger and reopen 趣运动 in Windows WeChat':'请先启动工具，再重新打开 Windows 微信中的趣运动。',
  'Mini-program response timed out; no retry performed':'小程序响应超时，未重试操作。',
  'Mini-program operation failed':'小程序操作失败。',
  'Open 趣运动 in Windows WeChat after starting the debugger':'请先启动工具，再打开 Windows 微信中的趣运动。',
  'Only court information queries are allowed':'此查询接口仅允许读取场地信息。',
  'Venue mismatch':'场馆与目标不符。',
  'Released date does not match the intended target':'最新开放日期与目标日期不符。',
  'Log in to 趣运动 first':'请先登录趣运动。',
  'Target is unavailable; no selection performed':'目标场次不可订，未执行选场。',
  'This preview supports a single independent one-hour slot':'仅支持单个独立场次，时长为 1 小时。',
  'Failed to fetch':'无法连接本地服务，请确认工具仍在运行。'
};
let language='zh-CN';
try{if(localStorage.getItem('qyd-windows-language')==='en')language='en';}catch{}
function t(key,values={}){return (UI[key]?.[language==='en'?1:0]||key).replace(/\{(\w+)\}/g,(whole,name)=>values[name]??whole);}
function message(raw){
  const text=String(raw||'');
  const log=text.match(/^(\d\d:\d\d:\d\d\.\d{3}\s+)(.*)$/);if(log)return log[1]+message(log[2]);
  if(text==='Unpaid booking verified. Complete payment manually in WeChat before it expires.')return t('lockedRecord');
  if(language==='en'||!text)return text;
  if(Object.hasOwn(ZH_MESSAGES,text))return ZH_MESSAGES[text];
  if(text.startsWith('Error: '))return message(text.slice(7));
  let m;
  if((m=text.match(/^Ready for (.+) Shanghai; target ([\d-]+), court (\d+), (.+), ceiling CNY ([\d.]+), mode (dry|book)\.$/)))return `已就绪，等待上海时间 ${m[1].replace('T',' ')} 执行；目标 ${m[2]}，${m[3]} 号场，${m[4]}，上限 ¥${m[5]}，${m[6]==='dry'?'仅选场演练':'创建待付款订单'}。`;
  if((m=text.match(/^Ready for (.+) Shanghai; target (.+)\.$/)))return `已就绪，等待上海时间 ${m[1].replace('T',' ')} 执行；目标日期 ${m[2]}。`;
  if((m=text.match(/^Triggered ([\d.-]+) ms after the requested time\. Reading released dates\.$/)))return `已触发，比设定时间晚 ${m[1]} 毫秒。正在查询开放日期。`;
  if((m=text.match(/^Waiting for (.+) to be released\.$/)))return `正在等待 ${m[1]} 开放预约。`;
  if((m=text.match(/^Selecting court (\d+), (.+)\.$/)))return `正在选择 ${m[1]} 号场，${m[2]}。`;
  if((m=text.match(/^Requested date (.+) is not released$/)))return `目标日期 ${m[1]} 尚未开放预约。`;
  return text;
}
let token='',initialized=false,pending=false,latest=null,clockBase=0,clockSeen=0,resultKey='',shownRun='',uiStatus='Connecting to local service…',uiError='';
let lastCheck=null;
let paymentCheckPending=false;
let refreshId=0;
let appliedRefresh=0;
function runStatus(s){
  const run=s.run;
  if(s.payment?.status==='unpaid'&&s.payment.expiresAt>s.now)return 'paymentWindow';
  if(lastCheck&&lastCheck.runId===run.id&&!run.active)return lastCheck.message;
  if(run.stage==='failed'&&run.mode==='book'&&run.orderAttempted===false)return 'Booking stopped before order submission.';
  if(run.stage!=='locked')return run.message;
  if(s.payment?.status==='history')return 'pastPayment';
  if(s.payment?.status==='closed')return 'paymentClosed';
  return 'paymentUnknown';
}
for(let h=7;h<=21;h++)$('#hour').add(new Option(`${h}:00–${h+1}:00`,h));
function config(){const c={};for(const el of $('#target').elements)if(el.name)c[el.name]=el.value;for(const k of ['court','hour','weekday','ceiling','releaseGrace'])c[k]=Number(c[k]);return c;}
function save(){try{localStorage.setItem('qyd-windows-config',JSON.stringify({...config(),when:$('#when').value,mode:$('#mode').value}));}catch{}}
function intent(){
  let target=$('#date').value;const when=$('#when').value;
  if(!target&&when){const ms=Date.parse(when+'+08:00');if(Number.isFinite(ms))target=new Date(ms+6*86400000+8*3600000).toISOString().slice(0,10);}
  $('#intent').textContent=t('intent',{date:target||t('datePlaceholder'),court:$('#court').value,time:$('#hour').selectedOptions[0]?.text||'',ceiling:$('#ceiling').value})+t($('#mode').value==='dry'?'dryIntent':'bookIntent');
}
function lockControls(){
  const locked=pending||latest?.busy||latest?.run?.active;
  for(const id of ['connect','query','dry','book','schedule','when','mode'])$('#'+id).disabled=!!locked;
  for(const el of $('#target').elements)if(el.name)el.disabled=!!locked;
  $('#stop').disabled=!latest?.run?.active||latest?.run?.stage==='stopping';
}
function showResult(data){
  const key=language+JSON.stringify(data);if(key===resultKey)return;resultKey=key;
  $('#result').replaceChildren();if(!data){$('#timings').textContent=t('noQuery');return;}
  const line=text=>{const p=document.createElement('p');p.textContent=text;$('#result').append(p);};
  line(`${data.date} · ${data.name}`);
  if(data.target){const slot=data.target,court=language==='en'?slot.court.replace(/^(\d+)号场$/,'Court $1'):slot.court;line(`${court} · ${slot.start}–${slot.end} · ${t(slot.available?'available':'unavailable')}`);line(t('cellPrice',{amount:slot.displayPrice}));}else line(t('noSlot'));
  if(data.selection)line(t('selection',{amount:data.selection.displayTotal}));
  if(data.payment)line(t('payment',{amount:data.payment.amount,seconds:data.payment.expiresIn}));
  const timing=data.timings;$('#timings').textContent=timing?t('timing',{dates:timing.datesMs,table:timing.tableMs,total:timing.totalMs})+(timing.previewMs!==undefined?t('selectionTiming',{ms:timing.previewMs}):''):t('noTiming');
}
function render(){
  $('#status').textContent=Object.hasOwn(UI,uiStatus)?t(uiStatus):message(uiStatus);$('#error').textContent=message(uiError);
  $('#logs').textContent=latest?.run.logs.map(message).join('\n')||t('noRun');
  $('#events').textContent=latest?.events.map(x=>`${x.method} ${x.path}`).join('\n')||t('noRequests');
  const s=latest;showResult(s?.run.result&&(!s.last||s.run.result.queriedAt>=s.last.queriedAt)?s.run.result:s?.last);
  countdown();
}
function applyLanguage(){
  document.documentElement.lang=language;document.title=t('title');$('#language').value=language;
  for(const el of document.querySelectorAll('[data-i18n]'))el.textContent=t(el.dataset.i18n);
  intent();render();
}
async function refresh(){
  const requestId=++refreshId;
  try{
    const response=await fetch('/api/state');if(!response.ok)throw Error();const s=await response.json();
    if(requestId<appliedRefresh)return;
    appliedRefresh=requestId;
    if(s.version!==3)throw Error('Restart the local service to load this version.');
    if(latest?.run.id!==s.run.id){lastCheck=null;uiError='';}
    token=s.token;latest=s;clockBase=s.now;clockSeen=performance.now();
    if(!initialized){
      let saved={};try{saved=JSON.parse(localStorage.getItem('qyd-windows-config')||'{}');}catch{}
      const c=s.run.active?s.run.config:{...s.defaults,...saved};
      for(const k of Object.keys(s.defaults))if($('#'+k))$('#'+k).value=c[k];
      $('#mode').value=s.run.active?s.run.mode:saved.mode||'book';
      $('#when').value=s.run.active?new Date(s.run.runAt+8*3600000).toISOString().slice(0,19):saved.when&&Date.parse(saved.when+'+08:00')>s.now?saved.when:s.nextWhen;
      initialized=true;intent();
    }
    if(s.run.active&&shownRun!==s.run.id){
      for(const k of Object.keys(s.defaults))$('#'+k).value=s.run.config[k];
      $('#mode').value=s.run.mode;$('#when').value=new Date(s.run.runAt+8*3600000).toISOString().slice(0,19);
      shownRun=s.run.id;intent();
    }
    if(lastCheck&&(lastCheck.runId!==s.run.id||s.run.active)){lastCheck=null;uiError='';}
    uiStatus=runStatus(s);if(s.run.error&&!lastCheck)uiError=s.run.error;
    if(s.payment?.needsCheck&&!s.busy&&!pending&&!paymentCheckPending&&!document.hidden){
      paymentCheckPending=true;
      fetch('/api/payment-status',{method:'POST',headers:{'Content-Type':'application/json','X-Session-Token':token},body:'{}'})
        .catch(()=>{}).finally(()=>{paymentCheckPending=false;});
    }
    render();lockControls();return s;
  }catch(e){
    if(requestId<appliedRefresh)return;
    appliedRefresh=requestId;
    uiStatus=e.message||'Local service disconnected. Inspect WeChat before starting again.';
    render();for(const b of document.querySelectorAll('button'))b.disabled=true;
  }
}
function countdown(){
  const r=latest?.run;
  if(!r?.active){$('#countdown').textContent=r?.triggerLatenessMs!=null?t('triggerDelay',{ms:r.triggerLatenessMs}):'';return;}
  const remaining=r.runAt-(clockBase+performance.now()-clockSeen);
  if(remaining<=0){$('#countdown').textContent=t('executing');return;}
  const seconds=Math.ceil(remaining/1000);$('#countdown').textContent=t('countdown',{h:Math.floor(seconds/3600),m:Math.floor(seconds/60)%60,s:seconds%60});
}
async function action(kind){
  if(pending)return;
  if(kind!=='stop'&&!$('#target').reportValidity())return;
  if(kind==='schedule'&&!$('#when').reportValidity())return;
  const c=config();save();let path,body;
  if(kind==='stop'){path='/api/stop';body={};}
  else if(kind==='connect'){path='/api/connect';body={};}
  else if(kind==='query'){path='/api/query';body=c;}
  else{path='/api/start';body={mode:kind==='schedule'?$('#mode').value:kind==='dry'?'dry':'book',config:c,when:kind==='schedule'?$('#when').value:''};}
  const runId=latest?.run.id;
  lastCheck=null;pending=true;lockControls();uiError='';render();
  try{
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Session-Token':token},body:JSON.stringify(body)});
    const data=await response.json();if(!response.ok)throw Error(data.error);
    if(kind==='connect'||kind==='query'){
      lastCheck={runId,message:kind==='connect'?'Readiness check passed. No unpaid order or selected slot was found.':'Query complete. No selection or order created.'};
      uiError='';
    }
    await refresh();
  }catch(e){uiError=e.message;$('#error').textContent=message(uiError);}
  finally{pending=false;lockControls();}
}
for(const id of ['connect','query','dry','book','schedule','stop'])$('#'+id).onclick=()=>action(id);
for(const form of [$('#target'),$('.schedule')])form.addEventListener('change',()=>{intent();save();});
$('#target').addEventListener('submit',e=>e.preventDefault());
$('#language').addEventListener('change',()=>{language=$('#language').value==='en'?'en':'zh-CN';try{localStorage.setItem('qyd-windows-language',language);}catch{}applyLanguage();});
applyLanguage();refresh();setInterval(refresh,750);setInterval(countdown,200);
