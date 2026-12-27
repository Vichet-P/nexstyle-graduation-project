import prisma from "../config/prisma.js";

import { asVnd, vndNumber } from "../utils/vnd-money.js";
import { rewardMoneyForApi } from "../utils/discount-api-money.js";
import {
  isValidVnd,
  isValidPercent,
  isPositiveSafeInteger,
} from "../utils/discount-input.js";

const POINT_RATE = 100000; // 100,000 VND = 1 point

const normalizeRewardCode = (code) => {
  return String(code || "").trim().toUpperCase();
};

const normalizeRewardDiscountType = (type) => {
  const value = String(type || "").trim().toUpperCase();

  if (value === "PERCENTAGE") return "PERCENT";
  if (value === "FIXED") return "FIXED_AMOUNT";

  return value || "FIXED_AMOUNT";
};

const validateRewardOption = (data) => {
  const errors = {};

  if (typeof data.name !== "string" || !data.name.trim()) {
    errors.name = "Reward name is required.";
  }

  if (typeof data.code !== "string" || !data.code.trim()) {
    errors.code = "Reward code is required.";
  }

  if (!isPositiveSafeInteger(data.requiredPoints)) {
    errors.requiredPoints =
      "Required points must be a positive whole number.";
  }

  const type = normalizeRewardDiscountType(data.discountType);

  if (!["PERCENT", "FIXED_AMOUNT", "FREE_SHIPPING"].includes(type)) {
    errors.discountType = "Invalid reward discount type.";
  }

  if (type === "PERCENT" && !isValidPercent(data.discountValue)) {
    errors.discountValue =
      "Percentage discount must be greater than 0 and at most 100%.";
  }

  if (type === "FIXED_AMOUNT" && !isValidVnd(data.discountValue)) {
    errors.discountValue =
      "Fixed reward discount must be positive whole VND.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};


export const calculateRewardPoints = (amount) => {
  const wholeAmount = vndNumber(asVnd(amount));

  return Number(
    BigInt(wholeAmount) / BigInt(POINT_RATE)
  );
};

export const awardPointsService = async (tx, userId, orderAmount) => {
  const pointsEarned = calculateRewardPoints(orderAmount);

  if (pointsEarned <= 0) {
    return 0;
  }

  await tx.user.update({
    where: {
      id: userId,
    },
    data: {
      points: {
        increment: pointsEarned,
      },
    },
  });

  await tx.notification.create({
    data: {
      userId,
      title: "Reward Points Earned",
      message: `You earned ${pointsEarned} reward points from your purchase.`,
    },
  });

  return pointsEarned;
};

export const getMyPointsService = async (userId) => {
  return prisma.user.findUnique({
    where: {
      id: Number(userId),
    },
    select: {
      id: true,
      name: true,
      points: true,
    },
  });
};

export const getRewardOptionsService = async ({ includeInactive = false } = {}) => {
  const rewards = await prisma.rewardOption.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [
      {
        requiredPoints: "asc",
      },
      {
        name: "asc",
      },
    ],
  });

  return rewards.map((reward) => ({
    ...rewardMoneyForApi(reward),
    points: reward.requiredPoints,
    description:
      reward.discountType === "PERCENT"
        ? `${reward.discountValue}% discount voucher`
        : reward.discountType === "FREE_SHIPPING"
          ? "Free shipping voucher"
          : `${reward.discountValue} VND discount voucher`,
  }));
};

export const getAdminRewardOptionsService = async () => {
  return getRewardOptionsService({ includeInactive: true });
};

export const createRewardOptionService = async (data) => {
  const { valid, errors } = validateRewardOption(data);

  if (!valid) {
    const error = new Error("INVALID_REWARD_OPTION");
    error.errors = errors;
    throw error;
  }

  try {
    return await prisma.rewardOption.create({
      data: {
        name: data.name.trim(),
        code: normalizeRewardCode(data.code),
        requiredPoints: Number(data.requiredPoints),
        discountType: normalizeRewardDiscountType(data.discountType),
        discountValue:
          normalizeRewardDiscountType(data.discountType) === "FREE_SHIPPING"
            ? 0
            : Number(data.discountValue),
        isActive: data.isActive ?? true,
      },
    }).then(rewardMoneyForApi);
  } catch (error) {
    if (error.code === "P2002") {
      throw new Error("REWARD_CODE_EXISTS");
    }

    throw error;
  }
};



export const updateRewardOptionService = async (id, data, db = prisma) => {
  const existing = await db.rewardOption.findUnique({
    where: { id: Number(id) },
  });

  if (!existing) {
    throw new Error("REWARD_NOT_FOUND");
  }

  const merged = { ...existing, ...data };

  const effectiveType = normalizeRewardDiscountType(
    merged.discountType
  );

  // Require a new value when changing discount type
  const typeChanged =
    data.discountType !== undefined &&
    effectiveType !==
      normalizeRewardDiscountType(existing.discountType);

  if (
    typeChanged &&
    effectiveType !== "FREE_SHIPPING" &&
    data.discountValue === undefined
  ) {
    const error = new Error("INVALID_REWARD_OPTION");
    error.errors = {
      discountValue:
        "A new discount value is required when changing discount type.",
    };
    throw error;
  }

  if (effectiveType === "FREE_SHIPPING") {
    merged.discountValue = 0;
  }

  const { valid, errors } = validateRewardOption(merged);

  if (!valid) {
    const error = new Error("INVALID_REWARD_OPTION");
    error.errors = errors;
    throw error;
  }

  // Only update the type when explicitly supplied
  const discountType =
    data.discountType !== undefined
      ? effectiveType
      : undefined;

  try {
    return await db.rewardOption.update({
      where: {
        id: Number(id),
      },
      data: {
        name:
          data.name !== undefined
            ? data.name.trim()
            : undefined,
        code:
          data.code !== undefined
            ? normalizeRewardCode(data.code)
            : undefined,
        requiredPoints:
          data.requiredPoints !== undefined
            ? Number(data.requiredPoints)
            : undefined,
        discountType,
        discountValue:
          effectiveType === "FREE_SHIPPING"
            ? 0
            : data.discountValue !== undefined
              ? Number(data.discountValue)
              : undefined,
        isActive: data.isActive,
      },
    }).then(rewardMoneyForApi);
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("REWARD_NOT_FOUND");
    }

    if (error.code === "P2002") {
      throw new Error("REWARD_CODE_EXISTS");
    }

    throw error;
  }
};



export const deleteRewardOptionService = async (id) => {
  try {
    await prisma.rewardOption.delete({
      where: {
        id: Number(id),
      },
    });

    return true;
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("REWARD_NOT_FOUND");
    }

    throw error;
  }
};
