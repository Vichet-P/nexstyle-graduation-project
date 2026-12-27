import assert from 'node:assert/strict';
import { orderPayload } from '../support/fixtures.mjs';
import { signedCallback } from '../support/vnpay.mjs';

const cartFor = c => c.db.cart.findUnique({where:{userId:c.fixture.a.id}});
const lines = (s,cart) => s.cartItems.filter(i=>i.cartId===cart.id);
const snapshot = async (c,id) => JSON.parse(JSON.stringify(await c.db.order.findUnique({where:{id},select:{totalAmount:true,subtotalAmount:true,discountAmount:true,orderItems:{orderBy:{id:'asc'},select:{id:true,productId:true,size:true,quantity:true,price:true}}}})));
const checkout = c => c.success('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY')});
const pay = async (c,id,amount=250000) => assert.equal((await c.success('ipn',{query:signedCallback(id,{amount})})).RspCode,'00');
const add = (c,productId,quantity=1,size='M') => c.success('cartAdd',{userId:c.fixture.a.id,productId,size,quantity});
const paidOnce = s => {
 assert.equal(s.orders.filter(o=>o.paymentStatus==='PAID').length,1);
 assert.equal(s.receipts.length,1);assert.equal(s.users.find(u=>u.role==='CUSTOMER').points,2);
 assert.equal(s.behaviors.filter(b=>b.actionType==='PURCHASE').length,1);
 assert.equal(s.notifications.filter(n=>n.type==='ORDER_PAID').length,2);
};

