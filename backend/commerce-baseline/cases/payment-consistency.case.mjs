import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { orderPayload, pendingOrder } from '../support/fixtures.mjs';
import { signedCallback, SECRET } from '../support/vnpay.mjs';
import { invoke } from '../support/barriers.mjs';

const barrier = { key: 'order.findUnique', inside: false };
const simultaneous = { ...barrier, releaseTogether: true };
const action = query => ({ operation: 'ipn', args: { query } });
const effects = s => ({
  size: s.sizes[0].stock, product: s.products[0].stock,
  points: s.users.filter(u => u.role === 'CUSTOMER').reduce((sum,u) => sum+u.points,0),
  purchases: s.behaviors.filter(b => b.actionType === 'PURCHASE').length,
  paid: s.notifications.filter(n => n.type === 'ORDER_PAID').length,
  awards: s.notifications.filter(n => n.title === 'Reward Points Earned').length,
});
const once = { size:4, product:4, points:2, purchases:1, paid:2, awards:1 };
const none = stock => ({ size:stock, product:stock, points:0, purchases:0, paid:0, awards:0 });
const receipt = (s, orderId, count = 1) => {
  const found = s.receipts.filter(r => r.orderId === orderId);
  assert.equal(found.length,count);
  for (const r of found) {
    assert.equal(r.amount,'250000'); assert.equal(r.paymentMethod,'VNPAY');
    assert.equal(r.responseCode,'00');
  }
};
const resign = query => {
  const { vnp_SecureHash, ...params } = query;
  const enc = value => encodeURIComponent(value).replace(/%20/g,'+');
  const text = Object.keys(params).sort().map(k=>enc(k)+'='+enc(params[k])).join('&');
  return {...params,vnp_SecureHash:crypto.createHmac('sha512',SECRET).update(text).digest('hex')};
};
const failedSettlementFault = {key:'notification.createMany',inside:true,after:true};

