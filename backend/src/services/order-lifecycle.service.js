import prisma from "../config/prisma.js";
import { retryTransaction } from "../utils/transaction-retry.js";
import { lockInventoryProduct } from "../utils/inventory-lock.js";
import { broadcastToStaffService } from "./notification.service.js";

export const databaseNow = async (tx = prisma) => {
  const [row] = await tx.$queryRawUnsafe("SELECT UTC_TIMESTAMP(3) AS now");
  return row.now;
};
export const lockCart = (tx, userId) => tx.$queryRawUnsafe(
  "SELECT id FROM \`Cart\` WHERE userId = ? FOR UPDATE", Number(userId),
);
// Locking reads see current committed state even if an advisory read established
// an older REPEATABLE READ snapshot. Every lifecycle writer locks this row first.
export const lockOrder = async (tx, id) => {
  const [order] = await tx.$queryRawUnsafe("SELECT * FROM \`Order\` WHERE id = ? FOR UPDATE", Number(id));
  if (!order) throw new Error("ORDER_NOT_FOUND");
  order.orderItems = await tx.orderItem.findMany({ where: { orderId: order.id } });
  return order;
};
export const capturedReceipts = (tx, id) => tx.$queryRawUnsafe(
  "SELECT * FROM \`PaymentTransaction\` WHERE orderId = ? AND paymentMethod = 'VNPAY' AND responseCode = '00' ORDER BY id FOR UPDATE", id,
);
export const auditLifecycle = (tx, order, kind, actorId = null, note = null) =>
  tx.orderLifecycleEvent.create({ data: { orderId: order.id, kind, actorId, note } });

export const changeInventory = async (tx, items, acquire) => {
  if (items.some(item => item.productSizeId == null)) throw new Error("LEGACY_ALLOCATION_REVIEW_REQUIRED");
  const sorted = [...items].sort((a,b)=>a.productId-b.productId||a.productSizeId-b.productSizeId);
  const variants = new Map();
  let lockedProduct;
  for (const item of sorted) {
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new Error("INVALID_ORDER_QUANTITY");
    if (item.productId !== lockedProduct) {
      if (!await lockInventoryProduct(tx, item.productId)) throw new Error("SIZE_NOT_FOUND");
      lockedProduct = item.productId;
    }
    // Checkout may already have a REPEATABLE READ snapshot. Use a current
    // locking read so a removed or replaced size cannot be used from that snapshot.
    const [variant] = await tx.$queryRaw`SELECT s.id, s.size, c.name AS colorName FROM ProductSize s
      JOIN ProductColor c ON c.id = s.colorId AND c.productId = s.productId
      WHERE s.productId = ${item.productId} AND s.id = ${item.productSizeId} FOR UPDATE`;
    if (!variant) throw new Error("SIZE_NOT_FOUND");
    variants.set(variant.id, variant);
    const data = { stock: { [acquire ? "decrement" : "increment"]: item.quantity } };
    const sized = await tx.productSize.updateMany({
      where: { id: variant.id, ...(acquire ? {stock:{gte:item.quantity}} : {}) }, data,
    });
    const parent = await tx.product.updateMany({
      where: { id: item.productId, ...(acquire ? { isActive: true, stock: { gte: item.quantity } } : {}) }, data,
    });
    if (sized.count !== 1 || parent.count !== 1) throw new Error(acquire ? "INSUFFICIENT_STOCK" : "INVENTORY_RESTORE_FAILED");
  }
  return variants;
};

export const consumePromotion = async (tx, order, actorId = null) => {
  if (order.promotionAllocationState !== "HELD") return;
  const claimed = await tx.order.updateMany({
    where: { id: order.id, promotionAllocationState: "HELD" },
    data: { promotionAllocationState: "CONSUMED" },
  });
  if (claimed.count === 1) {
    order.promotionAllocationState = "CONSUMED";
    await auditLifecycle(tx, order, "PROMOTION_CONSUMED", actorId);
  }
};

