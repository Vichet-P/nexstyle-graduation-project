import prisma from "../config/prisma.js";
import { lockOrder, databaseNow, capturedReceipts, consumePromotion, changeInventory, auditLifecycle } from "./order-lifecycle.service.js";
import { createPaymentUrl, verifyVnpaySignature } from "../utils/vnpay.js";
import { matchesVnpayAmount, asVnd } from "../utils/vnd-money.js";
import { broadcastToStaffService } from "./notification.service.js";
import { awardPointsService } from "./reward.service.js";

const reply = (RspCode, Message) => ({ RspCode, Message });
const successfulReceipt = (orderId) => ({
  orderId, paymentMethod: "VNPAY", responseCode: "00",
});

// Retry only known rolled-back conflicts, never ambiguous connection/commit errors.
const retryPaymentTransaction = async (operation, receiptInsert = false) => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const retryable = error.code === "P2034" ||
        (receiptInsert && error.code === "P2002");
      if (!retryable || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
};

const validateCallback = (query) => {
  if (!query || Object.values(query).some((value) => typeof value !== "string")) {
    return { error: reply("97", "Invalid signature") };
  }
  if (!process.env.VNP_HASHSECRET || !process.env.VNP_TMNCODE) {
    throw new Error("PAYMENT_CONFIGURATION_ERROR");
  }
  const result = verifyVnpaySignature(query);
  if (!result.isValid || query.vnp_TmnCode !== process.env.VNP_TMNCODE) {
    return { error: reply("97", "Invalid signature") };
  }
  if (!/^[1-9]\d{0,9}$/.test(result.orderId || "") ||
      Number(result.orderId) > 2147483647 ||
      !/^\d{2}$/.test(result.responseCode || "") ||
      !/^\d{2}$/.test(query.vnp_TransactionStatus || "") ||
      !/^(0|[1-9]\d{0,14})$/.test(result.transactionNo || "") ||
      (result.bankCode !== undefined && result.bankCode.length > 20)) {
    return { error: reply("99", "Invalid payment data") };
  }
  const success = result.responseCode === "00" && query.vnp_TransactionStatus === "00";
  // Non-final/refund/inconsistent statuses need review, not a failed-order write.
  const failure = result.responseCode !== "00" && query.vnp_TransactionStatus === "02";
  if ((!success && !failure) || (success && BigInt(result.transactionNo) === 0n)) {
    return { error: reply("99", "Invalid payment status") };
  }
  return { result, success };
};

// Commit the receipt BEFORE fulfillment. The order lock serializes this with
// failure callbacks. The SQL text is fixed; the order ID is a bound parameter.
const recordCallback = (order, query, result, success) => retryPaymentTransaction(
  () => prisma.$transaction(async (tx) => {
    const locked = await lockOrder(tx, order.id);
    const now = await databaseNow(tx);
    if (!locked || locked.paymentMethod !== "VNPAY" ||
        !matchesVnpayAmount(locked.totalAmount, query.vnp_Amount)) {
      throw new Error("PAYMENT_ORDER_CHANGED");
    }
    if (!success) {
      const captured = await tx.paymentTransaction.findFirst({
        where: successfulReceipt(order.id),
      });
      if (!captured) {
        await tx.order.updateMany({
          where: { id: order.id, status: "PENDING",
            paymentStatus: { in: ["PENDING", "FAILED"] } },
          data: { paymentStatus: "FAILED" },
        });
      }
      return { primary: false, receiptRecorded: Boolean(captured) };
    }

    let receipt = await tx.paymentTransaction.findUnique({
      where: { transactionNo: result.transactionNo },
    });
    if (!receipt) {
      receipt = await tx.paymentTransaction.create({
        data: {
          orderId: order.id, transactionNo: result.transactionNo,
          amount: locked.totalAmount, bankCode: result.bankCode || null,
          responseCode: "00", paymentMethod: "VNPAY", createdAt: now,
        },
      });
    }
    if (receipt.orderId !== order.id || receipt.paymentMethod !== "VNPAY" ||
        receipt.responseCode !== "00" || !matchesVnpayAmount(receipt.amount, query.vnp_Amount)) {
      throw new Error("PAYMENT_RECEIPT_CONFLICT");
    }
    await consumePromotion(tx, locked);
    // A captured payment awaiting settlement must not remain labelled failed.
    await tx.order.updateMany({
      where: { id: order.id, status: "PENDING", paymentStatus: "FAILED" },
      data: { paymentStatus: "PENDING" },
    });
    const first = await tx.paymentTransaction.findFirst({
      where: successfulReceipt(order.id), orderBy: { id: "asc" },
    });
    return { primary: first.transactionNo === result.transactionNo, receiptRecorded: true };
  }), true,
);

