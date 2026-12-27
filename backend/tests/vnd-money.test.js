import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import {
  asVnd, discountVnd, finalTotalVnd, lineTotalVnd,
  salePriceVnd, vndNumber,
} from "../src/utils/vnd-money.js";

test("accepts whole VND from Prisma Decimal, number, or string", () => {
  assert.equal(vndNumber(new Prisma.Decimal("249000")), 249000);
  assert.equal(vndNumber("249000.00"), 249000);
  assert.equal(vndNumber(249000), 249000);
});

test("rejects fractional, negative and non-finite VND", () => {
  for (const value of [24.99, "24.99", -1, Infinity, NaN, null, undefined, "", false, 9007199254740992]) {
    assert.throws(() => asVnd(value), RangeError);
  }
});

test("uses discounted price only when positive and below base price", () => {
  assert.equal(vndNumber(salePriceVnd({price:359000, discountPrice:49000})),49000);
  assert.equal(vndNumber(salePriceVnd({price:249000, discountPrice:null})),249000);
  assert.equal(vndNumber(salePriceVnd({price:249000, discountPrice:0})),249000);
});

test("computes exact cart line amounts", () => {
  assert.equal(vndNumber(lineTotalVnd(249000, 3)), 747000);
  assert.throws(() => lineTotalVnd(249000, 0), RangeError);
});

test("rounds percentage promotions half-up in whole VND", () => {
  assert.equal(vndNumber(discountVnd(249005, "PERCENT", "10")),24901);
  assert.equal(vndNumber(discountVnd(5, "PERCENT", "10")),1);
  assert.equal(vndNumber(discountVnd(4, "PERCENT", "10")),0);
  assert.equal(vndNumber(discountVnd(249000, "PERCENT", "12.5")),31125);
});

test("caps fixed-value discounts at subtotal", () => {
  assert.equal(vndNumber(discountVnd(249000,"FIXED_AMOUNT",300000)),249000);
  assert.equal(vndNumber(discountVnd(249000,"FREE_SHIPPING",0)),0);
  assert.throws(() => discountVnd(249000,"FIXED_AMOUNT",49.5),RangeError);
  assert.throws(() => discountVnd(249000,"PERCENT",101),RangeError);
});

test("calculates nonnegative totals exactly", () => {
  const subtotal = lineTotalVnd(salePriceVnd({price:249000}),2);
  const discount = discountVnd(subtotal,"PERCENT",10);
  assert.equal(vndNumber(finalTotalVnd(subtotal,0,discount)),448200);
  assert.equal(vndNumber(finalTotalVnd(249000,0,300000)),0);
});
