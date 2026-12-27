import prisma from "../config/prisma.js";
import { lockOrder, cancelAllocation, consumePromotion, lifecycleSummary, databaseNow } from "./order-lifecycle.service.js";
import { retryTransaction } from "../utils/transaction-retry.js";
import { broadcastToStaffService } from "./notification.service.js";
import { awardPointsService } from "./reward.service.js";
import { orderMoneyForApi } from "../utils/order-api-money.js";
import { businessPeriod } from "../utils/business-time.js";
import { vndNumber } from "../utils/vnd-money.js";

const ALLOWED_TRANSITIONS = {
  PENDING: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED"],
  SHIPPED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

const VALID_ORDER_STATUSES = [
  "PENDING",
  "PREPARING",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
];

const VALID_PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED"];

const VALID_DELIVERY_METHODS = ["DELIVERY", "PICKUP"];

const getPagination = (query) => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 50);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const normalizeText = (value) => {
  if (!value || typeof value !== "string") return "";
  return value.trim();
};

const normalizeUpper = (value) => {
  if (!value || typeof value !== "string") return "";
  return value.trim().toUpperCase();
};

const buildOrderWhere = (query, options = {}) => {
  const {
    includeStatus = true,
    includePaymentStatus = true,
    includeDeliveryMethod = true,
  } = options;

  const where = {};

  const search = normalizeText(query.search);

  const status = normalizeUpper(query.orderStatus || query.status);
  const paymentStatus = normalizeUpper(query.paymentStatus);
  const deliveryMethod = normalizeUpper(query.deliveryMethod);

  if (includeStatus && status) {
    if (VALID_ORDER_STATUSES.includes(status)) {
      where.status = status;
    } else if (VALID_PAYMENT_STATUSES.includes(status)) {
      // Backward compatible:
      // /api/staff/orders?status=PAID
      where.paymentStatus = status;
    } else {
      throw new Error("INVALID_STATUS_FILTER");
    }
  }

  if (includePaymentStatus && paymentStatus) {
    if (!VALID_PAYMENT_STATUSES.includes(paymentStatus)) {
      throw new Error("INVALID_PAYMENT_STATUS_FILTER");
    }

    where.paymentStatus = paymentStatus;
  }

  if (includeDeliveryMethod && deliveryMethod) {
    if (!VALID_DELIVERY_METHODS.includes(deliveryMethod)) {
      throw new Error("INVALID_DELIVERY_METHOD_FILTER");
    }

    where.deliveryMethod = deliveryMethod;
  }

  if (search) {
    const searchConditions = [
      {
        user: {
          name: {
            contains: search,
          },
        },
      },
      {
        user: {
          email: {
            contains: search,
          },
        },
      },
      {
        shippingName: {
          contains: search,
        },
      },
      {
        shippingPhone: {
          contains: search,
        },
      },
      {
        contactValue: {
          contains: search,
        },
      },
      {
        shippingAddress: {
          contains: search,
        },
      },
    ];

    const searchAsNumber = Number(search);

    if (!Number.isNaN(searchAsNumber)) {
      searchConditions.unshift({
        id: searchAsNumber,
      });
    }

    where.OR = searchConditions;
  }

  return where;
};

const getStatusCounts = async (query) => {
  const baseWhere = buildOrderWhere(query, {
    includeStatus: false,
  });

  const [all, pending, preparing, shipped, completed, cancelled] =
    await Promise.all([
      prisma.order.count({
        where: baseWhere,
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          status: "PENDING",
        },
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          status: "PREPARING",
        },
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          status: "SHIPPED",
        },
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          status: "COMPLETED",
        },
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          status: "CANCELLED",
        },
      }),
    ]);

  return {
    all,
    pending,
    preparing,
    shipped,
    completed,
    cancelled,
  };
};

const getPaymentCounts = async (query) => {
  const baseWhere = buildOrderWhere(query, {
    includePaymentStatus: false,
  });

  const [all, pending, paid, failed] = await Promise.all([
    prisma.order.count({
      where: baseWhere,
    }),
    prisma.order.count({
      where: {
        ...baseWhere,
        paymentStatus: "PENDING",
      },
    }),
    prisma.order.count({
      where: {
        ...baseWhere,
        paymentStatus: "PAID",
      },
    }),
    prisma.order.count({
      where: {
        ...baseWhere,
        paymentStatus: "FAILED",
      },
    }),
  ]);

  return {
    all,
    pending,
    paid,
    failed,
  };
};

