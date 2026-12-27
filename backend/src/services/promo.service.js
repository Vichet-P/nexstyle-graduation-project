import prisma from "../config/prisma.js";
import { parseBusinessTimestamp } from "../utils/business-time.js";
import { assertRewardVoucherOwner, assertUnusedRewardCode } from "./reward-voucher-ownership.js";
import { broadcastNotificationService } from "./notification.service.js";
import { asVnd, discountVnd, vndNumber } from "../utils/vnd-money.js";
import { discountValueForApi, promoMoneyForApi } from "../utils/discount-api-money.js";
import {
  normalizeDiscountType,
  validatePromoInput,
} from "../utils/promo.validation.js";

const requireValidPromo = (data) => {
  const { valid, errors } = validatePromoInput(data);

  if (!valid) {
    const error = new Error("INVALID_PROMO_INPUT");
    error.errors = errors;
    throw error;
  }
};

const normalizeCode = (code) => code.trim().toUpperCase();

const normalizePromoPayload = (data) => {
  const discountType = normalizeDiscountType(data.discountType);

  return {
    code: data.code ? normalizeCode(data.code) : undefined,
    discountType: discountType || undefined,
    discountValue:
      discountType === "FREE_SHIPPING"
        ? 0
        : data.discountValue !== undefined
          ? Number(data.discountValue)
          : undefined,
    minimumOrderAmount:
      data.minimumOrderAmount !== undefined
        ? Number(data.minimumOrderAmount || 0)
        : undefined,
    usageLimit:
      data.usageLimit === null || data.usageLimit === ""
        ? null
        : data.usageLimit !== undefined
          ? Number(data.usageLimit)
          : undefined,
    startDate: data.startDate ? parseBusinessTimestamp(data.startDate) : undefined,
    endDate: data.endDate ? parseBusinessTimestamp(data.endDate) : undefined,
    isActive: data.isActive,
  };
};

const getPromoStatus = (promo) => {
  if (!promo) return "UNKNOWN";
  if (!promo.isActive) return "DISABLED";

  const now = new Date();

  if (promo.startDate && new Date(promo.startDate) > now) return "UPCOMING";
  if (promo.endDate && new Date(promo.endDate) < now) return "EXPIRED";
  if (promo.usageLimit && promo.usageCount >= promo.usageLimit) return "USED";

  return "ACTIVE";
};

const formatPromoBroadcastMessage = (promo) => {
  const discountType = normalizeDiscountType(promo.discountType);

  if (discountType === "FREE_SHIPPING") {
    return `Use code ${promo.code} for free shipping on eligible orders.`;
  }

  if (discountType === "PERCENT") {
    return `Use code ${promo.code} to get ${promo.discountValue}% off your order.`;
  }

  return `Use code ${promo.code} to save ${promo.discountValue} VND on your order.`;
};

// =================================================
// CREATE PROMO
// =================================================

