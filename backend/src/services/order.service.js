import prisma from "../config/prisma.js";
import { assertRewardVoucherOwner } from "./reward-voucher-ownership.js";
import { lockCart, lockOrder, databaseNow, changeInventory, auditLifecycle, cancelAllocation, lifecycleSummary } from "./order-lifecycle.service.js";
import { retryTransaction } from "../utils/transaction-retry.js";
import { broadcastToStaffService } from "./notification.service.js";
import {
  asVnd,
  discountVnd,
  finalTotalVnd,
  lineTotalVnd,
  salePriceVnd,
  vndNumber,
} from "../utils/vnd-money.js";
import { orderMoneyForApi } from "../utils/order-api-money.js";

export const ORDER_ERRORS = {
  CART_EMPTY: "CART_EMPTY",
  SIZE_NOT_FOUND: "SIZE_NOT_FOUND",
  VARIANT_RESELECTION_REQUIRED: "VARIANT_RESELECTION_REQUIRED",
  INSUFFICIENT_STOCK: "INSUFFICIENT_STOCK",
  ORDER_NOT_FOUND: "ORDER_NOT_FOUND",
  ORDER_NOT_CANCELLABLE: "ORDER_NOT_CANCELLABLE",

  ADDRESS_REQUIRED: "ADDRESS_REQUIRED",

  PROMO_NOT_FOUND: "PROMO_NOT_FOUND",
  PROMO_INACTIVE: "PROMO_INACTIVE",
  PROMO_NOT_STARTED: "PROMO_NOT_STARTED",
  PROMO_EXPIRED: "PROMO_EXPIRED",
  PROMO_USAGE_LIMIT_REACHED: "PROMO_USAGE_LIMIT_REACHED",
  PROMO_MINIMUM_ORDER_NOT_MET: "PROMO_MINIMUM_ORDER_NOT_MET",
};

// ============================================================================
// HELPERS
// ============================================================================

const getCartWithItems = async (userId, tx = prisma) => {
  return tx.cart.findUnique({
    where: { userId },
    include: {
      cartItems: {
        include: {
          variant: { include: { color: true } },
          product: {
            include: {
              images: true,
              category: true,
              sizes: true,
            },
          },
        },
      },
    },
  });
};

const getProductSalePrice = (product) => vndNumber(salePriceVnd(product));

// ============================================================================
// CHECKOUT PREVIEW
// ============================================================================

// ============================================================================
// CHECKOUT PREVIEW
// ============================================================================
export const checkoutService = async (userId) => {
  const cart = await getCartWithItems(userId);

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      name: true,
      phone: true,
      address: true,
    },
  });

  if (!cart || cart.cartItems.length === 0) {
    return {
      items: [],
      subtotal: 0,
      shippingFee: 0,
      discount: 0,
      total: 0,
      customer: {
        name: user?.name || "",
        phone: user?.phone || "",
        address: user?.address || "",
      },
    };
  }

  const items = cart.cartItems.map((item) => {
    const price = getProductSalePrice(item.product);
    const quantity = Number(item.quantity || 0);

    return {
      id: item.id,
      productId: item.productId,
      name: item.product.name,
      image: item.product.images?.[0]?.imageUrl || null,
      size: item.size,
      productSizeId: item.productSizeId,
      color: item.variant?.color ?? null,
      variantStock: item.variant?.stock ?? null,
      requiresVariantReselection: item.productSizeId == null,
      quantity,
      price,
      regularPrice: item.product.price,
      discountPrice: item.product.discountPrice,
      lineTotal: vndNumber(lineTotalVnd(price, quantity)),
      product: item.product,
    };
  });

  const subtotal = vndNumber(
    items.reduce((sum, item) => sum.add(asVnd(item.lineTotal)), asVnd(0)),
  );

  const shippingFee = 0;
  const discount = 0;
  const total = vndNumber(finalTotalVnd(subtotal, shippingFee, discount));

  return {
    items,
    subtotal,
    shippingFee,
    discount,
    total,

    customer: {
      name: user?.name || "",
      phone: user?.phone || "",
      address: user?.address || "",
    },
  };
};

