import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";

import {
  orderMoneyForApi,
} from "../src/utils/order-api-money.js";

const D = (value) => new Prisma.Decimal(value);

test("order amounts remain JSON numbers", () => {
  const result = orderMoneyForApi({
    id: 26,
    subtotalAmount: D("624000"),
    discountAmount: D("30000"),
    shippingFee: D("0"),
    totalAmount: D("594000"),
  });

  const json = JSON.parse(JSON.stringify(result));

  assert.equal(json.subtotalAmount, 624000);
  assert.equal(json.discountAmount, 30000);
  assert.equal(json.shippingFee, 0);
  assert.equal(json.totalAmount, 594000);
  assert.equal(typeof json.totalAmount, "number");
});

test("nested order items and products use numeric VND", () => {
  const result = orderMoneyForApi({
    items: [{
      price: D("312000"),
      lineTotal: D("624000"),
      product: {
        id: 19,
        price: D("390000"),
        discountPrice: D("312000"),
      },
    }],
  });

  assert.equal(result.items[0].price, 312000);
  assert.equal(result.items[0].lineTotal, 624000);
  assert.equal(result.items[0].product.price, 390000);
  assert.equal(
    result.items[0].product.discountPrice,
    312000
  );
});

test("linked promotion values preserve numeric shape", () => {
  const result = orderMoneyForApi({
    promoCode: {
      discountType: "PERCENTAGE",
      discountValue: D("12.345678"),
      minimumOrderAmount: D("100000"),
    },
  });

  assert.equal(result.promoCode.discountValue, 12.345678);
  assert.equal(result.promoCode.minimumOrderAmount, 100000);
});

test("formatter rejects fractional whole-VND amounts", () => {
  assert.throws(
    () => orderMoneyForApi({ totalAmount: D("594000.5") }),
    { message: "INVALID_VND_AMOUNT" }
  );
});