const settlePayment = (order, result, actorId = null) => retryPaymentTransaction(
  () => prisma.$transaction(async (tx) => {
    order = await lockOrder(tx, order.id);
    if (order.status !== "PENDING" || order.paymentStatus === "PAID") return false;
    const [receipt] = await capturedReceipts(tx, order.id);
    if (!receipt || receipt.transactionNo !== result.transactionNo) return false;
    if (order.paymentMethod !== "VNPAY" || !/^[1-9]\d{0,14}$/.test(receipt.transactionNo) || !asVnd(receipt.amount).equals(asVnd(order.totalAmount))) throw new Error("PAYMENT_RECEIPT_CONFLICT");
    if (order.inventoryAllocationState === "LEGACY_UNKNOWN" || order.orderItems.some(item => item.productSizeId == null)) {
      throw new Error("LEGACY_ALLOCATION_REVIEW_REQUIRED");
    }
    if (!["RESERVED","NONE"].includes(order.inventoryAllocationState)) throw new Error("ALLOCATION_NOT_SETTLEABLE");
    if (order.inventoryAllocationState === "RESERVED" &&
        (!order.reservationExpiresAt || receipt.createdAt >= order.reservationExpiresAt))
      throw new Error("LATE_PAYMENT_REQUIRES_RECONCILIATION");
    // This conditional write is the sole permission to apply business effects.
    // InnoDB rechecks it after acquiring the order row lock.
    const claimed = await tx.order.updateMany({
      where: {
        id: order.id, paymentMethod: "VNPAY", status: "PENDING",
        paymentStatus: { in: ["PENDING", "FAILED"] },
        inventoryAllocationState: order.inventoryAllocationState,
      },
      data: {
        paymentStatus: "PAID", status: "PREPARING",
        transactionId: result.transactionNo, paidAt: receipt.createdAt,
        inventoryAllocationState: "COMMITTED",
      },
    });
    if (claimed.count !== 1) return false;
    const items = order.orderItems;

    // REWARD POINTS
    await awardPointsService(tx, order.userId, order.totalAmount);

    // Only explicitly classified legacy NONE orders acquire inventory here.
    // New reservations are finalized without a second deduction. Never alter carts.
    if (order.inventoryAllocationState === "NONE") await changeInventory(tx, items, true);
    await auditLifecycle(tx, order, "PAYMENT_SETTLED", actorId);

    // ============================================
    // PURCHASE BEHAVIOR
    // ============================================
    for (const item of items) {
      await tx.userBehavior.create({
        data: {
          userId: order.userId,
          productId: item.productId,
          actionType: "PURCHASE",
        },
      });
    }

    // ============================================
    // NOTIFICATION
    // ============================================
    await tx.notification.create({
      data: {
        userId: order.userId,
        title: "Payment Successful",
        message: `Your order #${order.id} has been paid successfully.`,
        type: "ORDER_PAID",
        actionUrl: `/orders/${order.id}`,
        entityType: "ORDER",
        entityId: order.id,
      },
    });

    await broadcastToStaffService(
      "Order paid successfully",
      `Order #${order.id} has been paid successfully.`,
      {
        type: "ORDER_PAID",
        actionUrl: `/staff/orders?search=${order.id}`,
        entityType: "ORDER",
        entityId: order.id,
      },
      tx,
    );

    return true;
  }),
);

const processCallback = async (query) => {
  const validation = validateCallback(query);
  if (validation.error) return { reply: validation.error, settled: false, receiptRecorded: false };
  const { result, success } = validation;
  const order = await prisma.order.findUnique({
    where: { id: Number(result.orderId) },
    select: {
      id: true, userId: true, totalAmount: true,
      paymentStatus: true, paymentMethod: true, status: true,
    },
  });
  if (!order) return { reply: reply("01", "Order not found"), result, settled: false, receiptRecorded: false };
  if (order.paymentMethod !== "VNPAY") {
    return { reply: reply("99", "Invalid payment method"), result, settled: false, receiptRecorded: false };
  }
  if (!matchesVnpayAmount(order.totalAmount, query.vnp_Amount)) {
    return { reply: reply("04", "Invalid amount"), result, settled: false, receiptRecorded: false };
  }

  const recorded = await recordCallback(order, query, result, success);
  if (!success) {
    return { reply: reply("00", recorded.receiptRecorded ? "Payment already recorded" : "Payment failure processed"),
      result, settled: false, receiptRecorded: recorded.receiptRecorded };
  }

  let settlementError;
  if (recorded.primary) {
    try {
      await settlePayment(order, result);
    } catch (error) {
      if (!["INSUFFICIENT_STOCK", "PRODUCT_NOT_FOUND", "SIZE_NOT_FOUND", "LEGACY_ALLOCATION_REVIEW_REQUIRED", "ALLOCATION_NOT_SETTLEABLE", "LATE_PAYMENT_REQUIRES_RECONCILIATION"].includes(error.message)) throw error;
      settlementError = error.message;
    }
  }
  const current = await prisma.order.findUnique({
    where: { id: order.id },
    select: { status: true, paymentStatus: true, transactionId: true },
  });
  const settled = current?.paymentStatus === "PAID" &&
    current.transactionId === result.transactionNo &&
    ["PREPARING", "SHIPPED", "COMPLETED"].includes(current.status);
  return {
    // 00 acknowledges a durable receipt; it does not claim a cancelled order was fulfilled.
    reply: reply(settlementError ? "99" : "00", settled ? "Confirm Success" :
      "Payment recorded; order requires reconciliation"),
    result, settled, receiptRecorded: true, reconciliationRequired: !settled,
    orderStatus: current?.status, paymentStatus: current?.paymentStatus,
    settlementError,
  };
};

