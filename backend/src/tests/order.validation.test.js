
import test from "node:test";
import assert from "node:assert/strict";

import {
  createOrder,
} from "../controllers/order.controller.js";

const cases = [
  {
    name: "Order rejects missing payment method",
    body: {},
    message: "Payment method is required.",
  },
  {
    name: "Order rejects invalid payment method",
    body: {
      paymentMethod: "INVALID",
    },
    message: "Invalid payment method.",
  },
  {
    name: "Order rejects invalid delivery method",
    body: {
      paymentMethod: "COD",
      deliveryMethod: "INVALID",
    },
    message: "Invalid delivery method.",
  },
  {
    name: "Order rejects invalid contact method",
    body: {
      paymentMethod: "COD",
      contactMethod: "INVALID",
    },
    message: "Invalid contact method.",
  },
];

for (const { name, body, message } of cases) {
  test(name, async () => {
    const req = {
      user: { id: 11 },
      body,
    };

    const res = {
      statusCode: 200,
      body: null,

      status(code) {
        this.statusCode = code;
        return this;
      },

      json(data) {
        this.body = data;
        return this;
      },
    };

    await createOrder(req, res);

    assert.equal(res.statusCode, 400);

    assert.deepEqual(res.body, {
      success: false,
      message,
    });
  });
}
