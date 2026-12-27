import {
  isValidVnd,
  isValidPercent,
  isPositiveSafeInteger,
} from "./discount-input.js";

import { parseBusinessTimestamp } from "./business-time.js";

const discountTypeAliases = {
  PERCENT: "PERCENT",
  PERCENTAGE: "PERCENT",
  FIXED_AMOUNT: "FIXED_AMOUNT",
  FIXED: "FIXED_AMOUNT",
  FREE_SHIPPING: "FREE_SHIPPING",
};

export const normalizeDiscountType = (type) => {
  return discountTypeAliases[String(type || "").trim().toUpperCase()] || "";
};


export const validatePromoInput = (data) => {
  const errors = {};

  if (typeof data.code !== "string" || !data.code.trim()) {
    errors.code = "Promo code is required.";
  }

  const type = normalizeDiscountType(data.discountType);

  if (!type) {
    errors.discountType =
      "Discount type must be PERCENT, FIXED_AMOUNT, or FREE_SHIPPING.";
  }

  if (type === "PERCENT" && !isValidPercent(data.discountValue)) {
    errors.discountValue =
      "Percentage discount must be greater than 0 and at most 100%.";
  }

  if (
    type === "FIXED_AMOUNT" &&
    !isValidVnd(data.discountValue)
  ) {
    errors.discountValue =
      "Fixed discount must be a positive whole-VND amount.";
  }

  if (
    data.minimumOrderAmount !== undefined &&
    !isValidVnd(data.minimumOrderAmount, true)
  ) {
    errors.minimumOrderAmount =
      "Minimum order amount must be nonnegative whole VND.";
  }

  if (
    data.usageLimit !== undefined &&
    data.usageLimit !== null &&
    data.usageLimit !== "" &&
    !isPositiveSafeInteger(data.usageLimit)
  ) {
    errors.usageLimit =
      "Usage limit must be a positive whole number.";
  }

  const starts = parseBusinessTimestamp(data.startDate);
  const ends = parseBusinessTimestamp(data.endDate);
  if (!starts) {
    errors.startDate = "Valid start date is required.";
  }

  if (!ends) {
    errors.endDate = "Valid end date is required.";
  }

  if (starts && ends && starts >= ends) {
    errors.endDate = "End date must be after start date.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};


export const validateApplyPromoInput = (code, cartTotal) => {
  const errors = {};

  if (typeof code !== "string" || !code.trim()) {
    errors.code = "Promo code is required.";
  }

  if (!isValidVnd(cartTotal)) {
    errors.cartTotal = "Valid whole-VND cart total is required.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};
