import assert from 'node:assert/strict';
import { orderPayload,pendingOrder } from '../support/fixtures.mjs';
export default [
 {id:'050',name:'F9 unpaid VNPay cannot enter fulfillment',kind:'DEFECT',async run(c){
  const o=await pendingOrder(c.db,c.fixture);
  for(const status of ['PREPARING','SHIPPED','COMPLETED'])await c.invoke('staff',{orderId:o.id,status});
  const s=await c.capture();assert.deepEqual({status:s.orders[0].status,payment:s.orders[0].paymentStatus},{status:'PENDING',payment:'PENDING'});
 }},
 {id:'051',name:'Control normal COD lifecycle awards once',kind:'CONTROL',async run(c){
  const o=await c.success('create',{userId:c.fixture.a.id,payload:orderPayload()});
  for(const status of ['PREPARING','SHIPPED'])await c.success('staff',{orderId:o.id,status});
  for(const codPaymentReceived of [undefined,false,"true"]){
   const rejected=await c.success('staffHttp',{orderId:o.id,status:'COMPLETED',codPaymentReceived});
   assert.equal(rejected.statusCode,400);
   assert.equal(rejected.body.message,'Confirm receipt of COD payment before completing the order.');
  }
  const unpaid=await c.capture();
  assert.equal(unpaid.orders[0].status,'SHIPPED');
  assert.equal(unpaid.orders[0].paymentStatus,'PENDING');
  assert.equal(unpaid.users[0].points,0);
  const confirmed=await c.success('staffHttp',{orderId:o.id,status:'COMPLETED',codPaymentReceived:true});
  assert.equal(confirmed.statusCode,200);
  const s=await c.capture();assert.deepEqual({stock:s.sizes[0].stock,points:s.users[0].points,status:s.orders[0].status,payment:s.orders[0].paymentStatus},
   {stock:4,points:2,status:'COMPLETED',payment:'PAID'});
 }},
 {id:'052',name:'F9 concurrent COD completion awards once',kind:'DEFECT',seed:{stock:4},concurrent:true,async run(c){
  const o=await pendingOrder(c.db,c.fixture,'COD','SHIPPED');
  const action={operation:'staff',args:{orderId:o.id,status:'COMPLETED',codPaymentReceived:true}};
  await c.race(action,action,{key:'order.findUnique',inside:true});
  const s=await c.capture();assert.deepEqual({points:s.users[0].points,awards:s.notifications.filter(n=>n.title==='Reward Points Earned').length},
   {points:2,awards:1});
 }},
 {id:'054',name:'COD and pending VNPay alert only eligible operators once per checkout',kind:'CONTROL',async run(c){
  const add = (name,role,isActive=true) => c.db.user.create({ data:{name,email:name+'@example.test',role,isActive} });
  const admin = await add('operator','ADMIN');
  await add('disabled','ADMIN',false);
  await add('unassigned','STAFF');
  for (const [customer,method] of [[c.fixture.a,'COD'],[c.fixture.b,'VNPAY']]) {
   const order = await c.success('create',{userId:customer.id,payload:orderPayload(method)});
   const alerts = await c.db.notification.findMany({where:{entityId:order.id,type:'ORDER_CREATED'},orderBy:{userId:'asc'}});
   assert.deepEqual(alerts.map(row=>row.userId),[c.fixture.staff.id,admin.id]);
   for(const alert of alerts){
    assert.equal(alert.actionUrl,'/staff/orders?search='+order.id);
    assert.ok(alert.message.includes('#'+order.id));
    assert.match(alert.message,method==='COD'?/COD/:/awaiting VNPay payment/);
   }
   assert.equal(await c.db.notification.count({where:{userId:customer.id}}),1);
  }
 }},
 {id:'053',name:'Related staff notification rolls back with failed COD order',kind:'DEFECT',async run(c){
  const r=await c.invoke('create',{userId:c.fixture.a.id,payload:orderPayload()},{key:'notification.create',inside:true});
  assert.equal(r.ok,false);assert.equal(r.error.message,'INJECTED_TEST_FAILURE');
  const s=await c.capture();assert.deepEqual({orders:s.orders.length,stock:s.sizes[0].stock,notifications:s.notifications.length},
   {orders:0,stock:5,notifications:0});
 }}
];