export const createPromoService = async (data, db = prisma) => {
  requireValidPromo(data);

  const payload = normalizePromoPayload(data);

  try {
    return await db.$transaction(async tx => {
      const promo = await tx.promoCode.create({
        data: {
          code: payload.code,
          discountType: payload.discountType,
          discountValue: payload.discountValue,
          minimumOrderAmount: payload.minimumOrderAmount || 0,
          usageLimit: payload.usageLimit ?? null,
          usageCount: 0,
          startDate: payload.startDate,
          endDate: payload.endDate,
          isActive: payload.isActive ?? true,
        },
      });
      await assertUnusedRewardCode(tx, promo.code);
      return promoMoneyForApi(promo);
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error.code === "P2002") {
      throw new Error("PROMO_CODE_EXISTS");
    }

    throw error;
  }
};

// =================================================
// UPDATE PROMO
// =================================================


export const updatePromoService = async (promoId, data, db = prisma) => {
  const existing = await db.promoCode.findUnique({
    where: { id: Number(promoId) },
  });

  if (!existing) {
    throw new Error("PROMO_NOT_FOUND");
  }

  // Validate the final promotion, not just submitted fields.
  const merged = { ...existing, ...data };

  const effectiveType = normalizeDiscountType(
    merged.discountType
  );

  // Require a new discount value when changing types
  const typeChanged =
    data.discountType !== undefined &&
    effectiveType !==
      normalizeDiscountType(existing.discountType);

  if (
    typeChanged &&
    effectiveType !== "FREE_SHIPPING" &&
    data.discountValue === undefined
  ) {
    const error = new Error("INVALID_PROMO_INPUT");
    error.errors = {
      discountValue:
        "A new discount value is required when changing discount type.",
    };
    throw error;
  }

  if (effectiveType === "FREE_SHIPPING") {
    merged.discountValue = 0;
  }

  // Validate the complete updated promotion.
  requireValidPromo(merged);

  const payload = normalizePromoPayload(data);

  if (effectiveType === "FREE_SHIPPING") {
    payload.discountValue = 0;
  }

  const rename = payload.code !== undefined && payload.code !== existing.code;
  const update = client => client.promoCode.update({
    where: { id: existing.id, ...(rename ? { code: existing.code } : {}) },
    data: { ...payload, code: rename ? payload.code : undefined },
  });

  try {
    if (!rename) return promoMoneyForApi(await update(db));
    return await db.$transaction(async tx => {
      await assertUnusedRewardCode(tx, existing.code, "REWARD_VOUCHER_CODE_IMMUTABLE");
      const promo = await update(tx);
      await assertUnusedRewardCode(tx, promo.code);
      return promoMoneyForApi(promo);
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("PROMO_NOT_FOUND");
    }

    if (error.code === "P2002") {
      throw new Error("PROMO_CODE_EXISTS");
    }

    throw error;
  }
};


// =================================================
// DELETE PROMO
// =================================================

export const deletePromoService = async (promoId) => {
  try {
    await prisma.promoCode.delete({
      where: {
        id: Number(promoId),
      },
    });

    return true;
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("PROMO_NOT_FOUND");
    }

    throw error;
  }
};

// =================================================
// APPLY PROMO
// =================================================

export const applyPromoService = async (code, cartTotal, userId, db = prisma) => {
  const promo = await db.promoCode.findUnique({
    where: {
      code: normalizeCode(code),
    },
  });

  if (!promo) {
    throw new Error("PROMO_NOT_FOUND");
  }

  await assertRewardVoucherOwner(db, promo, userId);

  if (!promo.isActive) {
    throw new Error("PROMO_INACTIVE");
  }

  const now = new Date();

  if (now < promo.startDate) {
    throw new Error("PROMO_NOT_STARTED");
  }

  if (now > promo.endDate) {
    throw new Error("PROMO_EXPIRED");
  }

  if (promo.usageLimit && promo.usageCount >= promo.usageLimit) {
    throw new Error("PROMO_USAGE_LIMIT_REACHED");
  }

  const total = asVnd(cartTotal);

  if (total.lt(asVnd(promo.minimumOrderAmount ?? 0))) {
    throw new Error("PROMO_MINIMUM_ORDER_NOT_MET");
  }

  const discountType = normalizeDiscountType(promo.discountType);

  const discountAmount = discountVnd(total, discountType, promo.discountValue);

  return {
    promoId: promo.id,
    code: promo.code,
    discountType: promo.discountType,
    discountValue: discountValueForApi(promo.discountValue, promo.discountType),
    minimumOrderAmount: vndNumber(promo.minimumOrderAmount ?? 0),

    discountAmount: vndNumber(discountAmount),

    newTotal: vndNumber(total.sub(discountAmount)),
  };
};

// =================================================
// GET ALL PROMOS
// =================================================
export const getAllPromosService = async ({ publicOnly = false } = {}) => {
  const personal = publicOnly ? await prisma.rewardRedemption.findMany({
    distinct: ["promoCode"], select: { promoCode: true },
  }) : [];
  const promos = await prisma.promoCode.findMany({
    ...(personal.length ? { where: { code: { notIn: personal.map(row => row.promoCode) } } } : {}),
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,
      code: true,
      discountType: true,
      discountValue: true,
      minimumOrderAmount: true,
      usageLimit: true,
      usageCount: true,
      isActive: true,
      startDate: true,
      endDate: true,
      createdAt: true,
    },
  });

  return promos.map(promoMoneyForApi);
};

// =================================================
// GET PROMO DETAIL
// =================================================
export const getPromoDetailService = async (promoId) => {
  const promo = await prisma.promoCode.findUnique({
    where: {
      id: Number(promoId),
    },
    select: {
      id: true,
      code: true,
      discountType: true,
      discountValue: true,
      minimumOrderAmount: true,
      usageLimit: true,
      usageCount: true,
      isActive: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      updatedAt: true,

      _count: {
        select: {
          orders: true,
        },
      },
    },
  });

  if (!promo) {
    throw new Error("PROMO_NOT_FOUND");
  }

  return promoMoneyForApi(promo);
};

export const sendPromoToCustomersService = async (promoId) => {
  const promo = await prisma.promoCode.findUnique({
    where: {
      id: Number(promoId),
    },
  });

  if (!promo) {
    throw new Error("PROMO_NOT_FOUND");
  }

  if (getPromoStatus(promo) !== "ACTIVE") {
    throw new Error("PROMO_NOT_SENDABLE");
  }

  const result = await broadcastNotificationService(
    `Promo code ${promo.code}`,
    formatPromoBroadcastMessage(promo),
    {
      type: "GENERAL",
      actionUrl: "/sale",
      entityType: "PROMO",
      entityId: promo.id,
    },
  );

  return {
    promo: promoMoneyForApi(promo),
    notificationsSent: result.count || 0,
  };
};
