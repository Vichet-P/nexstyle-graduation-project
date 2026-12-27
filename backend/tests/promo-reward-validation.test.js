
import test from "node:test";
import assert from "node:assert/strict";

import {
  validatePromoInput,
  validateApplyPromoInput,
} from "../src/utils/promo.validation.js";

import {
  isValidVnd,
  isValidPercent,
  isPositiveSafeInteger,
} from "../src/utils/discount-input.js";

import {
  calculateRewardPoints,
} from "../src/services/reward.service.js";

const validPromo = {
  code: "SAVE20",
  discountType: "FIXED_AMOUNT",
  discountValue: 20000,
  minimumOrderAmount: 100000,
  usageLimit: 10,
  startDate: "2026-12-01T00:00:00.000Z",
  endDate: "2027-01-01T00:00:00.000Z",
};

test("accepts valid whole-VND promotion", () => {
  assert.equal(validatePromoInput(validPromo).valid, true);
});

test("rejects fractional fixed discounts", () => {
  const result = validatePromoInput({
    ...validPromo,
    discountValue: 20000.5,
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.discountValue);
});

test("rejects fractional minimum order amounts", () => {
  const result = validatePromoInput({
    ...validPromo,
    minimumOrderAmount: 100000.5,
  });

  assert.equal(result.valid, false);
  assert.ok(result.errors.minimumOrderAmount);
});

test("accepts fractional percentage discounts", () => {
  const result = validatePromoInput({
    ...validPromo,
    discountType: "PERCENT",
    discountValue: 12.5,
  });

  assert.equal(result.valid, true);
});

test("rejects percentage discounts above 100", () => {
  const result = validatePromoInput({
    ...validPromo,
    discountType: "PERCENT",
    discountValue: 101,
  });

  assert.equal(result.valid, false);
});

test("rejects fractional usage limits", () => {
  const result = validatePromoInput({
    ...validPromo,
    usageLimit: 2.5,
  });

  assert.equal(result.valid, false);
});

test("allows free-shipping promotions", () => {
  const result = validatePromoInput({
    ...validPromo,
    discountType: "FREE_SHIPPING",
    discountValue: 0,
  });

  assert.equal(result.valid, true);
});

test("rejects fractional cart totals", () => {
  const result = validateApplyPromoInput("SAVE20", 250000.5);

  assert.equal(result.valid, false);
  assert.ok(result.errors.cartTotal);
});

test("validates whole-VND amounts", () => {
  assert.equal(isValidVnd(250000), true);
  assert.equal(isValidVnd(250000.5), false);
  assert.equal(isValidVnd(-1000), false);
  assert.equal(isValidVnd(0, true), true);
});

test("validates percentages and reward point counts", () => {
  assert.equal(isValidPercent(12.5), true);
  assert.equal(isValidPercent(101), false);
  assert.equal(isPositiveSafeInteger(10), true);
  assert.equal(isPositiveSafeInteger(2.5), false);
});

test("reward points preserve the existing VND rate", () => {
  assert.equal(calculateRewardPoints(0), 0);
  assert.equal(calculateRewardPoints(99999), 0);
  assert.equal(calculateRewardPoints(100000), 1);
  assert.equal(calculateRewardPoints(250000), 2);
});

test("reward points reject fractional VND", () => {
  assert.throws(() => calculateRewardPoints(100000.5));
});
