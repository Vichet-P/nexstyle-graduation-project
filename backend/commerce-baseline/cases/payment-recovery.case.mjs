import assert from 'node:assert/strict';
import { orderPayload,pendingOrder } from '../support/fixtures.mjs';
import { signedCallback } from '../support/vnpay.mjs';
export default [
 {id:'040',name:'F4 captured payment persists when stock is unavailable',kind:'DEFECT',seed:{stock:1},async run(c){
  // Explicitly classified unallocated legacy fixture: new checkout reserves stock,
  // so only known unallocated history can reach this unavailable-stock path.
  const o=await pendingOrder(c.db,c.fixture);
  await c.success('create',{userId:c.fixture.b.id,payload:orderPayload('COD')});
  await c.invoke('ipn',{query:signedCallback(o.id)});
  const s=await c.capture();assert.equal(s.receipts.filter(r=>r.orderId===o.id).length,1);
  assert.equal(s.orders.find(x=>x.id===o.id).paymentStatus,'PENDING');
  assert.equal(s.products[0].stock,0);assert.equal(s.sizes[0].stock,0);
  assert.equal(s.users.find(x=>x.id===c.fixture.a.id).points,0);
 }},
 {id:'041',name:'F4 successful payment has a durable receipt',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.success('ipn',{query:signedCallback(o.id)});
  const s=await c.capture();assert.equal(s.receipts.filter(r=>r.orderId===o.id).length,1);
 }},
 {id:'042',name:'F4 VNPay checkout reserves inventory',kind:'POLICY_GAP',async run(c){
  await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY')});
  const s=await c.capture();assert.deepEqual([s.sizes[0].stock,s.products[0].stock],[4,4]);
 }},
 {id:'043',name:'F4 payment preserves later cart additions',kind:'DEFECT',seed:{secondProduct:true},async run(c){
  const o=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY')});
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.a.id}});
  await c.db.cartItem.create({data:{cartId:cart.id,productId:c.fixture.productB.id,productSizeId:c.fixture.productB.sizes[0].id,quantity:1,size:'M'}});
  await c.success('ipn',{query:signedCallback(o.id)});
  const s=await c.capture();assert.equal(s.cartItems.filter(i=>i.cartId===cart.id&&i.productId===c.fixture.productB.id).length,1);
 }}
];
