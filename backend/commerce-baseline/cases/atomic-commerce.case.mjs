import assert from 'node:assert/strict';
import { orderPayload, pendingOrder } from '../support/fixtures.mjs';
import { signedCallback } from '../support/vnpay.mjs';
import { invoke } from '../support/barriers.mjs';

const failedBroadcast = {key:'notification.createMany',inside:true,after:true};
const injected = r => {assert.equal(r.ok,false);assert.equal(r.error.message,'INJECTED_TEST_FAILURE');};
const points = s => s.users.find(u=>u.role==='CUSTOMER').points;
const awardCount = s => s.notifications.filter(n=>n.title==='Reward Points Earned').length;
const stockConsistent = s => {for(const p of s.products){assert.ok(p.stock>=0);assert.equal(p.stock,s.sizes.filter(v=>v.productId===p.id).reduce((n,v)=>n+v.stock,0));}for(const v of s.sizes)assert.ok(v.stock>=0);};

export default [
 {id:'080',name:'2B staff broadcast rolls back with its order transition',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture,'COD');
  injected(await c.invoke('staff',{orderId:o.id,status:'PREPARING'},failedBroadcast));
  const s=await c.capture();assert.equal(s.orders[0].status,'PENDING');assert.equal(s.notifications.length,0);
 }},
 {id:'081',name:'2B sufficient balance permits both concurrent redemptions',kind:'CONTROL',seed:{points:40},concurrent:true,async run(c){
  const action={operation:'redeem',args:{userId:c.fixture.a.id}};
  const r=await c.race(action,action,{key:'rewardTier.lock',inside:true,releaseTogether:true});
  assert.equal(r.actors.every(a=>a.ok),true);
  const s=await c.capture();assert.equal(points(s),0);assert.equal(s.promos.length,2);assert.equal(s.redemptions.length,2);assert.equal(s.notifications.length,2);
 }},
 {id:'082',name:'2B late redemption failure rolls back points voucher and redemption',kind:'DEFECT',seed:{points:20},async run(c){
  const r=await c.invoke('redeem',{userId:c.fixture.a.id},{key:'notification.create',inside:true,after:true});
  injected(r);assert.equal(r.trace.filter(t=>t.transaction).length,1);
  const s=await c.capture();assert.equal(points(s),20);assert.equal(s.promos.length,0);assert.equal(s.redemptions.length,0);assert.equal(s.notifications.length,0);
 }},
 {id:'083',name:'2B recognized rollback retries redemption and commits once',kind:'CONTROL',seed:{points:20},async run(c){
  const r=await c.invoke('redeem',{userId:c.fixture.a.id},{key:'notification.create',inside:true,after:true,code:'P2034'});
  assert.equal(r.ok,true);assert.equal(r.trace.filter(t=>t.transaction).length,2);assert.equal(r.trace.filter(t=>t.injectedFault).length,1);
  const s=await c.capture();assert.equal(points(s),0);assert.equal(s.promos.length,1);assert.equal(s.redemptions.length,1);assert.equal(s.notifications.length,1);
 }},
 {id:'084',name:'2B exhausted redemption conflicts stop after three rolled-back attempts',kind:'CONTROL',seed:{points:20},async run(c){
  const r=await invoke(c.runId,c.database,'redeem',{userId:c.fixture.a.id},{key:'notification.create',inside:true,after:true,code:'P2034',times:3});
  c.evidence.expectedRetryExhaustion=r;assert.equal(r.ok,false);assert.equal(r.error.code,'P2034');assert.equal(r.trace.filter(t=>t.transaction).length,3);
  const s=await c.capture();assert.equal(points(s),20);assert.equal(s.promos.length,0);assert.equal(s.redemptions.length,0);assert.equal(s.notifications.length,0);
 }},
 {id:'085',name:'2B ambiguous transaction errors are not retried',kind:'CONTROL',seed:{points:20},async run(c){
  const r=await invoke(c.runId,c.database,'redeem',{userId:c.fixture.a.id},{key:'notification.create',inside:true,after:true,code:'P2028'});
  c.evidence.expectedNonRetryableError=r;assert.equal(r.ok,false);assert.equal(r.error.code,'P2028');assert.equal(r.trace.filter(t=>t.transaction).length,1);
  const s=await c.capture();assert.equal(points(s),20);assert.equal(s.promos.length,0);assert.equal(s.redemptions.length,0);assert.equal(s.notifications.length,0);
 }},
 {id:'086',name:'2B concurrent different-size checkouts preserve the parent total',kind:'DEFECT',seed:{stock:1},concurrent:true,async run(c){
  const large=await c.db.productSize.create({data:{productId:c.fixture.product.id,colorId:c.fixture.product.sizes[0].colorId,size:'L',stock:1}});
  await c.db.product.update({where:{id:c.fixture.product.id},data:{stock:2}});
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.b.id}});
  await c.db.cartItem.updateMany({where:{cartId:cart.id},data:{productSizeId:large.id,size:'L'}});
  const r=await c.race({operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload()}},
   {operation:'create',args:{userId:c.fixture.b.id,payload:orderPayload()}},{key:'productSize.findFirst',inside:true});
  assert.equal(r.actors.every(a=>a.ok),true);const s=await c.capture();stockConsistent(s);assert.equal(s.products[0].stock,0);assert.equal(s.orders.length,2);
 }},
 {id:'087',name:'2B COD checkout and VNPay settlement compete safely for the last unit',kind:'DEFECT',seed:{stock:1},concurrent:true,async run(c){
  const o=await pendingOrder(c.db,{...c.fixture,a:c.fixture.b});
  await c.race({operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload()},barrier:{key:'productSize.findFirst',inside:true}},
   {operation:'ipn',args:{query:signedCallback(o.id)},barrier:{key:'order.findUnique',inside:false}},{releaseTogether:true});
  const s=await c.capture();stockConsistent(s);assert.equal(s.products[0].stock,0);assert.equal(s.receipts.length,1);
  const paid=s.orders.filter(o=>o.paymentMethod==='VNPAY'&&o.paymentStatus==='PAID').length;
  assert.equal(s.orders.filter(o=>o.paymentMethod==='COD').length+paid,1);
  assert.equal(s.users.reduce((n,u)=>n+u.points,0),paid*2);assert.equal(awardCount(s),paid);
  assert.equal(s.behaviors.filter(b=>b.actionType==='PURCHASE').length,1);
 }},
 {id:'088',name:'2B cancellation restoration cannot overwrite a different-size checkout',kind:'DEFECT',seed:{stock:1},concurrent:true,async run(c){
  const large=await c.db.productSize.create({data:{productId:c.fixture.product.id,colorId:c.fixture.product.sizes[0].colorId,size:'L',stock:1}});
  await c.db.product.update({where:{id:c.fixture.product.id},data:{stock:2}});
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.b.id}});
  await c.db.cartItem.updateMany({where:{cartId:cart.id},data:{productSizeId:large.id,size:'L'}});
  const o=await pendingOrder(c.db,c.fixture,'COD');
  const r=await c.race({operation:'create',args:{userId:c.fixture.b.id,payload:orderPayload()}},
   {operation:'cancel',args:{orderId:o.id,userId:c.fixture.a.id},barrier:{key:'order.updateMany',inside:true}},
   {key:'productSize.findFirst',inside:true});
  assert.equal(r.actors.every(a=>a.ok),true);const s=await c.capture();stockConsistent(s);
  assert.equal(s.products[0].stock,2);assert.equal(s.sizes.find(v=>v.size==='M').stock,2);assert.equal(s.sizes.find(v=>v.size==='L').stock,0);
 }},
 {id:'089',name:'2B second-item contention rolls back the first acquisition and promotion',kind:'DEFECT',seed:{stock:1,secondProduct:true,promo:true},concurrent:true,async run(c){
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.a.id}});
  await c.db.cartItem.create({data:{cartId:cart.id,productId:c.fixture.productB.id,productSizeId:c.fixture.productB.sizes[0].id,size:'M',quantity:1}});
  const r=await c.race({operation:'create',args:{userId:c.fixture.b.id,payload:orderPayload()},barrier:{key:'productSize.findFirst',inside:true}},
   {operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')},barrier:{key:'productSize.findFirst',inside:true,occurrence:2}},{});
  assert.equal(r.actors[0].ok,true);assert.equal(r.actors[1].ok,false);assert.equal(r.actors[1].error.message,'INSUFFICIENT_STOCK');
  assert.deepEqual(r.actors[1].trace.filter(t=>t.conditionalWrite?.key==='productSize.updateMany').map(t=>t.conditionalWrite.count),[1,0]);
  const s=await c.capture();stockConsistent(s);assert.equal(s.products[0].stock,1);assert.equal(s.products[1].stock,0);
  assert.equal(s.orders.length,1);assert.equal(s.promos[0].usageCount,0);assert.equal(s.cartItems.filter(i=>i.cartId===cart.id).length,2);
  assert.equal(s.notifications.length,2);assert.equal(s.behaviors.length,1);
 }},
 {id:'090',name:'2B insufficient parent stock fails closed and rolls back the size write',kind:'CONTROL',seed:{stock:1},async run(c){
  await c.db.product.update({where:{id:c.fixture.product.id},data:{stock:0}});
  const r=await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload()});
  assert.equal(r.ok,false);assert.equal(r.error.message,'INSUFFICIENT_STOCK');
  const s=await c.capture();assert.equal(s.sizes[0].stock,1);assert.equal(s.products[0].stock,0);assert.equal(s.orders.length,0);assert.equal(s.notifications.length,0);
 }},
 {id:'091',name:'2B two promotion slots permit two concurrent valid orders',kind:'CONTROL',seed:{promo:true,secondProduct:true},concurrent:true,async run(c){
  await c.db.promoCode.update({where:{id:c.fixture.promotion.id},data:{usageLimit:2}});
  const r=await c.race({operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')}},
   {operation:'create',args:{userId:c.fixture.b.id,payload:orderPayload('COD','ONCE')}},{key:'promoCode.findUnique',inside:true,releaseTogether:true});
  assert.equal(r.actors.every(a=>a.ok),true);
  const s=await c.capture();assert.equal(s.orders.length,2);assert.equal(s.promos[0].usageCount,2);stockConsistent(s);
  for(const o of s.orders)assert.equal(o.totalAmount,'240000');
 }},
 ...[null,0].map((limit,index)=>({id:String(92+index).padStart(3,'0'),name:'2B unlimited promotion preserves '+String(limit)+' limit behavior',kind:'CONTROL',seed:{promo:true},async run(c){
  await c.db.promoCode.update({where:{id:c.fixture.promotion.id},data:{usageLimit:limit}});
  for(let i=0;i<2;i++){
   // Each successful checkout now transfers its cart into the immutable order.
   if(i)await c.success('cartAdd',{userId:c.fixture.a.id,productId:c.fixture.product.id,size:'M',quantity:1});
   await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY','ONCE')});
  }
  const s=await c.capture();assert.equal(s.orders.length,2);assert.equal(s.promos[0].usageCount,2);
  for(const o of s.orders){assert.equal(o.discountAmount,'10000');assert.equal(o.totalAmount,'240000');}
 }})),
 {id:'094',name:'2B failed checkout releases its promotion and all other writes by rollback',kind:'DEFECT',seed:{promo:true},async run(c){
  injected(await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')},failedBroadcast));
  const s=await c.capture();assert.equal(s.promos[0].usageCount,0);assert.equal(s.orders.length,0);assert.equal(s.notifications.length,0);
  assert.equal(s.behaviors.length,0);assert.equal(s.cartItems.length,2);stockConsistent(s);assert.equal(s.products[0].stock,5);
 }},
 {id:'095',name:'2B retried checkout commits inventory promotion purchases and notices once',kind:'CONTROL',seed:{promo:true},async run(c){
  const r=await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')},{...failedBroadcast,code:'P2034'});
  assert.equal(r.ok,true);assert.equal(r.trace.filter(t=>t.transaction).length,2);
  const s=await c.capture();assert.equal(s.promos[0].usageCount,1);assert.equal(s.orders.length,1);assert.equal(s.notifications.length,2);
  assert.equal(s.behaviors.length,1);assert.equal(s.cartItems.length,1);stockConsistent(s);assert.equal(s.products[0].stock,4);
 }},
 {id:'096',name:'2B expired promotion retains its existing rejection without consuming capacity',kind:'CONTROL',seed:{promo:true},async run(c){
  await c.db.promoCode.update({where:{id:c.fixture.promotion.id},data:{endDate:new Date(Date.now()-60000)}});
  const r=await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')});
  assert.equal(r.ok,false);assert.equal(r.error.message,'PROMO_EXPIRED');
  const s=await c.capture();assert.equal(s.promos[0].usageCount,0);assert.equal(s.orders.length,0);assert.equal(s.notifications.length,0);
 }},
 {id:'100',name:'2B simultaneous COD completions claim rewards and notices once',kind:'DEFECT',seed:{stock:4},concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture,'COD','SHIPPED');
  const action={operation:'staff',args:{orderId:o.id,status:'COMPLETED',codPaymentReceived:true}};
  const r=await c.race(action,action,{key:'order.findUnique',inside:true,releaseTogether:true});
  assert.equal(r.actors.filter(a=>a.ok).length,1);assert.equal(r.actors.find(a=>!a.ok).error.message,'INVALID_STATUS_TRANSITION');
  const s=await c.capture();assert.equal(s.orders[0].status,'COMPLETED');assert.equal(s.orders[0].paymentStatus,'PAID');
  assert.equal(points(s),2);assert.equal(awardCount(s),1);assert.equal(s.notifications.filter(n=>n.type==='ORDER_STATUS_UPDATED').length,2);
  stockConsistent(s);assert.equal(s.products[0].stock,4);
 }},
 {id:'101',name:'2B completion versus cancellation has one winning transition',kind:'DEFECT',seed:{stock:4},concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture,'COD','SHIPPED');
  const r=await c.race({operation:'staff',args:{orderId:o.id,status:'COMPLETED',codPaymentReceived:true}},
   {operation:'staff',args:{orderId:o.id,status:'CANCELLED'}},{key:'order.findUnique',inside:true,releaseTogether:true});
  assert.equal(r.actors.filter(a=>a.ok).length,1);assert.equal(r.actors.find(a=>!a.ok).error.message,'INVALID_STATUS_TRANSITION');
  const s=await c.capture(),completed=s.orders[0].status==='COMPLETED';
  assert.ok(['COMPLETED','CANCELLED'].includes(s.orders[0].status));assert.equal(s.orders[0].paymentStatus,completed?'PAID':'PENDING');
  assert.equal(points(s),completed?2:0);assert.equal(awardCount(s),completed?1:0);
  assert.equal(s.notifications.filter(n=>n.type==='ORDER_STATUS_UPDATED').length,2);
  stockConsistent(s);assert.equal(s.products[0].stock,4);
 }},
 {id:'102',name:'2B customer cancellation versus staff preparation cannot both commit',kind:'DEFECT',seed:{stock:4},concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture,'COD');
  const r=await c.race({operation:'cancel',args:{orderId:o.id,userId:c.fixture.a.id},barrier:{key:'order.findFirst',inside:true}},
   {operation:'staff',args:{orderId:o.id,status:'PREPARING'},barrier:{key:'order.findUnique',inside:true}},{releaseTogether:true});
  assert.equal(r.actors.filter(a=>a.ok).length,1);
  const s=await c.capture();assert.ok(['PREPARING','CANCELLED'].includes(s.orders[0].status));
  stockConsistent(s);assert.equal(s.products[0].stock,s.orders[0].status==='CANCELLED'?5:4);
  assert.equal(points(s),0);assert.equal(s.notifications.length,2);
 }},
 {id:'103',name:'2B unpaid and failed VNPay fulfillment is rejected through the staff controller',kind:'DEFECT',async run(c){
  const pairs=[['PENDING','PREPARING'],['PREPARING','SHIPPED'],['SHIPPED','COMPLETED']];
  const expected=[];
  for(const payment of ['PENDING','FAILED'])for(const [from,to] of pairs){
   const o=await pendingOrder(c.db,c.fixture,'VNPAY',from);
   if(payment==='FAILED')await c.db.order.update({where:{id:o.id},data:{paymentStatus:payment}});
   expected.push({id:o.id,status:from,paymentStatus:payment});
   const r=await c.success('staffHttp',{orderId:o.id,status:to});
   assert.equal(r.statusCode,400);assert.equal(r.body.success,false);assert.equal(r.body.message,'Invalid status transition');
  }
  const s=await c.capture();assert.deepEqual(s.orders.map(({id,status,paymentStatus})=>({id,status,paymentStatus})),expected);
  assert.equal(points(s),0);assert.equal(s.notifications.length,0);stockConsistent(s);assert.equal(s.products[0].stock,5);
 }},
 {id:'104',name:'2B paid VNPay completes its staff workflow without a second reward award',kind:'CONTROL',async run(c){
  const o=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY')});
  assert.equal((await c.success('ipn',{query:signedCallback(o.id)})).RspCode,'00');
  for(const status of ['SHIPPED','COMPLETED'])await c.success('staff',{orderId:o.id,status});
  const s=await c.capture();assert.equal(s.orders[0].status,'COMPLETED');assert.equal(s.orders[0].paymentStatus,'PAID');
  assert.equal(s.receipts.length,1);assert.equal(points(s),2);assert.equal(awardCount(s),1);stockConsistent(s);assert.equal(s.products[0].stock,4);
  assert.equal(s.notifications.filter(n=>n.type==='ORDER_PAID').length,2);assert.equal(s.notifications.filter(n=>n.type==='ORDER_STATUS_UPDATED').length,4);
 }},
 {id:'105',name:'2B an unsettled provider receipt does not authorize staff fulfillment',kind:'DEFECT',seed:{stock:0},async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  assert.equal((await c.success('ipn',{query:signedCallback(o.id)})).RspCode,'99');
  const r=await c.success('staffHttp',{orderId:o.id,status:'PREPARING'});assert.equal(r.statusCode,400);
  const s=await c.capture();assert.equal(s.receipts.length,1);assert.equal(s.orders[0].status,'PENDING');assert.equal(s.orders[0].paymentStatus,'PENDING');
  assert.equal(points(s),0);assert.equal(s.notifications.length,0);stockConsistent(s);assert.equal(s.products[0].stock,0);
 }},
 {id:'106',name:'2B COD completion rollback and conflict retry preserve once-only rewards',kind:'DEFECT',seed:{stock:4},async run(c){
  const o=await pendingOrder(c.db,c.fixture,'COD','SHIPPED');
  injected(await c.invoke('staff',{orderId:o.id,status:'COMPLETED',codPaymentReceived:true},failedBroadcast));
  let s=await c.capture();c.evidence.rolledBackCompletion=s;
  assert.equal(s.orders[0].status,'SHIPPED');assert.equal(s.orders[0].paymentStatus,'PENDING');assert.equal(points(s),0);assert.equal(s.notifications.length,0);
  const r=await c.invoke('staff',{orderId:o.id,status:'COMPLETED',codPaymentReceived:true},{...failedBroadcast,code:'P2034'});
  assert.equal(r.ok,true);assert.equal(r.trace.filter(t=>t.transaction).length,2);
  s=await c.capture();assert.equal(s.orders[0].status,'COMPLETED');assert.equal(s.orders[0].paymentStatus,'PAID');assert.equal(points(s),2);
  assert.equal(awardCount(s),1);assert.equal(s.notifications.length,3);stockConsistent(s);assert.equal(s.products[0].stock,4);
 }},
 {id:'107',name:'2B terminal orders cannot be reopened by staff',kind:'CONTROL',async run(c){
  for(const status of ['CANCELLED','COMPLETED']){
   const o=await pendingOrder(c.db,c.fixture,'COD',status);
   const r=await c.invoke('staff',{orderId:o.id,status:'PREPARING'});assert.equal(r.ok,false);assert.equal(r.error.message,'INVALID_STATUS_TRANSITION');
  }
  const s=await c.capture();assert.deepEqual(s.orders.map(o=>o.status),['CANCELLED','COMPLETED']);assert.equal(points(s),0);assert.equal(s.notifications.length,0);
 }},
 {id:'108',name:'2B staff cancellation and payment settlement preserve the winning order state',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.race({operation:'staff',args:{orderId:o.id,status:'CANCELLED'},barrier:{key:'order.findUnique',inside:true}},
   {operation:'ipn',args:{query:signedCallback(o.id)},barrier:{key:'order.findUnique',inside:false}},{releaseTogether:true});
  const s=await c.capture(),paid=s.orders[0].paymentStatus==='PAID';
  assert.equal(s.receipts.length,1);assert.equal(s.orders[0].status,paid?'PREPARING':'CANCELLED');
  stockConsistent(s);assert.equal(s.products[0].stock,paid?4:5);assert.equal(points(s),paid?2:0);assert.equal(awardCount(s),paid?1:0);
  assert.equal(s.behaviors.length,paid?1:0);assert.equal(s.notifications.filter(n=>n.type==='ORDER_PAID').length,paid?2:0);
  assert.equal(s.notifications.filter(n=>n.type==='ORDER_STATUS_UPDATED').length,paid?0:2);
 }},
];