// Caller holds the order lock and has checked ownership/authorization.
export const cancelAllocation = async (tx, order, reason, actorId = null, reviewedCapture = false, reviewNote = null) => {
  if (!["PENDING","SHIPPED"].includes(order.status)) throw new Error("ORDER_NOT_CANCELLABLE");
  if (order.inventoryAllocationState === "LEGACY_UNKNOWN" ||
      order.promotionAllocationState === "LEGACY_UNKNOWN") throw new Error("LEGACY_ALLOCATION_REVIEW_REQUIRED");
  if ((await capturedReceipts(tx, order.id)).length && order.status === "PENDING" && !reviewedCapture)
    throw new Error("PAYMENT_REQUIRES_RECONCILIATION");
  const before = order.inventoryAllocationState;
  if (!["NONE","RESERVED","COMMITTED"].includes(before)) throw new Error("ORDER_NOT_CANCELLABLE");
  if (order.status === "SHIPPED" && before !== "COMMITTED") throw new Error("LEGACY_ALLOCATION_REVIEW_REQUIRED");
  const after = order.status === "SHIPPED" ? "RETURN_PENDING" : before === "NONE" ? "NONE" : "RELEASED";
  const releasePromo = order.promotionAllocationState === "HELD";
  const claim = await tx.order.updateMany({
    where: { id:order.id, status:order.status, inventoryAllocationState:before, promotionAllocationState:order.promotionAllocationState },
    data: {status:"CANCELLED", inventoryAllocationState:after, cancellationReason:reason,
      ...(releasePromo ? {promotionAllocationState:"RELEASED"} : {})},
  });
  if (claim.count !== 1) throw new Error("ORDER_NOT_CANCELLABLE");
  // A deleted promotion has no remaining counter; durable HELD ownership still
  // releases once. Unknown legacy ownership never reaches this branch.
  if (releasePromo && order.promoCodeId) {
    const released = await tx.promoCode.updateMany({
      where:{id:order.promoCodeId,usageCount:{gte:1}},data:{usageCount:{decrement:1}},
    });
    if (released.count !== 1) throw new Error("PROMOTION_ALLOCATION_INVALID");
  }
  if (after === "RELEASED") await changeInventory(tx, order.orderItems, false);
  await auditLifecycle(tx, order, reason === "RESERVATION_EXPIRED" ? "EXPIRED" : "CANCELLED", actorId,
    JSON.stringify({from:before,to:after,reviewedCapture,reviewNote}));
};

export const expireReservation = (id, db = prisma) => retryTransaction(() => db.$transaction(async tx => {
  const order = await lockOrder(tx,id);
  const now = await databaseNow(tx);
  if (order.paymentMethod !== "VNPAY" || order.status !== "PENDING" ||
      order.inventoryAllocationState !== "RESERVED" || !order.reservationExpiresAt ||
      order.reservationExpiresAt > now || order.paymentStatus === "PAID") return false;
  if ((await capturedReceipts(tx,id)).length) return false;
  await cancelAllocation(tx,order,"RESERVATION_EXPIRED");
  await tx.notification.create({data:{userId:order.userId,title:"Reservation expired",
    message:"Your unpaid order #"+id+" expired. Cart items are not automatically restored.",
    type:"ORDER_CANCELLED",actionUrl:"/orders/"+id,entityType:"ORDER",entityId:id}});
  await broadcastToStaffService("Reservation expired","Order #"+id+" expired.",
    {type:"ORDER_CANCELLED",actionUrl:"/staff/orders?search="+id,entityType:"ORDER",entityId:id},tx);
  return true;
}));
export const expireReservations = async (db = prisma, limit = 25) => {
  const now = await databaseNow(db);
  const orders = await db.order.findMany({
    where:{paymentMethod:"VNPAY",status:"PENDING",inventoryAllocationState:"RESERVED",
      reservationExpiresAt:{lte:now},transactions:{none:{paymentMethod:"VNPAY",responseCode:"00"}}},
    orderBy:[{reservationExpiresAt:"asc"},{id:"asc"}],take:Math.min(Math.max(limit,1),100),select:{id:true},
  });
  let expired=0;
  for(const {id} of orders) {
    try { if(await expireReservation(id,db))expired++; }
    catch(error){ console.error("[Reservation expiry]",id,error.message); }
  }
  return {scanned:orders.length,expired};
};

