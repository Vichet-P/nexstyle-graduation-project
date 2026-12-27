import assert from 'node:assert/strict';
import { orderPayload } from '../support/fixtures.mjs';
export default [
 {id:'030',name:'F3 final stock unit accepts one order',kind:'DEFECT',seed:{stock:1},concurrent:true,async run(c){
  const r=await c.race({operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload()}},
   {operation:'create',args:{userId:c.fixture.b.id,payload:orderPayload()}},{key:'productSize.findFirst',inside:true});
  const s=await c.capture();
  assert.deepEqual({accepted:r.actors.filter(a=>a.ok).length,orders:s.orders.length,size:s.sizes[0].stock,product:s.products[0].stock},
   {accepted:1,orders:1,size:0,product:0});
 }},
 {id:'031',name:'F3 final promotion slot cannot be oversubscribed',kind:'DEFECT',seed:{promo:true,secondProduct:true},concurrent:true,async run(c){
  await c.race({operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')}},
   {operation:'create',args:{userId:c.fixture.b.id,payload:orderPayload('COD','ONCE')}},{key:'promoCode.findUnique',inside:true});
  const s=await c.capture();assert.deepEqual({orders:s.orders.length,used:s.promos[0].usageCount},{orders:1,used:1});
 }},
 {id:'032',name:'F3 simultaneous reward redemptions cannot overspend',kind:'DEFECT',seed:{points:20},concurrent:true,async run(c){
  const action={operation:'redeem',args:{userId:c.fixture.a.id}};
  await c.race(action,action,{key:'user.findUnique',inside:false});
  const s=await c.capture();assert.deepEqual({points:s.users[0].points,redemptions:s.redemptions.length,vouchers:s.promos.length},
   {points:0,redemptions:1,vouchers:1});
 }},
 {id:'033',name:'Control rejected multi-item checkout leaves no effects',kind:'CONTROL',seed:{secondProduct:true,promo:true},async run(c){
  await c.db.productSize.update({where:{id:c.fixture.productB.sizes[0].id},data:{stock:0}});
  await c.db.product.update({where:{id:c.fixture.productB.id},data:{stock:0}});
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.a.id}});
  await c.db.cartItem.create({data:{cartId:cart.id,productId:c.fixture.productB.id,productSizeId:c.fixture.productB.sizes[0].id,quantity:1,size:'M'}});
  const r=await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload('COD','ONCE')});
  assert.equal(r.ok,false);assert.equal(r.error.message,'INSUFFICIENT_STOCK');
  const s=await c.capture();assert.deepEqual({orders:s.orders.length,stock:s.sizes[0].stock,used:s.promos[0].usageCount,notifications:s.notifications.length},
   {orders:0,stock:5,used:0,notifications:0});
 }},
 {id:'034',name:'Control valid reward redemption creates one voucher',kind:'CONTROL',seed:{points:20},async run(c){
  await c.success('redeem',{userId:c.fixture.a.id});
  const s=await c.capture();assert.deepEqual({points:s.users[0].points,redemptions:s.redemptions.length,vouchers:s.promos.length},
   {points:0,redemptions:1,vouchers:1});
 }}
];
