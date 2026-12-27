
import test from "node:test";
import assert from "node:assert/strict";

import { validateCartInput } from "../utils/cart.validation.js";
import { updateCartItemService } from "../services/cart.service.js";

test("Add-to-cart rejects invalid quantities", () => {
  const invalidQuantities = [
    0,
    -1,
    1.5,
    "abc",
  ];

  for (const quantity of invalidQuantities) {
    const result = validateCartInput({
      productId: 1,
      size: "M",
      quantity,
    });

    assert.equal(
      result.valid,
      false,
      `Expected ${JSON.stringify(quantity)} to be invalid`
    );

    assert.ok(result.errors.quantity);
  }
});

test("Cart update rejects invalid quantities", async () => {
  const invalidQuantities = [
    0,
    -1,
    1.5,
    "abc",
    true,
    null,
  ];

  for (const quantity of invalidQuantities) {
    await assert.rejects(
      updateCartItemService(-1, quantity, -1),
      { message: "INVALID_QUANTITY" }
    );
  }
});


test("Add-to-cart rejects coerced quantities", () => {
  const invalidQuantities = [
    true,
    "1e2",
    "0x10",
    "01",
  ];

  for (const quantity of invalidQuantities) {
    const result = validateCartInput({
      productId: 1,
      size: "M",
      quantity,
    });

    assert.equal(result.valid, false);
    assert.ok(result.errors.quantity);
  }
});

test("Add-to-cart rejects invalid product IDs", () => {
  const invalidProductIds = [
    true,
    -1,
    0,
    "1e2",
    "abc",
    Number.MAX_SAFE_INTEGER + 1,
  ];

  for (const productId of invalidProductIds) {
    const result = validateCartInput({
      productId,
      size: "M",
      quantity: 2,
    });

    assert.equal(result.valid, false);
    assert.ok(result.errors.productId);
  }
});
