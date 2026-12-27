import { businessTimeInput, serializeBusinessTime } from "../../../utils/businessTime";
import { orderMoney } from "../../../utils/orderPresentation";

export const discountLabels = {
  PERCENT: "Percentage",
  FIXED_AMOUNT: "Fixed amount",
  FREE_SHIPPING: "Free shipping",
};

export const promoStatuses = {
  ACTIVE: ["Active", "success"],
  UPCOMING: ["Upcoming", "info"],
  EXPIRED: ["Expired", "error"],
  DISABLED: ["Disabled", ""],
  USED: ["Usage limit reached", "warning"],
  UNKNOWN: ["Schedule unavailable", ""],
};

const maxVnd = Number.MAX_SAFE_INTEGER;
export const maxUsage = 2_147_483_647;

export function normalizeDiscountType(type) {
  if (type === "PERCENTAGE") return "PERCENT";
  if (type === "FIXED") return "FIXED_AMOUNT";
  return type;
}

export function usageLimit(promo) {
  return Number.isInteger(promo.usageLimit) && promo.usageLimit > 0 ? promo.usageLimit : null;
}

export function promoStatus(promo, now) {
  if (!promo.isActive) return "DISABLED";
  const starts = promo.startDate ? Date.parse(promo.startDate) : NaN;
  const ends = promo.endDate ? Date.parse(promo.endDate) : NaN;
  if (!Number.isFinite(starts) || !Number.isFinite(ends)) return "UNKNOWN";
  if (starts > now) return "UPCOMING";
  if (ends < now) return "EXPIRED";
  if (usageLimit(promo) && promo.usageCount >= promo.usageLimit) return "USED";
  return "ACTIVE";
}

export function discountValueLabel(promo) {
  const type = normalizeDiscountType(promo.discountType);
  if (type === "FREE_SHIPPING") return "Free shipping";
  if (type === "PERCENT" && promo.discountValue != null) return `${promo.discountValue}%`;
  if (type === "FIXED_AMOUNT") return orderMoney(promo.discountValue);
  return "Not recorded";
}

export function promoDraft(promo) {
  return {
    code: promo?.code ?? "",
    discountType: normalizeDiscountType(promo?.discountType) || "PERCENT",
    discountValue: promo?.discountValue ?? "",
    minimumOrderAmount: promo?.minimumOrderAmount ?? "",
    usageLimit: promo?.usageLimit ?? "",
    startDate: businessTimeInput(promo?.startDate),
    endDate: businessTimeInput(promo?.endDate),
    isActive: promo?.isActive ?? true,
  };
}

export const fieldMessages = {
  code: "Enter a promotion code.",
  discountType: "Choose a supported discount type.",
  discountValue: "Check the discount value for the selected type.",
  minimumOrderAmount: "Enter a nonnegative whole-VND amount.",
  usageLimit: "Enter a positive whole number or leave it blank.",
  startDate: "Enter a valid start date.",
  endDate: "Enter an end date after the start date.",
};

export function validatePromoDraft(form) {
  const errors = {};
  const discount = Number(form.discountValue);
  const minimum = Number(form.minimumOrderAmount);
  const limit = Number(form.usageLimit);

  if (!form.code.trim()) errors.code = fieldMessages.code;
  if (!Object.hasOwn(discountLabels, form.discountType)) errors.discountType = fieldMessages.discountType;
  if (form.discountType === "PERCENT" &&
      (!Number.isFinite(discount) || discount <= 0 || discount > 100 ||
        !/^\d+(?:\.\d{1,6})?$/.test(String(discount)))) {
    errors.discountValue = "Enter a percentage greater than 0 and up to 100, with up to six decimal places.";
  }
  if (form.discountType === "FIXED_AMOUNT" && (!Number.isSafeInteger(discount) || discount <= 0)) {
    errors.discountValue = "Enter a positive whole-VND discount.";
  }
  if (!Number.isSafeInteger(minimum) || minimum < 0 || minimum > maxVnd) {
    errors.minimumOrderAmount = fieldMessages.minimumOrderAmount;
  }
  if (form.usageLimit !== "" && (!Number.isSafeInteger(limit) || limit < 1 || limit > maxUsage)) {
    errors.usageLimit = fieldMessages.usageLimit;
  }
  if (!form.startDate || !serializeBusinessTime(form.startDate)) errors.startDate = fieldMessages.startDate;
  if (!form.endDate || !serializeBusinessTime(form.endDate)) errors.endDate = fieldMessages.endDate;
  return errors;
}

export function promoPayload(form, initial, promo) {
  // Keep the exact saved timestamp when an edit leaves that schedule field untouched.
  const scheduleValue = (field) => promo && form[field] === initial[field] ? promo[field] : serializeBusinessTime(form[field]);
  return {
    code: form.code.trim(),
    discountType: form.discountType,
    discountValue: form.discountType === "FREE_SHIPPING" ? 0 : Number(form.discountValue),
    minimumOrderAmount: Number(form.minimumOrderAmount || 0),
    usageLimit: form.usageLimit === "" ? null : Number(form.usageLimit),
    startDate: scheduleValue("startDate"),
    endDate: scheduleValue("endDate"),
    isActive: form.isActive,
  };
}
