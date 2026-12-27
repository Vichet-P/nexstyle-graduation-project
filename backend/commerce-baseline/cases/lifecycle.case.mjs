import assert from 'node:assert/strict';
import { orderPayload, pendingOrder } from '../support/fixtures.mjs';
import { signedCallback } from '../support/vnpay.mjs';
const table=String.fromCharCode(96)+'Order'+String.fromCharCode(96);
const create=(c,method='VNPAY',promo)=>c.success('create',{userId:c.fixture.a.id,payload:orderPayload(method,promo)});
const ipn=id=>({operation:'ipn',args:{query:signedCallback(id)}});
const expiry=id=>({operation:'expire',args:{orderId:id}});
const locked={key:'lifecycle.lock',inside:true};
const stocks=s=>s.products.forEach(p=>{assert.ok(p.stock>=0);assert.equal(p.stock,s.sizes.filter(v=>v.productId===p.id).reduce((n,v)=>n+v.stock,0));});
const past=(c,id)=>c.db.$executeRawUnsafe("UPDATE "+table+" SET createdAt=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 16 MINUTE),reservationExpiresAt=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 MINUTE) WHERE id=?",id);
const once=s=>{assert.equal(s.receipts.length,1);assert.equal(s.users.find(u=>u.role==='CUSTOMER').points,2);assert.equal(s.behaviors.length,1);assert.equal(s.notifications.filter(n=>n.type==='ORDER_PAID').length,2);};
export default [
 ...[['150','current'],['151','historical']].map(([id,mode])=>({id,name:'2D additive migration over '+mode+' schema preserves legacy data and monetary definitions',kind:'CONTROL',migrationMode:mode,async run(c){
   const o=await c.db.order.findUnique({where:{id:9001}});
   assert.equal(o.inventoryAllocationState,'LEGACY_UNKNOWN');assert.equal(o.promotionAllocationState,'LEGACY_UNKNOWN');assert.equal(o.cartConsumptionState,'LEGACY_UNKNOWN');
   assert.equal(o.reservationExpiresAt,null);assert.equal(o.totalAmount.toString(),'250000');assert.equal((await c.db.paymentTransaction.findMany({where:{orderId:9001}})).length,1);
 }})),
 {id:'152',name:'2D expiry releases inventory and promotion once, never restores cart',kind:'CONTROL',seed:{promo:true},async run(c){
  const o=await create(c,'VNPAY','ONCE');let s=await c.capture();assert.equal(s.products[0].stock,4);assert.equal(s.orders[0].cartConsumptionState,'CONSUMED');
  assert.equal(s.orders[0].inventoryAllocationState,'RESERVED');assert.equal(s.promos[0].usageCount,1);
  assert.equal(new Date(s.orders[0].reservationExpiresAt)-new Date(s.orders[0].createdAt),900000);
  await past(c,o.id);assert.equal(await c.success('expire',{orderId:o.id}),true);assert.equal(await c.success('expire',{orderId:o.id}),false);
  s=await c.capture();stocks(s);assert.equal(s.products[0].stock,5);assert.equal(s.promos[0].usageCount,0);assert.equal(s.orders[0].cancellationReason,'RESERVATION_EXPIRED');
  assert.equal(s.cartItems.filter(i=>i.cartId===1).length,0);assert.equal(s.lifecycleEvents.filter(e=>e.kind==='EXPIRED').length,1);
 }},
 {id:'153',name:'2D simultaneous startup expiry scans recover persisted reservations once',kind:'CONTROL',seed:{promo:true},concurrent:true,async run(c){
  const o=await create(c,'VNPAY','ONCE');await past(c,o.id);await c.race({operation:'expiryStartup',args:{}},{operation:'expiryStartup',args:{}},{...locked,releaseTogether:true});
  const s=await c.capture();stocks(s);assert.equal(s.products[0].stock,5);assert.equal(s.promos[0].usageCount,0);assert.equal(s.lifecycleEvents.filter(e=>e.kind==='EXPIRED').length,1);
 }},
 {id:'154',name:'2D expiration wins against late callback without resurrection',kind:'CONTROL',seed:{promo:true},concurrent:true,async run(c){
  const o=await create(c,'VNPAY','ONCE');await past(c,o.id);
  await c.race(expiry(o.id),{...ipn(o.id),args:{query:signedCallback(o.id,{amount:240000})}},locked);
  const s=await c.capture();assert.equal(s.orders[0].status,'CANCELLED');assert.equal(s.receipts.length,1);assert.equal(s.products[0].stock,5);assert.equal(s.promos[0].usageCount,0);
  assert.equal(s.orders[0].promotionAllocationState,'RELEASED');assert.equal(s.behaviors.length,0);assert.equal(s.users[0].points,0);
 }},
 {id:'155',name:'2D on-time durable receipt protects reservation during concurrent expiry and retry',kind:'CONTROL',concurrent:true,async run(c){
  const o=await create(c);await past(c,o.id);
  await c.db.$executeRawUnsafe("INSERT INTO PaymentTransaction(orderId,transactionNo,amount,responseCode,paymentMethod,createdAt) VALUES (?,?,250000,'00','VNPAY',DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 2 MINUTE))",o.id,signedCallback(o.id).vnp_TransactionNo);
  await c.race(expiry(o.id),ipn(o.id),{...locked,releaseTogether:true});
  const s=await c.capture();stocks(s);once(s);assert.equal(s.products[0].stock,4);assert.equal(s.orders[0].inventoryAllocationState,'COMMITTED');assert.equal(s.orders[0].status,'PREPARING');
 }},
 {id:'156',name:'2D late receipt before cleanup remains durable without automatic fulfillment',kind:'CONTROL',seed:{promo:true,adminActor:true},concurrent:true,async run(c){
  const o=await create(c,'VNPAY','ONCE');await past(c,o.id);
  await c.race({...ipn(o.id),args:{query:signedCallback(o.id,{amount:240000})}},expiry(o.id),locked);
  const s=await c.capture();assert.equal(s.orders[0].status,'PENDING');assert.equal(s.orders[0].inventoryAllocationState,'RESERVED');
  assert.equal(s.receipts.length,1);assert.equal(s.products[0].stock,4);assert.equal(s.promos[0].usageCount,1);assert.equal(s.orders[0].promotionAllocationState,'CONSUMED');
  assert.equal(s.users[0].points,0);assert.equal((await c.invoke('retryReceipt',{orderId:o.id,actorId:c.fixture.admin.id})).error.message,'LATE_PAYMENT_REQUIRES_RECONCILIATION');
 }},
 {id:'157',name:'2D failed settlement receipt protects restart expiry scan',kind:'CONTROL',seed:{adminActor:true},async run(c){
  const o=await create(c);const failed=await c.invoke('ipn',{query:signedCallback(o.id)},{key:'notification.createMany',inside:true,after:true});
  assert.equal(failed.ok,false);let s=await c.capture();assert.equal(s.receipts.length,1);assert.equal(s.products[0].stock,4);assert.equal(s.orders[0].paymentStatus,'PENDING');
  await c.db.$executeRawUnsafe("UPDATE "+table+" o JOIN PaymentTransaction p ON p.orderId=o.id SET o.reservationExpiresAt=DATE_ADD(p.createdAt,INTERVAL 1000 MICROSECOND) WHERE o.id=?",o.id);
  assert.equal((await c.success('expireBatch',{})).expired,0);await c.success('retryReceipt',{orderId:o.id,actorId:c.fixture.admin.id});
  s=await c.capture();once(s);assert.equal(s.products[0].stock,4);
 }},
 {id:'158',name:'2D authorized concurrent whole return confirmations restore once',kind:'CONTROL',concurrent:true,async run(c){
  const o=await create(c,'COD');for(const status of ['PREPARING','SHIPPED','CANCELLED'])await c.success('staff',{orderId:o.id,status,actorId:c.fixture.staff.id});
  assert.equal((await c.capture()).products[0].stock,4);
  const args={orderId:o.id,actorId:c.fixture.staff.id,note:'Warehouse verified every ordered unit as resellable.'};
  assert.equal((await c.invoke('confirmReturn',{...args,actorId:c.fixture.a.id})).error.message,'FORBIDDEN');
  const action={operation:'confirmReturn',args};await c.race(action,action,{...locked,releaseTogether:true});
  const s=await c.capture();stocks(s);assert.equal(s.products[0].stock,5);assert.equal(s.orders[0].status,'CANCELLED');assert.equal(s.lifecycleEvents.filter(e=>e.kind==='RETURN_CONFIRMED').length,1);
 }},
 {id:'159',name:'2D customer and staff cancellation release inventory and promotion once',kind:'CONTROL',seed:{promo:true},concurrent:true,async run(c){
  const o=await create(c,'COD','ONCE');
  await c.race({operation:'cancel',args:{orderId:o.id,userId:c.fixture.a.id}},{operation:'staff',args:{orderId:o.id,status:'CANCELLED',actorId:c.fixture.staff.id}},{...locked,releaseTogether:true});
  const s=await c.capture();assert.equal(s.products[0].stock,5);assert.equal(s.promos[0].usageCount,0);assert.equal(s.lifecycleEvents.filter(e=>e.kind==='CANCELLED').length,1);
 }},
 {id:'160',name:'2D missing second variant rolls back all restoration and promotion release',kind:'CONTROL',seed:{secondProduct:true,promo:true},async run(c){
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.a.id}});
  await c.db.cartItem.create({data:{cartId:cart.id,productId:c.fixture.productB.id,productSizeId:c.fixture.productB.sizes[0].id,size:'M',quantity:1}});
  const o=await create(c,'COD','ONCE');await c.db.productSize.update({where:{id:c.fixture.productB.sizes[0].id},data:{size:'L'}});
  const r=await c.invoke('cancel',{orderId:o.id,userId:c.fixture.a.id});assert.equal(r.error.message,'SIZE_NOT_FOUND');
  const s=await c.capture();assert.equal(s.orders[0].status,'PENDING');assert.deepEqual(s.products.map(p=>p.stock),[4,4]);assert.equal(s.promos[0].usageCount,1);assert.equal(s.lifecycleEvents.filter(e=>e.kind==='CANCELLED').length,0);
 }},
 {id:'161',name:'2D unknown legacy allocations remain untouched until authenticated evidence-backed classification',kind:'CONTROL',seed:{adminActor:true},async run(c){
  const o=await c.db.order.create({data:{userId:c.fixture.a.id,paymentMethod:'VNPAY',totalAmount:250000,orderItems:{create:{productId:c.fixture.product.id,size:'M',quantity:1,price:250000}}}});
  const before=await c.capture();await c.success('ipn',{query:signedCallback(o.id)});
  let s=await c.capture();assert.equal(s.products[0].stock,5);assert.equal(s.receipts.length,1);assert.deepEqual(s.cartItems,before.cartItems);
  assert.equal((await c.invoke('cancel',{orderId:o.id,userId:c.fixture.a.id})).error.message,'LEGACY_ALLOCATION_REVIEW_REQUIRED');
  const input={inventoryAllocationState:'NONE',promotionAllocationState:'NONE',note:'Synthetic evidence confirms this order never acquired stock or promotion.'};
  assert.equal((await c.invoke('classify',{orderId:o.id,actorId:c.fixture.a.id,input})).error.message,'FORBIDDEN');
  await c.success('classify',{orderId:o.id,actorId:c.fixture.admin.id,input});s=await c.capture();assert.equal(s.products[0].stock,5);assert.deepEqual(s.cartItems,before.cartItems);
  await c.success('retryReceipt',{orderId:o.id,actorId:c.fixture.admin.id});s=await c.capture();once(s);assert.equal(s.products[0].stock,4);assert.deepEqual(s.cartItems,before.cartItems);
  assert.equal(s.orders[0].cartConsumptionState,'LEGACY_UNKNOWN');assert.equal(s.lifecycleEvents.filter(e=>e.kind==='LEGACY_CLASSIFIED').length,1);
 }},
 ...[['162',false],['163',true]].map(([id,addFirst])=>({id,name:'2D cart edit and checkout serialize '+(addFirst?'edit first':'checkout first'),kind:'CONTROL',concurrent:true,async run(c){
  const checkout={operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload('VNPAY')}},add={operation:'cartAdd',args:{userId:c.fixture.a.id,productId:c.fixture.product.id,size:'M',quantity:2}};
  await c.race(addFirst?add:checkout,addFirst?checkout:add,{key:'cart.lock',inside:true});
  const s=await c.capture(),items=await c.db.orderItem.findMany();stocks(s);
  assert.equal(items[0].quantity,addFirst?3:1);assert.equal(s.products[0].stock,addFirst?2:4);assert.equal(s.cartItems.filter(i=>i.cartId===1).reduce((n,i)=>n+i.quantity,0),addFirst?0:2);
 }})),
 {id:'164',name:'2D simultaneous checkout of one cart creates one order',kind:'CONTROL',concurrent:true,async run(c){
  const a={operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload('VNPAY')}};
  const r=await c.race(a,a,{key:'cart.lock',inside:true,releaseTogether:true});assert.equal(r.actors.filter(x=>x.ok).length,1);assert.equal(r.actors.find(x=>!x.ok).error.message,'CART_EMPTY');
  const s=await c.capture();assert.equal(s.orders.length,1);assert.equal(s.products[0].stock,4);
 }},
 {id:'165',name:'2D payment retry never extends deadline and unsupported methods are rejected',kind:'CONTROL',async run(c){
  for(const method of ['KHQR','VISA'])assert.equal((await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload(method)})).error.message,'UNSUPPORTED_PAYMENT_METHOD');
  const o=await create(c),before=await c.db.order.findUnique({where:{id:o.id}});
  const a=await c.success('paymentLink',{orderId:o.id,userId:c.fixture.a.id}),b=await c.success('paymentLink',{orderId:o.id,userId:c.fixture.a.id});
  assert.equal(new URL(a.paymentUrl).searchParams.get('vnp_ExpireDate'),new URL(b.paymentUrl).searchParams.get('vnp_ExpireDate'));
  assert.deepEqual((await c.db.order.findUnique({where:{id:o.id}})).reservationExpiresAt,before.reservationExpiresAt);
  await past(c,o.id);assert.equal((await c.invoke('paymentLink',{orderId:o.id,userId:c.fixture.a.id})).error.message,'RESERVATION_EXPIRED');
 }},
 {id:'166',name:'2D receipt at exact deadline remains captured but unsettled',kind:'CONTROL',async run(c){
  const o=await create(c);await past(c,o.id);
  await c.db.$executeRawUnsafe("INSERT INTO PaymentTransaction(orderId,transactionNo,amount,responseCode,paymentMethod,createdAt) SELECT id,?,totalAmount,'00','VNPAY',reservationExpiresAt FROM "+table+" WHERE id=?",signedCallback(o.id).vnp_TransactionNo,o.id);
  await c.success('ipn',{query:signedCallback(o.id)});await c.success('expire',{orderId:o.id});
  const s=await c.capture();assert.equal(s.receipts.length,1);assert.equal(s.orders[0].status,'PENDING');assert.equal(s.orders[0].paymentStatus,'PENDING');assert.equal(s.products[0].stock,4);assert.equal(s.users[0].points,0);
 }},
 {id:'167',name:'2D reconciliation visibility and explicit captured cancellation retain receipts and consumed promotion',kind:'CONTROL',seed:{promo:true,adminActor:true},async run(c){
  const o=await create(c,'VNPAY','ONCE');await past(c,o.id);
  await c.success('ipn',{query:signedCallback(o.id,{amount:240000})});
  const review=await c.success('review',{query:{}});
  assert.equal(review.orders.length,1);assert.equal(review.orders[0].transactions.length,1);assert.equal(review.orders[0].reconciliationRequired,true);
  const args={orderId:o.id,actorId:c.fixture.admin.id,note:'Provider capture reviewed; refund will be handled manually.'};
  assert.equal((await c.invoke('cancelCaptured',{...args,actorId:c.fixture.a.id})).error.message,'FORBIDDEN');
  await c.success('cancelCaptured',args);
  const s=await c.capture();assert.equal(s.orders[0].status,'CANCELLED');assert.equal(s.products[0].stock,5);
  assert.equal(s.receipts.length,1);assert.equal(s.promos[0].usageCount,1);assert.equal(s.orders[0].promotionAllocationState,'CONSUMED');
  assert.equal(s.lifecycleEvents.filter(e=>e.kind==='CANCELLED').length,1);assert.equal(s.users[0].points,0);
  assert.equal((await c.invoke('cancelCaptured',args)).error.message,'ORDER_NOT_CANCELLABLE');
 }},

 ...[['168',false],['169',true]].map(([id,editFirst])=>({id,name:'2D absolute cart edit serializes '+(editFirst?'before':'after')+' checkout',kind:'CONTROL',concurrent:true,async run(c){
  const cart=await c.db.cart.findUnique({where:{userId:c.fixture.a.id}}),item=await c.db.cartItem.findFirst({where:{cartId:cart.id}});
  const checkout={operation:'create',args:{userId:c.fixture.a.id,payload:orderPayload('VNPAY')}};
  const edit={operation:'cartUpdate',args:{userId:c.fixture.a.id,itemId:item.id,quantity:2}};
  const r=await c.race(editFirst?edit:checkout,editFirst?checkout:edit,{key:'cart.lock',inside:true});
  if(editFirst)assert.equal(r.actors.every(a=>a.ok),true);
  else assert.equal(r.actors[1].error.message,'ITEM_NOT_FOUND');
  const s=await c.capture(),items=await c.db.orderItem.findMany();stocks(s);
  assert.equal(items[0].quantity,editFirst?2:1);assert.equal(s.products[0].stock,editFirst?3:4);
  assert.equal(s.cartItems.filter(i=>i.cartId===cart.id).length,0);assert.equal(s.orders.length,1);
 }})),

 {id:'170',name:'2D manual receipt retry rejects inconsistent stored amounts without side effects',kind:'CONTROL',seed:{adminActor:true},async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  await c.db.paymentTransaction.create({data:{orderId:o.id,transactionNo:'170001',amount:249999,responseCode:'00',paymentMethod:'VNPAY'}});
  const r=await c.invoke('retryReceipt',{orderId:o.id,actorId:c.fixture.admin.id});
  assert.equal(r.error.message,'PAYMENT_RECEIPT_CONFLICT');
  const s=await c.capture();assert.equal(s.receipts.length,1);assert.equal(s.orders[0].paymentStatus,'PENDING');assert.equal(s.products[0].stock,5);assert.equal(s.users[0].points,0);assert.equal(s.notifications.length,0);
 }},
 {id:'171',name:'2D deleted promotion does not strand a known inventory allocation',kind:'CONTROL',seed:{promo:true},async run(c){
  const o=await create(c,'COD','ONCE');c.evidence.beforeDeletion=await c.capture();
  await c.db.promoCode.delete({where:{id:c.fixture.promotion.id}});
  await c.success('cancel',{orderId:o.id,userId:c.fixture.a.id});
  const s=await c.capture();assert.equal(s.orders[0].status,'CANCELLED');assert.equal(s.products[0].stock,5);
  assert.equal(s.orders[0].promotionAllocationState,'RELEASED');assert.equal(s.promos.length,0);assert.equal(s.orders[0].totalAmount,'240000');assert.equal(s.orders[0].promoCodeSnapshot,'ONCE');
 }},
 {id:'172',name:'2D inconsistent promotion counter fails closed without partial release',kind:'CONTROL',seed:{promo:true},async run(c){
  const o=await create(c,'COD','ONCE');
  await c.db.promoCode.update({where:{id:c.fixture.promotion.id},data:{usageCount:0}});
  const r=await c.invoke('cancel',{orderId:o.id,userId:c.fixture.a.id});assert.equal(r.error.message,'PROMOTION_ALLOCATION_INVALID');
  const s=await c.capture();assert.equal(s.orders[0].status,'PENDING');assert.equal(s.orders[0].promotionAllocationState,'HELD');assert.equal(s.products[0].stock,4);assert.equal(s.promos[0].usageCount,0);
 }},
 {id:'173',name:'2D paid shipped return preserves receipt, consumed promotion and manual reward balance',kind:'CONTROL',seed:{promo:true},async run(c){
  const o=await create(c,'VNPAY','ONCE');await c.success('ipn',{query:signedCallback(o.id,{amount:240000})});
  let s=await c.capture();assert.equal(s.products[0].stock,4);assert.equal(s.users[0].points,2);
  for(const status of ['SHIPPED','CANCELLED'])await c.success('staff',{orderId:o.id,status,actorId:c.fixture.staff.id});
  s=await c.capture();assert.equal(s.products[0].stock,4);assert.equal(s.orders[0].inventoryAllocationState,'RETURN_PENDING');
  await c.success('confirmReturn',{orderId:o.id,actorId:c.fixture.staff.id,note:'All returned units inspected and confirmed physically resellable.'});
  s=await c.capture();stocks(s);assert.equal(s.products[0].stock,5);assert.equal(s.orders[0].inventoryAllocationState,'RELEASED');
  assert.equal(s.orders[0].paymentStatus,'PAID');assert.equal(s.receipts.length,1);assert.equal(s.users[0].points,2);
  assert.equal(s.promos[0].usageCount,1);assert.equal(s.orders[0].promotionAllocationState,'CONSUMED');
  assert.equal(s.lifecycleEvents.filter(e=>e.kind==='RETURN_CONFIRMED').length,1);
 }},
];