export const handleVnpayIpnService = async (query) => (await processCallback(query)).reply;

// =================================================
// CREATE PAYMENT URL
// =================================================

export const createVnpayPaymentService = async (orderId, userId, ipAddr) => {
  const order = await prisma.order.findFirst({
    where: {
      id: Number(orderId),
      userId: Number(userId),
    },
    select: {
      id: true,
      totalAmount: true,
      status: true,
      paymentStatus: true,
      paymentMethod: true,
      inventoryAllocationState: true,
      reservationExpiresAt: true,
      orderItems: { select: { productSizeId: true } },
    },
  });

  if (!order) {
    throw new Error("ORDER_NOT_FOUND");
  }

  if (order.paymentMethod !== "VNPAY") {
    throw new Error("INVALID_PAYMENT_METHOD");
  }

  if (order.paymentStatus === "PAID") {
    throw new Error("ORDER_ALREADY_PAID");
  }

  if (order.status === "CANCELLED") {
    throw new Error("ORDER_CANCELLED");
  }

  const receipt = await prisma.paymentTransaction.findFirst({
    where: successfulReceipt(order.id),
  });
  if (receipt) throw new Error("PAYMENT_REQUIRES_RECONCILIATION");

  if (order.inventoryAllocationState !== "RESERVED" || !order.reservationExpiresAt ||
      order.orderItems.some(item => item.productSizeId == null)) throw new Error("LEGACY_ALLOCATION_REVIEW_REQUIRED");
  if (order.reservationExpiresAt <= await databaseNow(prisma)) throw new Error("RESERVATION_EXPIRED");

  const formattedIp =
    ipAddr === "::1" || ipAddr === "127.0.0.1" ? "127.0.0.1" : ipAddr;

  const paymentUrl = createPaymentUrl({
    amount: order.totalAmount,
    orderId: order.id,
    ipAddr: formattedIp,
    expiresAt: order.reservationExpiresAt,
  });

  return {
    paymentUrl,
  };
};

// =================================================
// RETURN URL CALLBACK
// =================================================

export const handleVnpayReturnService = async (query) => {
  const processed = await processCallback(query);
  if (processed.reply.RspCode === "97") throw new Error("INVALID_SIGNATURE");
  const result = processed.result || {};
  return {
    success: processed.settled,
    responseCode: result.responseCode,
    orderId: result.orderId,
    amount: result.amount,
    bankCode: result.bankCode,
    transactionNo: result.transactionNo,
    payDate: result.payDate,
    settled: processed.settled,
    receiptRecorded: processed.receiptRecorded,
    reconciliationRequired: Boolean(processed.reconciliationRequired),
    orderStatus: processed.orderStatus,
    paymentStatus: processed.paymentStatus,
    message: processed.reply.Message,
  };
};

export const retryRecordedPaymentService = async (orderId, actorId) => {
  const actor = await prisma.user.findUnique({where:{id:Number(actorId)}});
  if (!actor?.isActive || actor.role !== "ADMIN") throw new Error("FORBIDDEN");
  const receipt = await prisma.paymentTransaction.findFirst({where:successfulReceipt(Number(orderId)),orderBy:{id:"asc"}});
  if(!receipt)throw new Error("VERIFIED_RECEIPT_REQUIRED");
  await settlePayment({id:Number(orderId)},{transactionNo:receipt.transactionNo},Number(actorId));
  const current = await prisma.order.findUnique({where:{id:Number(orderId)}});
  return {orderId:current.id,settled:current.paymentStatus==="PAID"&&current.status!=="CANCELLED",
    paymentStatus:current.paymentStatus,status:current.status};
};