const cleanOptionalText = (value, maxLength = 255) => {
  const text = String(value || "").trim();

  if (!text) return null;

  return text.slice(0, maxLength);
};

const normalizePromoCode = (code) => {
  return String(code || "").trim().toUpperCase();
};

const normalizePromoDiscountType = (type) => {
  const value = String(type || "").trim().toUpperCase();

  if (value === "PERCENTAGE") return "PERCENT";
  if (value === "FIXED") return "FIXED_AMOUNT";

  return value;
};

const calculatePromoDiscount = async (tx, promoCode, subtotalAmount, userId) => {
  const code = normalizePromoCode(promoCode);

  if (!code) {
    return {
      promo: null,
      discountAmount: 0,
      promoCodeSnapshot: null,
    };
  }

  const promo = await tx.promoCode.findUnique({
    where: {
      code,
    },
  });

  if (!promo) {
    throw new Error(ORDER_ERRORS.PROMO_NOT_FOUND);
  }

  await assertRewardVoucherOwner(tx, promo, userId);

  if (!promo.isActive) {
    throw new Error(ORDER_ERRORS.PROMO_INACTIVE);
  }

  const now = new Date();

  if (now < promo.startDate) {
    throw new Error(ORDER_ERRORS.PROMO_NOT_STARTED);
  }

  if (now > promo.endDate) {
    throw new Error(ORDER_ERRORS.PROMO_EXPIRED);
  }

  if (promo.usageLimit && promo.usageCount >= promo.usageLimit) {
    throw new Error(ORDER_ERRORS.PROMO_USAGE_LIMIT_REACHED);
  }

  if (asVnd(subtotalAmount).lt(asVnd(promo.minimumOrderAmount ?? 0))) {
    throw new Error(ORDER_ERRORS.PROMO_MINIMUM_ORDER_NOT_MET);
  }

  const discountType = normalizePromoDiscountType(promo.discountType);

  const discountAmount = discountVnd(
    subtotalAmount,
    discountType,
    promo.discountValue,
  );

  return {
    promo,
    discountAmount: vndNumber(discountAmount),
    promoCodeSnapshot: promo.code,
  };
};
// ============================================================================
// CREATE ORDER
// ============================================================================
// ============================================================================
// CREATE ORDER
// ============================================================================
export const createOrderService = async (userId, payload) => {
  return retryTransaction(() => prisma.$transaction(async (tx) => {
    const data =
      typeof payload === "string"
        ? {
            paymentMethod: payload,
          }
        : payload || {};

    const {
      paymentMethod,
      promoCode,
      note,
      deliveryMethod,
      shippingName,
      shippingPhone,
      shippingAddress,
      saveAddressToProfile,
      contactMethod,
      contactValue,
    } = data;

    if (!["COD","VNPAY"].includes(paymentMethod)) throw new Error("UNSUPPORTED_PAYMENT_METHOD");
    await lockCart(tx, userId);
    const cart = await getCartWithItems(userId, tx);

    if (!cart || cart.cartItems.length === 0) {
      throw new Error(ORDER_ERRORS.CART_EMPTY);
    }

    const user = await tx.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        name: true,
        phone: true,
        address: true,
      },
    });

    let subtotalAmount = asVnd(0);

    // 1. Check stock and calculate subtotal
    for (const item of cart.cartItems) {
      if (item.productSizeId == null) throw new Error(ORDER_ERRORS.VARIANT_RESELECTION_REQUIRED);
      if (!item.product.isActive) throw new Error(ORDER_ERRORS.SIZE_NOT_FOUND);

      const variant = await tx.productSize.findFirst({
        where: { id: item.productSizeId, productId: item.productId },
      });
      if (!variant) throw new Error(ORDER_ERRORS.VARIANT_RESELECTION_REQUIRED);
      if (variant.stock < item.quantity) {
        throw new Error(ORDER_ERRORS.INSUFFICIENT_STOCK);
      }

      subtotalAmount = subtotalAmount.add(
        lineTotalVnd(salePriceVnd(item.product), Number(item.quantity)),
      );
    }

    subtotalAmount = vndNumber(subtotalAmount);

    // 2. Calculate promo discount on backend
    const { promo, discountAmount, promoCodeSnapshot } =
      await calculatePromoDiscount(tx, promoCode, subtotalAmount, userId);

    const normalizedDeliveryMethod =
      cleanOptionalText(deliveryMethod) || "DELIVERY";

    const finalShippingName =
      cleanOptionalText(shippingName) || cleanOptionalText(user?.name);

    const finalShippingPhone =
      cleanOptionalText(shippingPhone) || cleanOptionalText(user?.phone);

    const finalShippingAddress =
      cleanOptionalText(shippingAddress, 1000) ||
      cleanOptionalText(user?.address, 1000);

    if (normalizedDeliveryMethod === "DELIVERY" && !finalShippingAddress) {
      throw new Error(ORDER_ERRORS.ADDRESS_REQUIRED);
    }

    if (saveAddressToProfile && finalShippingAddress) {
      await tx.user.update({
        where: {
          id: userId,
        },
        data: {
          name: finalShippingName || user?.name,
          phone: finalShippingPhone || user?.phone,
          address: finalShippingAddress,
        },
      });
    }

    const shippingFee = normalizedDeliveryMethod === "PICKUP" ? 0 : 0;

    const totalAmount = vndNumber(
      finalTotalVnd(subtotalAmount, shippingFee, discountAmount),
    );

    // 3. Create the Order
    // Acquire capacity before inserting the order's promotion foreign key.
    // Claim the same code whose ownership was checked in this transaction.
    // Compare current row fields so a stale usage count cannot authorize a slot.
    if (promo) {
      const promoClaim = await tx.promoCode.updateMany({
        where: {
          id: promo.id,
          code: promo.code,
          OR: [
            { usageLimit: null },
            { usageLimit: 0 }, // Preserve legacy unlimited promotions.
            { usageCount: { lt: tx.promoCode.fields.usageLimit } },
          ],
        },
        data: { usageCount: { increment: 1 } },
      });
      if (promoClaim.count !== 1) {
        throw new Error(ORDER_ERRORS.PROMO_USAGE_LIMIT_REACHED);
      }
    }

    // Lock stock before inserting OrderItems, which reference the same products.
    const purchasedVariants = await changeInventory(tx, cart.cartItems, true);
    const now = await databaseNow(tx);
    const order = await tx.order.create({
      data: {
        userId,
        paymentMethod,
        inventoryAllocationState: paymentMethod === "VNPAY" ? "RESERVED" : "COMMITTED",
        promotionAllocationState: promo ? "HELD" : "NONE",
        cartConsumptionState: "CONSUMED",
        createdAt: now,
        reservationExpiresAt: paymentMethod === "VNPAY" ? new Date(now.getTime() + 15 * 60 * 1000) : null,

        subtotalAmount,
        discountAmount,
        shippingFee,
        totalAmount,

        promoCodeId: promo?.id || null,
        promoCodeSnapshot,

        deliveryMethod: normalizedDeliveryMethod,

        shippingName: finalShippingName,
        shippingPhone: finalShippingPhone,
        shippingAddress: finalShippingAddress,

        contactMethod: cleanOptionalText(contactMethod),
        contactValue: cleanOptionalText(contactValue),
        note: cleanOptionalText(note, 1000),
      },
    });

    // 5. Create the Order Items
    for (const item of cart.cartItems) {
      await tx.orderItem.create({
        data: {
          orderId: order.id,
          productId: item.productId,
          quantity: item.quantity,
          productSizeId: item.productSizeId,
          size: purchasedVariants.get(item.productSizeId).size,
          colorName: purchasedVariants.get(item.productSizeId).colorName,
          price: getProductSalePrice(item.product),
        },
      });
    }

    // ============================================
    // PAYMENT METHOD BRANCHING
    // ============================================

    await tx.cartItem.deleteMany({where:{cartId:cart.id}});
    await auditLifecycle(tx, order, "ALLOCATION_ACQUIRED", userId);

    const cod = paymentMethod === "COD";
    await broadcastToStaffService(
      cod ? "New order received" : "New order awaiting VNPay payment",
      cod ? `Order #${order.id} (COD) is pending action.`
        : `Order #${order.id} is awaiting VNPay payment. Wait for verification before fulfillment.`,
      {
        type: "ORDER_CREATED",
        actionUrl: `/staff/orders?search=${order.id}`,
        entityType: "ORDER",
        entityId: order.id,
      },
      tx,
    );

    if (cod) {
      // C. Record Purchase Behavior
      for (const item of cart.cartItems) {
        await tx.userBehavior.create({
          data: {
            userId,
            productId: item.productId,
            actionType: "PURCHASE",
          },
        });
      }

      // Notify Customer
      await tx.notification.create({
        data: {
          userId,
          title: "Order Created",
          message: `Your COD order #${order.id} has been created successfully.`,
        },
      });
    } else {
      // Inventory is reserved and cart transferred; payment finalizes this allocation.
      await tx.notification.create({
        data: {
          userId,
          title: "Payment Required",
          message: `Order #${order.id} created. Please complete your payment.`,
        },
      });
    }

    const itemsCount = cart.cartItems.length;

    return orderMoneyForApi({
      ...lifecycleSummary(order, [], now),
      id: order.id,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,

      subtotalAmount: order.subtotalAmount,
      discountAmount: order.discountAmount,
      shippingFee: order.shippingFee,
      totalAmount: order.totalAmount,

      promoCodeId: order.promoCodeId,
      promoCodeSnapshot: order.promoCodeSnapshot,

      deliveryMethod: order.deliveryMethod,

      shippingName: order.shippingName,
      shippingPhone: order.shippingPhone,
      shippingAddress: order.shippingAddress,

      contactMethod: order.contactMethod,
      contactValue: order.contactValue,
      note: order.note,

      createdAt: order.createdAt,
      itemsCount,
    });
  }));
};

