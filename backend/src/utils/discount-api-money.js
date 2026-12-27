import { Prisma } from "@prisma/client";
import { normalizeDiscountType } from "./promo.validation.js";
import { vndNumber } from "./vnd-money.js";

// API-only conversion: database calculations must remain Decimal-based.
export const discountValueForApi = (value, discountType) => {
  if (value == null) return value;

  const type = normalizeDiscountType(discountType);
  if (type === "FIXED_AMOUNT" || type === "FREE_SHIPPING") {
    return vndNumber(value);
  }

  const decimal = new Prisma.Decimal(value);
  if (
    !decimal.isFinite() ||
    decimal.isNegative() ||
    decimal.gt(Number.MAX_SAFE_INTEGER) ||
    (type === "PERCENT" && decimal.gt(100))
  ) {
    throw new RangeError("INVALID_DISCOUNT_VALUE");
  }

  // PERCENT is bounded by 100. A missing type is tolerated for partial mocks.
  return decimal.toNumber();
};

export const promoMoneyForApi = (promo) => {
  if (!promo) return promo;
  const result = { ...promo };

  if (result.discountValue != null) {
    result.discountValue = discountValueForApi(
      result.discountValue,
      result.discountType
    );
  }
  if (result.minimumOrderAmount != null) {
    result.minimumOrderAmount = vndNumber(result.minimumOrderAmount);
  }
  return result;
};

export const rewardMoneyForApi = (reward) => {
  if (!reward) return reward;
  return {
    ...reward,
    ...(reward.discountValue != null && {
      discountValue: discountValueForApi(
        reward.discountValue,
        reward.discountType
      ),
    }),
  };
};
