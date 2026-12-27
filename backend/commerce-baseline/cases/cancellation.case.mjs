import assert from 'node:assert/strict';
import { orderPayload } from '../support/fixtures.mjs';
export default [
 {id:'010',name:'F1 VNPay cancellation conserves stock',kind:'DEFECT',async run(c){
  const order=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY')});
  await c.success('cancel',{orderId:order.id,userId:c.fixture.a.id});
  const s=await c.capture();
  assert.deepEqual({size:s.sizes[0].stock,product:s.products[0].stock,status:s.orders[0].status},{size:5,product:5,status:'CANCELLED'});
 }},
 {id:'011',name:'F1 staff COD cancellation restores allocation',kind:'DEFECT',async run(c){
  const order=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload()});
  await c.success('staff',{orderId:order.id,status:'CANCELLED'});
  const s=await c.capture();assert.deepEqual([s.sizes[0].stock,s.products[0].stock],[5,5]);
 }},
 {id:'012',name:'Control repeated customer COD cancellation restores once',kind:'CONTROL',async run(c){
  const order=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload()});
  await c.success('cancel',{orderId:order.id,userId:c.fixture.a.id});
  const duplicate=await c.invoke('cancel',{orderId:order.id,userId:c.fixture.a.id});
  assert.equal(duplicate.ok,false);assert.equal(duplicate.error.message,'ORDER_NOT_CANCELLABLE');
  const s=await c.capture();assert.deepEqual([s.sizes[0].stock,s.products[0].stock],[5,5]);
  assert.equal(s.notifications.filter(n=>n.type==='ORDER_CANCELLED').length,2);
 }},
 {id:'013',name:'F1 unused promotion slot released on cancellation',kind:'POLICY_GAP',seed:{promo:true},async run(c){
  const order=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')});
  await c.success('cancel',{orderId:order.id,userId:c.fixture.a.id});
  const s=await c.capture();assert.equal(s.promos[0].usageCount,0);
 }},
 {id:'014',name:'Control shipped cancellation does not immediately restock',kind:'CONTROL',async run(c){
  const order=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload()});
  for(const status of ['PREPARING','SHIPPED','CANCELLED'])await c.success('staff',{orderId:order.id,status});
  const s=await c.capture();assert.equal(s.orders[0].status,'CANCELLED');assert.equal(s.sizes[0].stock,4);
 }}
];