// ============================================================================
// MY ORDERS
// ============================================================================

// ============================================================================
// GET MY ORDERS
// ============================================================================
export const getMyOrdersService = async (userId) => {
  const orders = await prisma.order.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,

      subtotalAmount: true,
      discountAmount: true,
      shippingFee: true,
      totalAmount: true,

      status: true,
      paymentMethod: true,
      paymentStatus: true,

      promoCodeId: true,
      promoCodeSnapshot: true,

      deliveryMethod: true,
      shippingName: true,
      shippingPhone: true,
      shippingAddress: true,

      contactMethod: true,
      contactValue: true,
      note: true,

      createdAt: true,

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
  });

  return orders.map((order) => orderMoneyForApi ({
    id: order.id,

    subtotalAmount: order.subtotalAmount,
    discountAmount: order.discountAmount,
    shippingFee: order.shippingFee,
    totalAmount: order.totalAmount,

    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,

    promoCodeId: order.promoCodeId,
    promoCodeSnapshot: order.promoCodeSnapshot,

    deliveryMethod: order.deliveryMethod,
    shippingName: order.shippingName,
    shippingPhone: order.shippingPhone,
    shippingAddress: order.shippingAddress,

    contactMethod: order.contactMethod,
    contactValue: order.contactValue,
    note: order.note,

    createdAt: order.createdAt,
    itemsCount: order._count.orderItems,
    orderItems: order.orderItems,
  }));
};