const getDeliveryCounts = async (query) => {
  const baseWhere = buildOrderWhere(query, {
    includeDeliveryMethod: false,
  });

  const [all, delivery, pickup] = await Promise.all([
    prisma.order.count({
      where: baseWhere,
    }),
    prisma.order.count({
      where: {
        ...baseWhere,
        deliveryMethod: "DELIVERY",
      },
    }),
    prisma.order.count({
      where: {
        ...baseWhere,
        deliveryMethod: "PICKUP",
      },
    }),
  ]);

  return {
    all,
    delivery,
    pickup,
  };
};

export const getCompletionSummaryService = async () => {
  const completedAt = businessPeriod("today", await databaseNow());
  const totals = await prisma.order.groupBy({
    by: ["paymentStatus"],
    where: { status: "COMPLETED", completedAt },
    _count: { _all: true },
    _sum: { totalAmount: true },
  });

  return {
    completedOrderCount: totals.reduce((count, group) => count + group._count._all, 0),
    paidRevenue: vndNumber(totals.find(group => group.paymentStatus === "PAID")?._sum.totalAmount ?? 0),
  };
};

// GET ALL ORDERS
export const getAllOrdersService = async (query) => {
  const { page, limit, skip } = getPagination(query);
  const where = buildOrderWhere(query);

  const [orders, total, statusCounts, paymentCounts, deliveryCounts] =
    await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          orderItems: {
            select: { size: true, colorName: true },
            orderBy: { id: "asc" },
          },
          _count: {
            select: {
              orderItems: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),

      prisma.order.count({
        where,
      }),

      getStatusCounts(query),
      getPaymentCounts(query),
      getDeliveryCounts(query),
    ]);

  return {
    orders: orders.map(orderMoneyForApi),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
    statusCounts,
    paymentCounts,
    deliveryCounts,
    filters: {
      search: query.search || "",
      status: query.orderStatus || query.status || "",
      paymentStatus: query.paymentStatus || "",
      deliveryMethod: query.deliveryMethod || "",
    },
  };
};

// GET ORDER DETAIL
export const getOrderDetailService = async (orderId, actorId) => {
  const order = await prisma.order.findUnique({
    where: {
      id: Number(orderId),
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },

      orderItems: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              images: true,
            },
          },
        },
      },
    },
  });

  if (!order) {
    throw new Error("ORDER_NOT_FOUND");
  }

  const actor = actorId ? await prisma.user.findUnique({where:{id:Number(actorId)},include:{permissions:{include:{permission:true}}}}) : null;
  const permissions = new Set(actor?.permissions.map(p=>p.permission.name)||[]);
  const canConfirmReturn = Boolean(actor?.isActive && (actor.role==="ADMIN" || (actor.role==="STAFF"&&permissions.has("MANAGE_ORDERS")&&permissions.has("MANAGE_INVENTORY"))));
  return orderMoneyForApi({...order, canConfirmReturn, ...lifecycleSummary(order, await prisma.paymentTransaction.findMany({where:{orderId:order.id,paymentMethod:"VNPAY",responseCode:"00"}}), await databaseNow())});
};

