import { discountLabels } from "../promotions/promotionPresentation";

export const maxPoints = 2_147_483_647;
export const rewardFields = {
  name: "Enter a reward name.",
  code: "Enter a reward code.",
  requiredPoints: "Enter a positive whole number of points.",
  discountType: "Select a supported discount type.",
  discountValue: "Check the value for the selected discount type.",
};

export function validateRewardDraft(draft) {
  const errors = {};
  if (!draft.name) errors.name = rewardFields.name;
  if (!draft.code) errors.code = rewardFields.code;
  if (!Number.isSafeInteger(draft.requiredPoints) || draft.requiredPoints <= 0 || draft.requiredPoints > maxPoints) {
    errors.requiredPoints = rewardFields.requiredPoints;
  }
  if (!Object.hasOwn(discountLabels, draft.discountType)) errors.discountType = rewardFields.discountType;
  if (draft.discountType === "PERCENT" && (
    !Number.isFinite(draft.discountValue) || draft.discountValue <= 0 || draft.discountValue > 100 ||
    !/^\d+(?:\.\d{1,6})?$/.test(String(draft.discountValue))
  )) {
    errors.discountValue = "Enter a percentage greater than 0 and up to 100, with up to six decimal places.";
  }
  if (draft.discountType === "FIXED_AMOUNT" && (
    !Number.isSafeInteger(draft.discountValue) || draft.discountValue <= 0
  )) {
    errors.discountValue = "Enter a positive whole-VND discount.";
  }
  return errors;
}

export const isConfiguredTier = (reward) => Number.isSafeInteger(reward.id) && reward.id > 0;

export function rewardStatus(reward) {
  return reward.isActive === true ? "enabled" : reward.isActive === false ? "disabled" : "unknown";
}

export const rewardStatuses = {
  enabled: "Enabled",
  disabled: "Disabled",
  unknown: "Unavailable",
};
