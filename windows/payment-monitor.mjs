// Only a fresh detail lookup can make a historical booking actionable.
export class PaymentMonitor {
  constructor(bridge,now=Date.now){
    this.bridge=bridge;
    this.now=now;
    this.entry=null;
  }
  snapshot(run){
    if(run.stage!=='locked')return null;
    const payment=run.result?.payment,now=this.now();
    const verifiedAt=payment?.verifiedAt??run.finishedAt;
    if(!Number.isFinite(verifiedAt)||!Number.isFinite(payment?.expiresIn)||payment.expiresIn<=0)return {status:'unknown'};
    const deadline=verifiedAt+payment.expiresIn*1000;
    if(now>=deadline)return {status:'history'};
    if(run.active||!payment.orderId)return {status:'unknown'};
    const entry=this.entry;
    if(entry?.run!==run)return {status:'unknown',needsCheck:true};
    if(entry.status==='closed')return {status:'closed'};
    if(entry.status==='unpaid'&&now>=entry.expiresAt)return {status:'history'};
    if(now>=entry.nextCheck)return {status:'unknown',needsCheck:!entry.pending};
    return {status:entry.status,expiresAt:entry.expiresAt};
  }
  async refresh(run){
    if(!this.snapshot(run)?.needsCheck)return;
    const started=this.now(),entry={run,pending:true,status:'unknown',nextCheck:started+5000};
    this.entry=entry;
    try{
      const result=await this.bridge.paymentStatus(run.result.payment.orderId);
      if(result.status==='closed')entry.status='closed';
      if(result.status==='unpaid'&&Number.isFinite(result.seconds)&&result.seconds>0){
        entry.status='unpaid';
        entry.expiresAt=started+result.seconds*1000;
      }
    }catch{
      // A disconnected session cannot confirm the outstanding balance.
    }finally{
      entry.pending=false;
      entry.nextCheck=this.now()+5000;
    }
  }
}