// ============================================================================
// ORDER DETAIL
// ============================================================================

// ============================================================================
// GET ORDER BY ID
// ============================================================================
export const getOrderByIdService = async (orderId, userId, db = prisma) => {
  const order = await db.order.findFirst({
    where: {
      id: Number(orderId),
      userId,
    },
    include: {
      transactions: {where:{paymentMethod:"VNPAY",responseCode:"00"}},
      promoCode: true,

      orderItems: {
        include: {
          product: {
            include: {
              images: {
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  if (!order) {
    throw new Error(ORDER_ERRORS.ORDER_NOT_FOUND);
  }

  return orderMoneyForApi ({
    id: order.id,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    ...lifecycleSummary(order, order.transactions, await databaseNow(db)),
    transactionId: order.transactionId,
    paidAt: order.paidAt,

    subtotalAmount: order.subtotalAmount,
    discountAmount: order.discountAmount,
    shippingFee: order.shippingFee,
    totalAmount: order.totalAmount,

    promoCodeId: order.promoCodeId,
    promoCodeSnapshot: order.promoCodeSnapshot,
    promoCode: order.promoCode,

    deliveryMethod: order.deliveryMethod,

    shippingName: order.shippingName,
    shippingPhone: order.shippingPhone,
    shippingAddress: order.shippingAddress,

    contactMethod: order.contactMethod,
    contactValue: order.contactValue,
    note: order.note,

    createdAt: order.createdAt,
    updatedAt: order.updatedAt,

    items: order.orderItems.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.product.name,
      image: item.product.images?.[0]?.imageUrl || null,
      size: item.size,
      productSizeId: item.productSizeId,
      colorName: item.colorName,
      quantity: item.quantity,
      price: item.price,
      lineTotal: vndNumber(lineTotalVnd(item.price, Number(item.quantity))),
      product: item.product,
    })),
  });
};

// ============================================================================
// CANCEL ORDER
// ============================================================================


export const cancelOrderService = async (
  orderId,
  userId,
  db = prisma
) => {
  return retryTransaction(() => db.$transaction(async (tx) => {
    const id = Number(orderId);

    let order = await tx.order.findFirst({
      where: {
        id,
        userId,
      },
      include: {
        orderItems: true,
      },
    });

    if (!order) {
      throw new Error(ORDER_ERRORS.ORDER_NOT_FOUND);
    }

    if (order.status !== "PENDING") {
      throw new Error(ORDER_ERRORS.ORDER_NOT_CANCELLABLE);
    }

    order = await lockOrder(tx, id);
    if (order.userId !== userId) throw new Error(ORDER_ERRORS.ORDER_NOT_FOUND);
    if (order.status !== "PENDING") throw new Error(ORDER_ERRORS.ORDER_NOT_CANCELLABLE);
    await cancelAllocation(tx, order, "CUSTOMER", userId);

    // FIX 2: Read the already-cancelled order.
    // No second status update is necessary.
    const cancelledOrder = await tx.order.findUnique({
      where: {
        id: order.id,
      },
      select: {
        id: true,
        userId: true,
        status: true,
        updatedAt: true,
      },
    });

    // Create customer notification
    await tx.notification.create({
      data: {
        userId: cancelledOrder.userId,
        title: "Order Cancelled",
        message: `Your order #${cancelledOrder.id} has been cancelled.`,
        type: "ORDER_CANCELLED",
        actionUrl: `/orders/${cancelledOrder.id}`,
        entityType: "ORDER",
        entityId: cancelledOrder.id,
      },
    });

    // Notify staff
    
    await broadcastToStaffService(
      "Order cancelled",
      `Order #${cancelledOrder.id} has been cancelled by the customer.`,
      {
        type: "ORDER_CANCELLED",
        actionUrl: `/staff/orders?search=${cancelledOrder.id}`,
        entityType: "ORDER",
        entityId: cancelledOrder.id,
      },
      tx // Use the existing transaction client
    );


    return {
      id: cancelledOrder.id,
      status: cancelledOrder.status,
      updatedAt: cancelledOrder.updatedAt,
    };
  }));
};

