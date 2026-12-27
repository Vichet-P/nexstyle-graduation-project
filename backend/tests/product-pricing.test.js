import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import {
  assertExistingDiscountFits,
  productDiscountPriceVnd,
  productPriceVnd,
} from "../src/utils/product-pricing.js";
import { validateProductInput } from "../src/utils/product.validation.js";

test("accepts positive whole-VND prices", () => {
  assert.equal(productPriceVnd("249000"), 249000);
  assert.equal(productPriceVnd(new Prisma.Decimal("599000")), 599000);
});

test("rejects invalid base prices", () => {
  for (const input of ["24.99", "", null, 0, -1, "abc", Infinity, true]) {
    assert.throws(() => productPriceVnd(input), /INVALID_PRODUCT_PRICE/);
  }
});

test("percentage discount uses exact whole-VND half-up rounding", () => {
  assert.equal(productDiscountPriceVnd(249000, {discountPercent: "10"}), 224100);
  assert.equal(productDiscountPriceVnd(199, {discountPercent: "12.5"}), 174);
  assert.equal(productDiscountPriceVnd(249000, {discountPercent: 0}), null);
});

test("fixed discount prices must be valid VND below base", () => {
  assert.equal(productDiscountPriceVnd(359000, {discountPrice: 49000}), 49000);
  assert.equal(productDiscountPriceVnd(249000, {discountPrice: null}), null);
  for (const sale of ["24.99", 0, -1, 249000, 300000, "abc"]) {
    assert.throws(() => productDiscountPriceVnd(249000, {discountPrice:sale}));
  }
});

test("invalid discount percent cannot create a zero-priced product", () => {
  for (const percent of [100, -10, "abc", 101, "99.99", "0.01"]) {
    const base = percent === "99.99" || percent === "0.01" ? 1 : 249000;
    assert.throws(() => productDiscountPriceVnd(base, {discountPercent:percent}));
  }
});

test("an existing sale discount remains valid after a base price update", () => {
  assert.doesNotThrow(() => assertExistingDiscountFits(249000, 49000));
  assert.throws(() => assertExistingDiscountFits(40000, 49000), /INVALID_DISCOUNT_PRICE/);
});

test("create validation rejects fractional prices and discount inputs", () => {
  const base = {name:"Demo shirt",description:"A demo shirt",stock:5,categoryId:2};
  assert.equal(validateProductInput({...base,price:"24.99"}).valid, false);
  assert.equal(validateProductInput({...base,price:249000,discountPrice:"24.99"}).valid,false);
  assert.equal(validateProductInput({...base,price:249000,discountPercent:"10",stock:5}).valid,true);
});

test("create validation rejects fractional and negative stock", () => {
  const base = {name:"Demo shirt",description:"A demo shirt",price:249000,categoryId:2};
  for (const stock of [1.2, -1, "abc", null]) {
    assert.equal(validateProductInput({...base,stock}).valid,false);
  }
});

test("create validation rejects incorrect field types", () => {
  const base = {name:"Demo shirt",description:"A demo shirt",price:249000,stock:0,categoryId:2};
  assert.equal(validateProductInput({...base,name:123}).valid,false);
  assert.equal(validateProductInput({...base,stock:false}).valid,false);
  assert.equal(validateProductInput({...base,categoryId:1.5}).valid,false);
});
