import assert from "node:assert/strict";
import test from "node:test";
import { applyPromoService } from "../src/services/promo.service.js";

const promo = {
  id: 1,
  code: "ISSUED-01",
  isActive: true,
  discountType: "FIXED_AMOUNT",
  discountValue: 30000,
  minimumOrderAmount: 0,
  usageCount: 0,
  usageLimit: 1,
  startDate: new Date("2026-01-01T00:00:00Z"),
  endDate: new Date("2090-01-01T00:00:00Z"),
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};
const claim = { userId: 7, createdAt: new Date("2026-01-01T00:00:00.002Z") };

function mock(claims, changes = {}) {
  return {
    promoCode: {
      async findUnique({ where }) {
        assert.equal(where.code, promo.code);
        return { ...promo, ...changes };
      },
    },
    rewardRedemption: {
      async findMany({ where, select, take }) {
        assert.deepEqual(where, { promoCode: promo.code });
        assert.deepEqual(select, { userId: true, createdAt: true });
        assert.equal(take, 2);
        return claims;
      },
    },
  };
}

test("matching redemption allows the owner and leaves an unlinked promotion public", async () => {
  assert.equal((await applyPromoService(promo.code, 100000, 7, mock([claim]))).newTotal, 70000);
  assert.equal((await applyPromoService(promo.code, 100000, 9, mock([]))).discountAmount, 30000);
});

test("a different, missing, ambiguous or older owner cannot apply a linked voucher", async () => {
  for (const [actor, claims] of [
    [9, [claim]],
    [undefined, [claim]],
    [7, [{ ...claim, userId: null }]],
    [7, [claim, { ...claim, userId: 9 }]],
    [7, [{ ...claim, createdAt: new Date("2025-12-31T23:59:59Z") }]],
  ]) {
    await assert.rejects(applyPromoService(promo.code, 100000, actor, mock(claims)), { message: "PROMO_NOT_FOUND" });
  }
});

test("a failed ownership lookup does not make a voucher public", async () => {
  const db = mock([]);
  db.rewardRedemption.findMany = async () => { throw new Error("Synthetic storage failure"); };
  await assert.rejects(applyPromoService(promo.code, 100000, 7, db), /Synthetic storage failure/);
});

test("ownership does not override expiry or exhausted usage", async () => {
  await assert.rejects(applyPromoService(promo.code, 100000, 7,
    mock([claim], { endDate: new Date("2026-01-02T00:00:00Z") })), /PROMO_EXPIRED/);
  await assert.rejects(applyPromoService(promo.code, 100000, 7,
    mock([claim], { usageCount: 1 })), /PROMO_USAGE_LIMIT_REACHED/);
});
