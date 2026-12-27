
import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";

import {
  isValidVnd,
  isValidPercent,
} from "../src/utils/discount-input.js";

import { validatePromoInput } from "../src/utils/promo.validation.js";

import { productMoneyForApi } from "../src/utils/product-api-money.js";

test("accepts Prisma Decimal whole-VND inputs", () => {
  assert.equal(isValidVnd(new Prisma.Decimal("30000")), true);
  assert.equal(isValidVnd(new Prisma.Decimal("0"), true), true);
  assert.equal(isValidVnd(new Prisma.Decimal("12.5")), false);
});

test("accepts percentages with up to six decimal places", () => {
  assert.equal(isValidPercent("12.345678"), true);
  assert.equal(isValidPercent(new Prisma.Decimal("12.5")), true);
  assert.equal(isValidPercent("0.000001"), true);
  assert.equal(isValidPercent("100"), true);
});

test("rejects invalid percentage precision and ranges", () => {
  assert.equal(isValidPercent("12.3456789"), false);
  assert.equal(isValidPercent("0.0000001"), false);
  assert.equal(isValidPercent("101"), false);
  assert.equal(isValidPercent("0"), false);
  assert.equal(isValidPercent("abc"), false);
});

test("product API prices remain JSON numbers", () => {
  const product = productMoneyForApi({
    id: 18,
    name: "Test Product",
    price: new Prisma.Decimal("359000"),
    discountPrice: new Prisma.Decimal("49000"),
  });

  assert.equal(product.price, 359000);
  assert.equal(product.discountPrice, 49000);
  assert.equal(typeof product.price, "number");
  assert.equal(typeof product.discountPrice, "number");

  const json = JSON.parse(JSON.stringify(product));

  assert.equal(json.price, 359000);
  assert.equal(json.discountPrice, 49000);

  const regularProduct = productMoneyForApi({
    id: 19,
    price: new Prisma.Decimal("390000"),
    discountPrice: null,
  });

  assert.equal(regularProduct.discountPrice, null);

  const validation = validatePromoInput({
    code: "PRECISION6",
    discountType: "PERCENT",
    discountValue: new Prisma.Decimal("12.345678"),
    minimumOrderAmount: new Prisma.Decimal("0"),
    startDate: "2026-11-01",
    endDate: "2026-12-01",
  });

  assert.equal(validation.valid, true);
});
