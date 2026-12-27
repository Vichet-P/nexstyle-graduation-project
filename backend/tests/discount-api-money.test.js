import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";

import {
  discountValueForApi,
  promoMoneyForApi,
  rewardMoneyForApi,
} from "../src/utils/discount-api-money.js";
import { orderMoneyForApi } from "../src/utils/order-api-money.js";

const D = (value) => new Prisma.Decimal(value);

test("legacy FIXED promotion keeps numeric whole-VND fields", () => {
  const result = promoMoneyForApi({
    discountType: "FIXED",
    discountValue: D("30000"),
    minimumOrderAmount: D("100000"),
  });
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    discountType: "FIXED",
    discountValue: 30000,
    minimumOrderAmount: 100000,
  });
});

test("PERCENT promotion retains six-place numeric percentage", () => {
  const result = promoMoneyForApi({
    discountType: "PERCENTAGE",
    discountValue: D("12.345678"),
    minimumOrderAmount: D("0"),
  });
  assert.equal(result.discountValue, 12.345678);
  assert.equal(result.minimumOrderAmount, 0);
});

test("FREE_SHIPPING promotion preserves zero and missing fields", () => {
  assert.equal(discountValueForApi(D("0"), "FREE_SHIPPING"), 0);
  assert.deepEqual(promoMoneyForApi({ code: "FREE" }), { code: "FREE" });
});

test("reward value remains numeric for FIXED_AMOUNT and PERCENT", () => {
  assert.equal(
    rewardMoneyForApi({ discountType: "FIXED_AMOUNT", discountValue: D("30000") }).discountValue,
    30000
  );
  assert.equal(
    rewardMoneyForApi({ discountType: "PERCENT", discountValue: D("5.5") }).discountValue,
    5.5
  );
});

test("discount API conversion rejects fractional fixed VND", () => {
  assert.throws(
    () => discountValueForApi(D("30000.5"), "FIXED"),
    { message: "INVALID_VND_AMOUNT" }
  );
});

test("discount API conversion rejects unsafe amounts", () => {
  assert.throws(
    () => discountValueForApi(D("9007199254740992"), "FIXED"),
    { message: "INVALID_VND_AMOUNT" }
  );
});

test("staff order listing keeps numeric order totals", () => {
  const order = orderMoneyForApi({
    totalAmount: D("594000"),
    discountAmount: D("30000"),
    orderItems: undefined,
  });
  assert.equal(order.totalAmount, 594000);
  assert.equal(order.discountAmount, 30000);
});

test("staff order detail converts nested orderItems and product prices", () => {
  const result = orderMoneyForApi({
    subtotalAmount: D("624000"),
    totalAmount: D("594000"),
    orderItems: [{
      price: D("312000"),
      product: { price: D("390000") },
    }],
  });
  const item = result.orderItems[0];
  assert.equal(result.totalAmount, 594000);
  assert.equal(item.price, 312000);
  assert.equal(item.product.price, 390000);
  assert.equal("discountPrice" in item.product, false);
});