const authorizeActor = async (tx, actorId, admin = false) => {
  if (!Number.isSafeInteger(Number(actorId)) || Number(actorId) <= 0) throw new Error("FORBIDDEN");
  const actor = await tx.user.findUnique({where:{id:Number(actorId)},include:{permissions:{include:{permission:true}}}});
  if (!actor?.isActive) throw new Error("FORBIDDEN");
  if (actor.role === "ADMIN") return actor;
  const permissions = new Set(actor.permissions.map(p=>p.permission.name));
  if (admin || actor.role !== "STAFF" || !permissions.has("MANAGE_ORDERS") || !permissions.has("MANAGE_INVENTORY"))
    throw new Error("FORBIDDEN");
  return actor;
};
const evidenceNote = note => {
  if(typeof note !== "string" || note.trim().length < 10 || note.length > 2000) throw new Error("EVIDENCE_REQUIRED");
  return note.trim();
};
export const confirmReturnService = (id,actorId,note,db=prisma) => retryTransaction(() => db.$transaction(async tx=>{
  await authorizeActor(tx,actorId);note=evidenceNote(note);
  const order=await lockOrder(tx,id);
  if(order.status!=="CANCELLED"||order.inventoryAllocationState!=="RETURN_PENDING")throw new Error("RETURN_NOT_PENDING");
  const claim=await tx.order.updateMany({where:{id:order.id,status:"CANCELLED",inventoryAllocationState:"RETURN_PENDING"},
    data:{inventoryAllocationState:"RELEASED"}});
  if(claim.count!==1)throw new Error("RETURN_NOT_PENDING");
  await changeInventory(tx,order.orderItems,false);
  await auditLifecycle(tx,order,"RETURN_CONFIRMED",Number(actorId),note);
  await tx.notification.create({data:{userId:order.userId,title:"Return received",message:"Verified resellable return received for order #"+order.id+". Refunds and points require manual review.",type:"ORDER_STATUS_UPDATED"}});
  return tx.order.findUnique({where:{id:order.id}});
}));
export const classifyLegacyService = (id,actorId,input,db=prisma) => retryTransaction(() => db.$transaction(async tx=>{
  await authorizeActor(tx,actorId,true);
  const note=evidenceNote(input.note),order=await lockOrder(tx,id);
  if(order.inventoryAllocationState!=="LEGACY_UNKNOWN" && order.promotionAllocationState!=="LEGACY_UNKNOWN")
    throw new Error("LEGACY_ALREADY_CLASSIFIED");
  const inventory=input.inventoryAllocationState,promo=input.promotionAllocationState;
  if(!["NONE","COMMITTED","RELEASED","RETURN_PENDING"].includes(inventory) ||
      !["NONE","HELD","CONSUMED","RELEASED"].includes(promo))throw new Error("INVALID_CLASSIFICATION");
  if(order.inventoryAllocationState!=="LEGACY_UNKNOWN"&&order.inventoryAllocationState!==inventory ||
     order.promotionAllocationState!=="LEGACY_UNKNOWN"&&order.promotionAllocationState!==promo ||
     (!order.promoCodeId&&promo!=="NONE") ||
     (inventory==="RETURN_PENDING"&&order.status!=="CANCELLED") ||
     (inventory==="RELEASED"&&order.status!=="CANCELLED") ||
     (order.status==="CANCELLED"&&["COMMITTED"].includes(inventory)) ||
     (["PREPARING","SHIPPED","COMPLETED"].includes(order.status)&&inventory!=="COMMITTED"))
    throw new Error("INVALID_CLASSIFICATION");
  if(promo==="HELD" && (["SHIPPED","COMPLETED","CANCELLED"].includes(order.status) || (await capturedReceipts(tx,order.id)).length)) throw new Error("INVALID_CLASSIFICATION");
  await tx.order.update({where:{id:order.id},data:{inventoryAllocationState:inventory,promotionAllocationState:promo}});
  await auditLifecycle(tx,order,"LEGACY_CLASSIFIED",Number(actorId),JSON.stringify({
    before:{inventory:order.inventoryAllocationState,promotion:order.promotionAllocationState},
    after:{inventory,promotion:promo},evidence:note}));
  return tx.order.findUnique({where:{id:order.id}});
}));
export const cancelCapturedService = (id,actorId,note,db=prisma) => retryTransaction(() => db.$transaction(async tx=>{
  await authorizeActor(tx,actorId,true);note=evidenceNote(note);
  const order=await lockOrder(tx,id);
  await cancelAllocation(tx,order,"STAFF",Number(actorId),true,note);
  await tx.notification.create({data:{userId:order.userId,title:"Order cancelled for review",message:"Order #"+order.id+" was cancelled. Any refund and reward adjustment require manual handling.",type:"ORDER_CANCELLED",actionUrl:"/orders/"+order.id,entityType:"ORDER",entityId:order.id}});
  await broadcastToStaffService("Order cancelled for review","Order #"+order.id+" requires manual financial/reward review.",{type:"ORDER_CANCELLED",actionUrl:"/staff/orders?search="+order.id,entityType:"ORDER",entityId:order.id},tx);
  return tx.order.findUnique({where:{id:order.id}});
}));
export const lifecycleSummary = (order,receipts=[],now=new Date()) => ({
  inventoryAllocationState:order.inventoryAllocationState,
  promotionAllocationState:order.promotionAllocationState,
  cartConsumptionState:order.cartConsumptionState,
  reservationExpiresAt:order.reservationExpiresAt,
  cancellationReason:order.cancellationReason,
  receiptRecorded:receipts.length>0,
  reconciliationRequired:order.inventoryAllocationState==="LEGACY_UNKNOWN"||order.promotionAllocationState==="LEGACY_UNKNOWN"||
    (["RESERVED","COMMITTED","RETURN_PENDING","NONE"].includes(order.inventoryAllocationState) &&
      order.orderItems?.some(item => item.productSizeId == null))||
    receipts.some(r=>order.paymentStatus!=="PAID"||r.transactionNo!==order.transactionId||order.status==="CANCELLED"),
  canRetryPayment:order.paymentMethod==="VNPAY"&&order.status==="PENDING"&&order.paymentStatus!=="PAID"&&
    order.inventoryAllocationState==="RESERVED"&&order.reservationExpiresAt>now&&receipts.length===0&&
    !order.orderItems?.some(item => item.productSizeId == null),
});
