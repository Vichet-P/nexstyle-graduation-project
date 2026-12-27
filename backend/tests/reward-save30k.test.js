import test from "node:test";
import assert from "node:assert/strict";

import { REWARD_TIERS } from "../src/constants/reward.constants.js";
import { redeemRewardService } from "../src/services/redeem.service.js";
import {
  asVnd,
  discountVnd,
  vndNumber,
} from "../src/utils/vnd-money.js";

test("SAVE30K costs 20 points and gives 30000 VND", () => {
  assert.deepEqual(REWARD_TIERS.SAVE30K, {
    points: 20,
    discountValue: 30000,
    description: "30,000 VND Discount",
  });
});

test("FREESHIP is absent from the legacy definitions", () => {
  assert.equal(REWARD_TIERS.FREESHIP, undefined);
});

test("SAVE30K discount is capped at order subtotal", () => {
  assert.equal(
    vndNumber(discountVnd(asVnd(100000), "FIXED_AMOUNT", 30000)),
    30000
  );

  assert.equal(
    vndNumber(discountVnd(asVnd(20000), "FIXED_AMOUNT", 30000)),
    20000
  );
});

test("redeeming SAVE30K creates a fixed voucher and deducts 20 points", async () => {
  const writes = {};

  const tx = {
    $queryRaw: async (query, code) => {
      assert.match(query.join("?"), /FROM RewardOption WHERE code = \? FOR UPDATE/);
      assert.equal(code, "SAVE30K");
      return [{ requiredPoints: 20, discountType: "FIXED_AMOUNT", discountValue: 30000, isActive: true }];
    },
    user: {
      updateMany: async (args) => {
        writes.points = args.data.points.decrement;
        writes.pointsPredicate = args.where;
        return { count: 1 };
      },
    },
    promoCode: {
      create: async ({ data }) => {
        writes.promo = data;
        return { id: 10, usageCount: 0, ...data };
      },
    },
    rewardRedemption: {
      findFirst: async () => null,
      create: async ({ data }) => {
        writes.redemption = data;
        return {
          id: 20,
          ...data,
          createdAt: new Date(),
        };
      },
    },
    notification: {
      create: async () => ({}),
    },
  };

  const db = {
    $transaction: async (callback) => callback(tx),
  };

  const result = await redeemRewardService(7, "SAVE30K", db);

  assert.equal(writes.points, 20);
  assert.deepEqual(writes.pointsPredicate, { id: 7, points: { gte: 20 } });
  assert.equal(writes.promo.discountType, "FIXED_AMOUNT");
  assert.equal(writes.promo.discountValue, 30000);
  assert.equal(writes.promo.usageLimit, 1);
  assert.equal(writes.redemption.pointsUsed, 20);
  assert.equal(writes.redemption.discountValue, 30000);
  assert.match(result.voucher.code, /^SAVE30K-[0-9A-F]{6}$/);
});