// UPDATE ORDER STATUS
export const updateOrderStatusService = async (orderId, newStatus, actorId = null, { codPaymentReceived = false } = {}) => {
  return retryTransaction(() => prisma.$transaction(async (tx) => {
    const parsedId = Number(orderId);

    let order = await tx.order.findUnique({
      where: {
        id: parsedId,
      },
    });

    if (!order) {
      throw new Error("ORDER_NOT_FOUND");
    }

    order = await lockOrder(tx, parsedId);
    const allowed = ALLOWED_TRANSITIONS[order.status] || [];

    if (!allowed.includes(newStatus)) {
      throw new Error("INVALID_STATUS_TRANSITION");
    }

    if (
      order.paymentMethod === "VNPAY" &&
      order.paymentStatus !== "PAID" &&
      ["PREPARING", "SHIPPED", "COMPLETED"].includes(newStatus)
    ) {
      throw new Error("INVALID_STATUS_TRANSITION");
    }

    if (newStatus !== "CANCELLED" && order.inventoryAllocationState !== "COMMITTED") throw new Error("LEGACY_ALLOCATION_REVIEW_REQUIRED");

    const updateData = {
      status: newStatus,
    };

    if (newStatus === "COMPLETED") {
      updateData.completedAt = await databaseNow(tx);
    }

    if (
      newStatus === "COMPLETED" &&
      order.paymentMethod === "COD" &&
      order.paymentStatus !== "PAID"
    ) {
      if (codPaymentReceived !== true) throw new Error("COD_RECEIPT_CONFIRMATION_REQUIRED");
      updateData.paymentStatus = "PAID";
      updateData.paidAt = new Date();

    }

    // Only the winning current-state transition may apply its business effects.
    if (newStatus === "CANCELLED") {
      await cancelAllocation(tx, order, "STAFF", actorId);
    } else {
    const claimed = await tx.order.updateMany({
      where: {
        id: parsedId,
        status: order.status,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
      },
      data: updateData,
    });
    if (claimed.count !== 1) throw new Error("INVALID_STATUS_TRANSITION");
    if (newStatus === "SHIPPED" && order.paymentMethod === "COD") await consumePromotion(tx, order, actorId);
    }

    if (updateData.paymentStatus === "PAID") {
      await awardPointsService(tx, order.userId, order.totalAmount);
    }

    const updatedOrder = await tx.order.findUnique({
      where: { id: parsedId },
      select: {
        id: true,
        userId: true,
        status: true,
        paymentStatus: true,
        updatedAt: true,
      },
    });

    const statusMessages = {
      PREPARING: `Your order #${updatedOrder.id} is now being prepared.`,
      SHIPPED: `Your order #${updatedOrder.id} has been shipped.`,
      COMPLETED: `Your order #${updatedOrder.id} has been completed.`,
      CANCELLED: `Your order #${updatedOrder.id} has been cancelled.`,
    };

    await tx.notification.create({
      data: {
        userId: updatedOrder.userId,
        title: "Order Updated",
        message:
          statusMessages[updatedOrder.status] ||
          `Your order #${updatedOrder.id} is now ${updatedOrder.status}.`,
        type: "ORDER_STATUS_UPDATED",
        actionUrl: `/orders/${updatedOrder.id}`,
        entityType: "ORDER",
        entityId: updatedOrder.id,
      },
    });

    await broadcastToStaffService(
      "Order status updated",
      `Order #${updatedOrder.id} is now ${updatedOrder.status}.`,
      {
        type: "ORDER_STATUS_UPDATED",
        actionUrl: `/staff/orders?search=${updatedOrder.id}`,
        entityType: "ORDER",
        entityId: updatedOrder.id,
      },
      tx,
    );

    return {
      id: updatedOrder.id,
      status: updatedOrder.status,
      paymentStatus: updatedOrder.paymentStatus,
      updatedAt: updatedOrder.updatedAt,
    };
  }));
};

export const getCommerceReviewService = async (query = {}) => {
  const page = Math.max(1,Math.min(Math.floor(Number(query.page)||1),100000)),take=25;
  const rows = await prisma.$queryRawUnsafe(
    "SELECT DISTINCT o.id FROM `Order` o LEFT JOIN `PaymentTransaction` p ON p.orderId=o.id AND p.paymentMethod='VNPAY' AND p.responseCode='00' WHERE (o.inventoryAllocationState='RESERVED' AND o.status='PENDING' AND o.reservationExpiresAt<=UTC_TIMESTAMP(3)) OR o.inventoryAllocationState='LEGACY_UNKNOWN' OR o.promotionAllocationState='LEGACY_UNKNOWN' OR (p.id IS NOT NULL AND (o.status='CANCELLED' OR o.paymentStatus<>'PAID' OR o.transactionId IS NULL OR o.transactionId<>p.transactionNo)) ORDER BY o.id DESC LIMIT ? OFFSET ?",take,(page-1)*take);
  const now=await databaseNow();
  const orders=await prisma.order.findMany({where:{id:{in:rows.map(r=>r.id)}},include:{transactions:true,lifecycleEvents:{orderBy:{id:"desc"},take:20}},orderBy:{id:"desc"}});
  return {page,orders:orders.map(o=>orderMoneyForApi({...o,...lifecycleSummary(o,o.transactions.filter(r=>r.responseCode==="00"&&r.paymentMethod==="VNPAY"),now)}))};
};