export default [
 {id:'060',name:'2A simultaneous release of identical IPNs settles once',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture),query=signedCallback(o.id);
  const r=await c.race(action(query),action(query),simultaneous);
  assert.equal(r.actors.every(a=>a.ok&&a.value.RspCode==='00'),true);
  const s=await c.capture();assert.deepEqual(effects(s),once);receipt(s,o.id);
 }},
 {id:'061',name:'2A failure-first race recovers to successful settlement',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.race(action(signedCallback(o.id,{success:false})),action(signedCallback(o.id)),barrier);
  const s=await c.capture();assert.equal(s.orders[0].paymentStatus,'PAID');
  assert.deepEqual(effects(s),once);receipt(s,o.id);
 }},
 {id:'062',name:'2A distinct successful transactions retain both receipts but settle once',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  const first=signedCallback(o.id,{transaction:'111111'}),second=signedCallback(o.id,{transaction:'222222'});
  await c.race(action(first),action(second),barrier);
  const s=await c.capture();assert.deepEqual(effects(s),once);receipt(s,o.id,2);
  assert.equal(s.orders[0].transactionId,'111111');
  const returned=await c.success('returnHttp',{query:second});
  assert.equal(returned.body.success,false);assert.equal(returned.body.reconciliationRequired,true);
 }},
 {id:'063',name:'2A provider transaction cannot be rebound to another order',kind:'DEFECT',concurrent:true,async run(c){
  const a=await pendingOrder(c.db,c.fixture);
  const b=await pendingOrder(c.db,{...c.fixture,a:c.fixture.b});
  const r=await c.race(action(signedCallback(a.id)),action(signedCallback(b.id)),simultaneous);
  assert.equal(r.actors.filter(a=>a.ok).length,1);
  assert.equal(r.actors.find(a=>!a.ok).error.message,'PAYMENT_RECEIPT_CONFLICT');
  const s=await c.capture();assert.equal(s.receipts.length,1);
  assert.equal(s.orders.filter(o=>o.paymentStatus==='PAID').length,1);assert.deepEqual(effects(s),once);
 }},
 {id:'064',name:'2A cancelled order retains late receipt without any payment effects',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.success('cancel',{orderId:o.id,userId:c.fixture.a.id});
  const before=await c.capture();c.evidence.beforePayment=before;
  const query=signedCallback(o.id);
  for(let i=0;i<2;i++)assert.equal((await c.success('ipn',{query})).RspCode,'00');
  const returned=await c.success('returnHttp',{query});
  assert.equal(returned.body.success,false);assert.equal(returned.body.settled,false);
  assert.equal(returned.body.receiptRecorded,true);assert.equal(returned.body.reconciliationRequired,true);
  const s=await c.capture();receipt(s,o.id);assert.equal(s.orders[0].status,'CANCELLED');
  assert.deepEqual(effects(s),effects(before));assert.equal(s.notifications.length,before.notifications.length);
 }},
 {id:'065',name:'2A stockout receipt survives failure callback and settles on a later safe retry',kind:'DEFECT',seed:{stock:0},async run(c){
  const o=await pendingOrder(c.db,c.fixture),query=signedCallback(o.id);
  await c.success('ipn',{query:signedCallback(o.id,{success:false})});
  assert.equal((await c.success('ipn',{query})).RspCode,'99');
  await c.success('ipn',{query:signedCallback(o.id,{success:false})});
  const returned=await c.success('returnHttp',{query});
  assert.equal(returned.body.success,false);assert.equal(returned.body.receiptRecorded,true);
  assert.equal(returned.body.reconciliationRequired,true);
  let s=await c.capture();c.evidence.stockout=s;receipt(s,o.id);
  assert.deepEqual(effects(s),none(0));assert.equal(s.orders[0].status,'PENDING');
  assert.equal(s.orders[0].paymentStatus,'PENDING');assert.equal(s.orders[0].transactionId,null);
  const link=await c.invoke('paymentLink',{orderId:o.id,userId:c.fixture.a.id});
  assert.equal(link.ok,false);assert.equal(link.error.message,'PAYMENT_REQUIRES_RECONCILIATION');
  // Synthetic replenishment, solely in this fresh scenario database.
  await c.db.productSize.update({where:{id:c.fixture.product.sizes[0].id},data:{stock:1}});
  await c.db.product.update({where:{id:c.fixture.product.id},data:{stock:1}});
  await c.success('ipn',{query});await c.success('ipn',{query});
  s=await c.capture();receipt(s,o.id);assert.deepEqual(effects(s),{...once,size:0,product:0});
  assert.equal(s.orders[0].paymentStatus,'PAID');
 }},
 {id:'066',name:'2A failure after staff notification rolls back every settlement effect',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture),query=signedCallback(o.id);
  const r=await c.invoke('ipn',{query},failedSettlementFault);
  assert.equal(r.ok,false);assert.equal(r.error.message,'INJECTED_TEST_FAILURE');
  let s=await c.capture();c.evidence.rollback=s;receipt(s,o.id);
  assert.deepEqual(effects(s),none(5));assert.equal(s.notifications.length,0);
  assert.equal(s.orders[0].paymentStatus,'PENDING');assert.equal(s.cartItems.length,2);
  await c.success('ipn',{query});s=await c.capture();receipt(s,o.id);assert.deepEqual(effects(s),once);
 }},
 {id:'067',name:'2A P2034 retry rolls back a real transaction then applies effects once',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture),query=signedCallback(o.id);
  const r=await c.invoke('ipn',{query},{...failedSettlementFault,code:'P2034'});
  assert.equal(r.ok,true);assert.equal(r.value.RspCode,'00');
  assert.equal(r.trace.filter(t=>t.injectedFault?.code==='P2034').length,1);
  assert.equal(r.trace.filter(t=>t.transaction).length,3);
  const s=await c.capture();receipt(s,o.id);assert.deepEqual(effects(s),once);
 }},
 {id:'068',name:'2A callbacks preserve existing fulfillment and terminal states',kind:'DEFECT',async run(c){
  let index=0;
  for(const status of ['PREPARING','SHIPPED','COMPLETED']){
   const o=await pendingOrder(c.db,c.fixture,'VNPAY',status),transaction=String(800001+index++);
   await c.db.order.update({where:{id:o.id},data:{paymentStatus:'PAID',transactionId:transaction}});
   await c.success('ipn',{query:signedCallback(o.id,{transaction})});
   const s=await c.capture();assert.equal(s.orders.find(x=>x.id===o.id).status,status);receipt(s,o.id);
  }
  const unpaid=await pendingOrder(c.db,c.fixture,'VNPAY','SHIPPED');
  const returned=await c.success('returnHttp',{query:signedCallback(unpaid.id,{transaction:'899999'})});
  assert.equal(returned.body.success,false);
  const s=await c.capture();assert.equal(s.orders.find(x=>x.id===unpaid.id).status,'SHIPPED');
  assert.deepEqual(effects(s),none(5));assert.equal(s.receipts.length,4);
 }},
 {id:'069',name:'2A authenticated malformed and conflicting payment fields are rejected',kind:'CONTROL',async run(c){
  const o=await pendingOrder(c.db,c.fixture),valid=signedCallback(o.id);
  const invalid=[
   [{vnp_TmnCode:'OTHER'},'97'],[{vnp_TransactionStatus:'02'},'99'],
   [{vnp_ResponseCode:'24'},'99'],[{vnp_TransactionStatus:'04'},'99'],
   [{vnp_TransactionStatus:'01'},'99'],[{vnp_TransactionNo:'0'},'99'],
   [{vnp_TransactionNo:'00123'},'99'],[{vnp_TransactionNo:'abc'},'99'],
   [{vnp_TransactionNo:'1234567890123456'},'99'],[{vnp_TxnRef:'1e0'},'99'],
   [{vnp_Amount:'24999900'},'04'],[{vnp_BankCode:'X'.repeat(21)},'99'],
  ];
  for(const [fields,code] of invalid){
   const r=await c.success('ipn',{query:resign({...valid,...fields})});assert.equal(r.RspCode,code);
  }
  const missing={...valid};delete missing.vnp_TransactionStatus;
  assert.equal((await c.success('ipn',{query:resign(missing)})).RspCode,'99');
  assert.equal((await c.success('ipn',{query:{...valid,vnp_TxnRef:['1','2']}})).RspCode,'97');
  const s=await c.capture();assert.equal(s.receipts.length,0);assert.deepEqual(effects(s),none(5));
  assert.equal(s.orders[0].paymentStatus,'PENDING');
 }},
 {id:'070',name:'2A real VNPay checkout and browser return settle normally',kind:'CONTROL',async run(c){
  const o=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY')});
  const link=await c.success('paymentLink',{orderId:o.id,userId:c.fixture.a.id});
  assert.equal(new URL(link.paymentUrl).searchParams.get('vnp_Amount'),'25000000');
  const returned=await c.success('returnHttp',{query:signedCallback(o.id)});
  assert.equal(returned.statusCode,200);assert.equal(returned.body.success,true);
  assert.equal(returned.body.receiptRecorded,true);assert.equal(returned.body.settled,true);
  const s=await c.capture();receipt(s,o.id);assert.deepEqual(effects(s),once);
 }},
 {id:'073',name:'2A two online settlements cannot consume the same final stock unit',kind:'DEFECT',seed:{stock:1},concurrent:true,async run(c){
  const a=await pendingOrder(c.db,c.fixture),b=await pendingOrder(c.db,{...c.fixture,a:c.fixture.b});
  await c.race(action(signedCallback(a.id,{transaction:'731111'})),
   action(signedCallback(b.id,{transaction:'732222'})),simultaneous);
  const s=await c.capture();assert.equal(s.receipts.length,2);
  assert.equal(s.orders.filter(o=>o.paymentStatus==='PAID').length,1);
  assert.deepEqual(effects(s),{...once,size:0,product:0});
 }},
 {id:'074',name:'2A exhausted P2034 retries retain receipt without partial settlement',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture),query=signedCallback(o.id);
  // This case explicitly expects a database error, so inspect it directly rather
  // than using c.invoke's fail-fast unexpected-database-error classification.
  const r=await invoke(c.runId,c.database,'ipn',{query},{...failedSettlementFault,code:'P2034',times:3});
  c.evidence.expectedRetryExhaustion=r;
  assert.equal(r.ok,false);assert.equal(r.error.code,'P2034');
  assert.equal(r.trace.filter(t=>t.injectedFault).length,3);
  assert.equal(r.trace.filter(t=>t.transaction).length,4);
  const s=await c.capture();receipt(s,o.id);assert.deepEqual(effects(s),none(5));
  assert.equal(s.notifications.length,0);assert.equal(s.orders[0].paymentStatus,'PENDING');
 }},
];
