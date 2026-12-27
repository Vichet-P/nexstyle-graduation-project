
import test from "node:test";
import assert from "node:assert/strict";

import {
  updateRewardOptionService,
} from "../src/services/reward.service.js";

import {
  updatePromoService,
} from "../src/services/promo.service.js";

const reward = {
  id: 1,
  name: "Gold Reward",
  code: "GOLD",
  requiredPoints: 5,
  discountType: "FIXED_AMOUNT",
  discountValue: 20000,
  isActive: true,
};

const promo = {
  id: 1,
  code: "SAVE20",
  discountType: "FIXED_AMOUNT",
  discountValue: 20000,
  minimumOrderAmount: 100000,
  usageLimit: 10,
  startDate: new Date("2026-12-01T00:00:00Z"),
  endDate: new Date("2027-01-01T00:00:00Z"),
  isActive: true,
};

const mockDb = (model, existing) => {
  const writes = [];

  return {
    writes,
    [model]: {
      findUnique: async () => existing,
      update: async (args) => {
        writes.push(args);
        return { ...existing, ...args.data };
      },
    },
  };
};

test("reward partial name update succeeds", async () => {
  const db = mockDb("rewardOption", reward);

  const result = await updateRewardOptionService(
    1,
    { name: "Updated Reward" },
    db
  );

  assert.equal(result.name, "Updated Reward");
  assert.equal(db.writes.length, 1);
  assert.equal(db.writes[0].data.discountType, undefined);
});

test("reward switching to free shipping stores zero", async () => {
  const db = mockDb("rewardOption", reward);

  await updateRewardOptionService(
    1,
    { discountType: "FREE_SHIPPING" },
    db
  );

  assert.equal(db.writes[0].data.discountValue, 0);
});

test("reward rejects fractional fixed discounts before writing", async () => {
  const db = mockDb("rewardOption", reward);

  await assert.rejects(
    () => updateRewardOptionService(
      1,
      { discountValue: 20000.5 },
      db
    ),
    { message: "INVALID_REWARD_OPTION" }
  );

  assert.equal(db.writes.length, 0);
});

test("reward type change requires a new discount value", async () => {
  const db = mockDb("rewardOption", reward);

  await assert.rejects(
    () => updateRewardOptionService(
      1,
      { discountType: "PERCENT" },
      db
    ),
    { message: "INVALID_REWARD_OPTION" }
  );

  assert.equal(db.writes.length, 0);
});

test("promo partial code update succeeds", async () => {
  const db = mockDb("promoCode", promo);
  db.rewardRedemption = { findFirst: async () => null };
  db.$transaction = async operation => operation(db);

  await updatePromoService(
    1,
    { code: "NEWCODE" },
    db
  );

  assert.equal(db.writes[0].data.code, "NEWCODE");
});

test("promo switching to free shipping stores zero", async () => {
  const db = mockDb("promoCode", promo);

  await updatePromoService(
    1,
    { discountType: "FREE_SHIPPING" },
    db
  );

  assert.equal(db.writes[0].data.discountValue, 0);
});

test("promo rejects fractional minimum order amounts", async () => {
  const db = mockDb("promoCode", promo);

  await assert.rejects(
    () => updatePromoService(
      1,
      { minimumOrderAmount: 100000.5 },
      db
    ),
    { message: "INVALID_PROMO_INPUT" }
  );

  assert.equal(db.writes.length, 0);
});

test("promo type change requires a new discount value", async () => {
  const db = mockDb("promoCode", promo);

  await assert.rejects(
    () => updatePromoService(
      1,
      { discountType: "PERCENT" },
      db
    ),
    { message: "INVALID_PROMO_INPUT" }
  );

  assert.equal(db.writes.length, 0);
});

test("promo accepts a fractional percentage", async () => {
  const db = mockDb("promoCode", promo);

  await updatePromoService(
    1,
    {
      discountType: "PERCENT",
      discountValue: 12.5,
    },
    db
  );

  assert.equal(db.writes[0].data.discountType, "PERCENT");
  assert.equal(db.writes[0].data.discountValue, 12.5);
});
