import test from "node:test";
import assert from "node:assert/strict";
import {getOrderByIdService,cancelOrderService,ORDER_ERRORS} from "../services/order.service.js";
const fixture=({owned=true,claim=true,failStaff=false}={})=>{
 const operations=[],order={id:202,userId:11,status:"PENDING",inventoryAllocationState:"NONE",promotionAllocationState:"NONE",orderItems:[]};
 const tx={
  $queryRawUnsafe:async(sql,id)=>{assert.equal(id,202);if(sql.includes("PaymentTransaction"))return [];assert.match(sql,/FOR UPDATE/);return [order];},
  orderItem:{findMany:async()=>[]},
  order:{
   findFirst:async({where})=>{assert.deepEqual(where,{id:202,userId:11});operations.push("lookup");return owned?order:null;},
   updateMany:async({where,data})=>{assert.equal(where.status,"PENDING");assert.equal(where.inventoryAllocationState,"NONE");assert.equal(data.status,"CANCELLED");operations.push("claim");return {count:claim?1:0};},
   findUnique:async()=>({...order,status:"CANCELLED",updatedAt:new Date()}),
  },
  orderLifecycleEvent:{create:async()=>{operations.push("audit");}},
  notification:{
   create:async({data})=>{assert.equal(data.type,"ORDER_CANCELLED");operations.push("customerNotification");},
   createMany:async()=>{operations.push("staffNotification");if(failStaff)throw Error("STAFF_NOTIFICATION_FAILURE");},
  },
  user:{findMany:async()=>{operations.push("staffLookup");return [{id:77}];}},
 };
 return {db:{$transaction:async cb=>cb(tx)},operations};
};
test("Customer cannot view another customer's order",async()=>{
 let lookups=0;const db={order:{findFirst:async({where})=>{assert.deepEqual(where,{id:202,userId:11});lookups++;return null;}}};
 await assert.rejects(getOrderByIdService(202,11,db),{message:ORDER_ERRORS.ORDER_NOT_FOUND});assert.equal(lookups,1);
});
test("Customer cannot cancel another customer's order",async()=>{
 const {db,operations}=fixture({owned:false});await assert.rejects(cancelOrderService(202,11,db),{message:ORDER_ERRORS.ORDER_NOT_FOUND});assert.deepEqual(operations,["lookup"]);
});
test("Failed cancellation claim does not restore stock",async()=>{
 const {db,operations}=fixture({claim:false});await assert.rejects(cancelOrderService(202,11,db),{message:ORDER_ERRORS.ORDER_NOT_CANCELLABLE});assert.deepEqual(operations,["lookup","claim"]);
});
test("Cancellation writes notifications using the same transaction",async()=>{
 const {db,operations}=fixture();const result=await cancelOrderService(202,11,db);assert.equal(result.status,"CANCELLED");assert.deepEqual(operations,["lookup","claim","audit","customerNotification","staffLookup","staffNotification"]);
});
test("Cancellation fails when staff notification fails",async()=>{
 const {db,operations}=fixture({failStaff:true});await assert.rejects(cancelOrderService(202,11,db),{message:"STAFF_NOTIFICATION_FAILURE"});assert.ok(operations.includes("claim"));assert.ok(operations.includes("staffNotification"));
});
