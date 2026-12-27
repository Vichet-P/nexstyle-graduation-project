import crypto from "crypto";
import prisma from "../config/prisma.js";
import { assertUnusedRewardCode } from "./reward-voucher-ownership.js";
import { retryTransaction } from "../utils/transaction-retry.js";
import { Prisma } from "@prisma/client";
import { discountValueForApi, promoMoneyForApi } from "../utils/discount-api-money.js";

// =================================================
// GENERATE VOUCHER CODE
// =================================================


export const generateCode = (discountValue) => {
  const random = crypto.randomBytes(3)
    .toString("hex")
    .toUpperCase();

  const thousands = new Prisma.Decimal(discountValue)
    .div(1000)
    .toString();

  return `SAVE${thousands}K-${random}`;
};


// =================================================
// GET VOUCHER STATUS
// =================================================

const getVoucherStatus = (promo) => {
  if (!promo) return "UNKNOWN";

  const now = new Date();

  if (!promo.isActive) return "INACTIVE";

  if (promo.endDate && now > promo.endDate) return "EXPIRED";

  if (promo.usageLimit && promo.usageCount >= promo.usageLimit) {
    return "USED";
  }

  return "ACTIVE";
};

// =================================================
// NORMALIZE REWARD CODE
// =================================================

const normalizeRewardCode = (code) =>
  String(code || "").trim().toUpperCase();

// =================================================
// REDEEM REWARD
// =================================================

export const redeemRewardService = async (
  userId,
  rewardCode,
  db = prisma
) => {
  const userIdNumber = Number(userId);
  const normalizedCode = normalizeRewardCode(rewardCode);
  if (!normalizedCode) throw new Error("INVALID_REWARD_TIER");

  return retryTransaction(() => db.$transaction(async (tx) => {
    // A locking read sees the current tier and orders this redemption against
    // admin updates/deletes of the same row until the voucher commits.
    const [tier] = await tx.$queryRaw`
      SELECT isActive, requiredPoints, discountType, discountValue
      FROM RewardOption WHERE code = ${normalizedCode} FOR UPDATE
    `;
    if (!tier?.isActive) throw new Error("INVALID_REWARD_TIER");

    const code = generateCode(tier.discountValue);
    const claimed = await tx.user.updateMany({
      where: {
        id: userIdNumber,
        points: { gte: tier.requiredPoints },
      },
      data: {
        points: {
          decrement: tier.requiredPoints,
        },
      },
    });

    if (claimed.count !== 1) {
      const user = await tx.user.findUnique({ where: { id: userIdNumber }, select: { id: true } });
      throw new Error(user ? "NOT_ENOUGH_POINTS" : "USER_NOT_FOUND");
    }

    const promo = await tx.promoCode.create({
      data: {
        code,
        discountType: tier.discountType,
        discountValue: tier.discountValue,
        minimumOrderAmount: 0,
        usageLimit: 1,
        usageCount: 0,
        startDate: new Date(),
        endDate: new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000
        ),
        isActive: true,
      },
    });

    await assertUnusedRewardCode(tx, promo.code);
    const redemption = await tx.rewardRedemption.create({
      data: {
        userId: userIdNumber,
        pointsUsed: tier.requiredPoints,
        promoCode: promo.code,
        discountValue: tier.discountValue,
      },
    });

    await tx.notification.create({
      data: {
        userId: userIdNumber,
        title: "Reward Redeemed",
        message: `You redeemed ${tier.requiredPoints} points and received voucher ${promo.code}`,
      },
    });

    const discountValue = discountValueForApi(
      redemption.discountValue,
      promo.discountType
    );

    return {
      redemption: { ...redemption, discountValue },
      promo: promoMoneyForApi(promo),
      voucher: {
        id: redemption.id,
        code: promo.code,
        pointsUsed: redemption.pointsUsed,
        discountValue,
        discountType: promo.discountType,
        usageLimit: promo.usageLimit,
        usageCount: promo.usageCount,
        startDate: promo.startDate,
        endDate: promo.endDate,
        isActive: promo.isActive,
        status: getVoucherStatus(promo),
        createdAt: redemption.createdAt,
      },
    };
  }));
};

// =================================================
// GET MY REWARD VOUCHERS
// =================================================

export const getMyRewardVouchersService = async (userId) => {
  const redemptions = await prisma.rewardRedemption.findMany({
    where: {
      userId: Number(userId),
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (redemptions.length === 0) {
    return [];
  }

  const promoCodes = redemptions.map(
    (redemption) => redemption.promoCode
  );

  const promos = await prisma.promoCode.findMany({
    where: {
      code: {
        in: promoCodes,
      },
    },
  });

  const promoMap = new Map(
    promos.map((promo) => [promo.code, promo])
  );

  return redemptions.map((redemption) => {
    const promo = promoMap.get(redemption.promoCode);

    return {
      id: redemption.id,
      code: redemption.promoCode,
      pointsUsed: redemption.pointsUsed,
      discountValue: discountValueForApi(
        redemption.discountValue,
        promo?.discountType || "FIXED"
      ),

      discountType: promo?.discountType || "FIXED",
      usageLimit: promo?.usageLimit || 1,
      usageCount: promo?.usageCount || 0,
      startDate: promo?.startDate || null,
      endDate: promo?.endDate || null,
      isActive: promo?.isActive ?? false,

      status: getVoucherStatus(promo),
      createdAt: redemption.createdAt,
    };
  });
};
