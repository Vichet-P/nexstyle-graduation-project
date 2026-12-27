import assert from 'node:assert/strict';
import { pendingOrder } from '../support/fixtures.mjs';
import { signedCallback } from '../support/vnpay.mjs';
const barrier={key:'order.findUnique',inside:false};
const effects=s=>({size:s.sizes[0].stock,product:s.products[0].stock,points:s.users.find(u=>u.role==='CUSTOMER').points,
 purchases:s.behaviors.filter(b=>b.actionType==='PURCHASE').length,paidNotifications:s.notifications.filter(n=>n.type==='ORDER_PAID').length});
const once={size:4,product:4,points:2,purchases:1,paidNotifications:2};
export default [
 {id:'020',name:'Control successful IPN and sequential replays',kind:'CONTROL',async run(c){
  const o=await pendingOrder(c.db,c.fixture),query=signedCallback(o.id);
  await c.success('ipn',{query});await c.success('ipn',{query});await c.success('return',{query});
  const s=await c.capture();assert.deepEqual(effects(s),once);assert.equal(s.orders[0].paymentStatus,'PAID');
 }},
 {id:'021',name:'F2 simultaneous identical IPNs apply effects once',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture),args={query:signedCallback(o.id)};
  await c.race({operation:'ipn',args},{operation:'ipn',args},barrier);
  assert.deepEqual(effects(await c.capture()),once);
 }},
 {id:'022',name:'F2 stale failure cannot downgrade captured payment',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.race({operation:'ipn',args:{query:signedCallback(o.id)}},
   {operation:'ipn',args:{query:signedCallback(o.id,{success:false})}},barrier);
  const s=await c.capture();assert.equal(s.orders[0].paymentStatus,'PAID');
 }},
 {id:'023',name:'F2 late successful callback preserves cancellation',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.success('cancel',{orderId:o.id,userId:c.fixture.a.id});
  await c.invoke('ipn',{query:signedCallback(o.id)});
  const s=await c.capture();assert.equal(s.orders[0].status,'CANCELLED');assert.equal(s.receipts.length,1);
 }},
 {id:'024',name:'F2 IPN and browser return apply effects once',kind:'DEFECT',concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture),args={query:signedCallback(o.id)};
  await c.race({operation:'ipn',args},{operation:'return',args},barrier);
  assert.deepEqual(effects(await c.capture()),once);
 }},
 {id:'025',name:'Control invalid signature and amount have no effects',kind:'CONTROL',async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  const bad=signedCallback(o.id);bad.vnp_SecureHash='invalid';
  assert.equal((await c.success('ipn',{query:bad})).RspCode,'97');
  assert.equal((await c.success('ipn',{query:signedCallback(o.id,{amount:249999})})).RspCode,'04');
  const s=await c.capture();assert.equal(s.sizes[0].stock,5);assert.equal(s.users[0].points,0);
  assert.equal(s.notifications.length,0);assert.equal(s.orders[0].paymentStatus,'PENDING');
 }}
];