export default [
 {id:'120',name:'2C unchanged purchased cart quantity is removed and order snapshot is immutable',kind:'CONTROL',async run(c){
  const cart=await cartFor(c),o=await checkout(c),before=await snapshot(c,o.id);
  assert.equal(lines(await c.capture(),cart).length,0);
  await pay(c,o.id);const s=await c.capture();assert.equal(lines(s,cart).length,0);
  assert.deepEqual(await snapshot(c,o.id),before);paidOnce(s);
 }},
 {id:'121',name:'2C later same-product same-size additions survive settlement',kind:'DEFECT',async run(c){
  const cart=await cartFor(c),o=await checkout(c),before=await snapshot(c,o.id);
  await add(c,c.fixture.product.id,2);assert.equal(lines(await c.capture(),cart)[0].quantity,2);
  await pay(c,o.id);const s=await c.capture();assert.deepEqual(await snapshot(c,o.id),before);paidOnce(s);
  assert.equal(lines(s,cart).reduce((sum,i)=>sum+i.quantity,0),2);
 }},
 {id:'122',name:'2C removing and re-adding the same variant preserves the new cart item',kind:'DEFECT',async run(c){
  const cart=await cartFor(c),original=lines(await c.capture(),cart)[0],o=await checkout(c);
  await add(c,c.fixture.product.id);
  const added=lines(await c.capture(),cart)[0];
  await c.success('cartRemove',{userId:c.fixture.a.id,itemId:added.id});await add(c,c.fixture.product.id);
  const replacement=lines(await c.capture(),cart)[0];assert.notEqual(replacement.id,original.id);
  await pay(c,o.id);const s=await c.capture();paidOnce(s);
  assert.deepEqual(lines(s,cart).map(i=>({id:i.id,quantity:i.quantity})),[{id:replacement.id,quantity:1}]);
 }},
 {id:'123',name:'2C later absolute quantity edits are not overwritten by settlement',kind:'DEFECT',async run(c){
  const cart=await cartFor(c),item=lines(await c.capture(),cart)[0];
  await c.success('cartUpdate',{userId:c.fixture.a.id,itemId:item.id,quantity:2});
  const o=await checkout(c),before=await snapshot(c,o.id);
  await add(c,c.fixture.product.id,2);
  const edited=lines(await c.capture(),cart)[0];
  await c.success('cartUpdate',{userId:c.fixture.a.id,itemId:edited.id,quantity:1});
  await pay(c,o.id,500000);const s=await c.capture();assert.deepEqual(await snapshot(c,o.id),before);
  assert.deepEqual(lines(s,cart).map(i=>({id:i.id,quantity:i.quantity})),[{id:edited.id,quantity:1}]);
 }},
 {id:'124',name:'2C removed cart contents are not resurrected',kind:'CONTROL',async run(c){
  const cart=await cartFor(c),item=lines(await c.capture(),cart)[0],o=await checkout(c);
  await add(c,c.fixture.product.id);
  const added=lines(await c.capture(),cart)[0];
  await c.success('cartRemove',{userId:c.fixture.a.id,itemId:added.id});await pay(c,o.id);
  const s=await c.capture();assert.equal(lines(s,cart).length,0);paidOnce(s);
 }},
 {id:'125',name:'2C payment rollback preserves cart and replay preserves post-payment additions',kind:'CONTROL',seed:{secondProduct:true},async run(c){
  const cart=await cartFor(c),o=await checkout(c),query=signedCallback(o.id);
  await add(c,c.fixture.productB.id);
  const before=lines(await c.capture(),cart);
  const failed=await c.invoke('ipn',{query},{key:'notification.createMany',inside:true,after:true});
  assert.equal(failed.ok,false);assert.equal(failed.error.message,'INJECTED_TEST_FAILURE');
  let s=await c.capture();c.evidence.rolledBack=s;assert.deepEqual(lines(s,cart),before);
  assert.equal(s.orders[0].paymentStatus,'PENDING');assert.equal(s.receipts.length,1);
  await pay(c,o.id);await add(c,c.fixture.product.id,2);await add(c,c.fixture.productB.id,2);
  const after=lines(await c.capture(),cart);
  await c.success('ipn',{query});await c.success('return',{query});
  s=await c.capture();assert.deepEqual(lines(s,cart),after);paidOnce(s);
 }},
 {id:'126',name:'2C concurrent callbacks preserve unrelated cart items and apply effects once',kind:'CONTROL',seed:{secondProduct:true},concurrent:true,async run(c){
  const cart=await cartFor(c),o=await checkout(c);await add(c,c.fixture.productB.id,2);
  const query=signedCallback(o.id),action={operation:'ipn',args:{query}};
  await c.race(action,action,{key:'order.findUnique',inside:false,releaseTogether:true});
  const s=await c.capture();paidOnce(s);
  assert.deepEqual(lines(s,cart).map(i=>({productId:i.productId,quantity:i.quantity})),[{productId:c.fixture.productB.id,quantity:2}]);
 }},
 {id:'127',name:'2C failed and cancelled payments retain existing cart behavior',kind:'CONTROL',async run(c){
  const cart=await cartFor(c),o=await checkout(c),before=lines(await c.capture(),cart);
  await c.success('ipn',{query:signedCallback(o.id,{success:false})});
  assert.deepEqual(lines(await c.capture(),cart),before);
  await c.success('cancel',{userId:c.fixture.a.id,orderId:o.id});await c.success('ipn',{query:signedCallback(o.id)});
  const s=await c.capture();assert.deepEqual(lines(s,cart),before);assert.equal(s.orders[0].status,'CANCELLED');
  assert.equal(s.receipts.length,1);assert.equal(s.notifications.filter(n=>n.type==='ORDER_PAID').length,0);
 }},
 {id:'128',name:'2C failed VNPay order creation leaves cart and promotion untouched',kind:'CONTROL',seed:{promo:true},async run(c){
  const cart=await cartFor(c),before=lines(await c.capture(),cart);
  const r=await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload('VNPAY','ONCE')},{key:'notification.create',inside:true,after:true});
  assert.equal(r.ok,false);assert.equal(r.error.message,'INJECTED_TEST_FAILURE');
  const s=await c.capture();assert.deepEqual(lines(s,cart),before);assert.equal(s.orders.length,0);assert.equal(s.promos[0].usageCount,0);assert.equal(s.notifications.length,0);
 }},
 {id:'131',name:'2C later additions of a different size of the same product survive',kind:'CONTROL',async run(c){
  await c.db.productSize.create({data:{productId:c.fixture.product.id,colorId:c.fixture.product.sizes[0].colorId,size:'L',stock:2}});
  await c.db.product.update({where:{id:c.fixture.product.id},data:{stock:{increment:2}}});
  const cart=await cartFor(c),o=await checkout(c);await add(c,c.fixture.product.id,1,'L');
  await pay(c,o.id);const s=await c.capture();paidOnce(s);
  assert.deepEqual(lines(s,cart).map(i=>({size:i.size,quantity:i.quantity})),[{size:'L',quantity:1}]);
 }},
];
