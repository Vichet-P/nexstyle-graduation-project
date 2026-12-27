import test from "node:test";
import assert from "node:assert/strict";
import express from "express";

import promoRoutes from "../src/routes/promo.routes.js";
import rewardRoutes from "../src/routes/reward.route.js";
import { createPromo } from "../src/controllers/promo.controller.js";
import { createRewardOption } from "../src/controllers/reward.controller.js";

// Isolated Express app: never starts the production server.
const app = express();
app.use(express.json());

// Mount the real routers to test their authentication middleware.
app.use("/promos", promoRoutes);
app.use("/rewards", rewardRoutes);

// Validation-only routes for controller testing.
// These exist ONLY in this test application, not in src/app.js.
// All requests below contain invalid inputs and must be rejected
// before reaching database writes.
app.post("/input-check/promos", createPromo);
app.post("/input-check/rewards", createRewardOption);

const sendRequest = async (t, method, path, body = {}) => {
  const server = app.listen(0);

  t.after(
    () =>
      new Promise((resolve, reject) => {
        server.close((error) =>
          error ? reject(error) : resolve()
        );
      })
  );

  await new Promise((resolve) => {
    server.once("listening", resolve);
  });

  const { port } = server.address();

  return fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};

// Authentication tests: should stop before database operations.
const protectedEndpoints = [
  ["POST", "/promos"],
  ["PUT", "/promos/1"],
  ["POST", "/rewards/admin"],
  ["PUT", "/rewards/admin/1"],
];

for (const [method, path] of protectedEndpoints) {
  test(`${method} ${path} rejects anonymous requests`, async (t) => {
    const response = await sendRequest(t, method, path);
    assert.equal(response.status, 401);
  });
}

const validPromo = {
  code: "TEST_PROMO_NOT_SAVED",
  discountType: "FIXED_AMOUNT",
  discountValue: 20000,
  minimumOrderAmount: 100000,
  usageLimit: 10,
  startDate: "2026-12-01T00:00:00.000Z",
  endDate: "2027-01-01T00:00:00.000Z",
};

test("promo HTTP rejects fractional fixed VND", async (t) => {
  const response = await sendRequest(
    t,
    "POST",
    "/input-check/promos",
    { ...validPromo, discountValue: 20000.5 }
  );

  assert.equal(response.status, 422);

  const body = await response.json();
  assert.ok(body.errors?.discountValue);
});

test("promo HTTP rejects fractional minimum VND", async (t) => {
  const response = await sendRequest(
    t,
    "POST",
    "/input-check/promos",
    { ...validPromo, minimumOrderAmount: 100000.5 }
  );

  assert.equal(response.status, 422);

  const body = await response.json();
  assert.ok(body.errors?.minimumOrderAmount);
});

test("promo HTTP rejects percentages above 100", async (t) => {
  const response = await sendRequest(
    t,
    "POST",
    "/input-check/promos",
    {
      ...validPromo,
      discountType: "PERCENT",
      discountValue: 101,
    }
  );

  assert.equal(response.status, 422);
});

const validReward = {
  name: "Test Reward",
  code: "TEST_REWARD_NOT_SAVED",
  requiredPoints: 5,
  discountType: "FIXED_AMOUNT",
  discountValue: 20000,
};

test("reward HTTP rejects fractional fixed VND", async (t) => {
  const response = await sendRequest(
    t,
    "POST",
    "/input-check/rewards",
    { ...validReward, discountValue: 20000.5 }
  );

  assert.ok([400, 422].includes(response.status));
});

test("reward HTTP rejects fractional required points", async (t) => {
  const response = await sendRequest(
    t,
    "POST",
    "/input-check/rewards",
    { ...validReward, requiredPoints: 2.5 }
  );

  assert.ok([400, 422].includes(response.status));
});

test("reward HTTP rejects percentages above 100", async (t) => {
  const response = await sendRequest(
    t,
    "POST",
    "/input-check/rewards",
    {
      ...validReward,
      discountType: "PERCENT",
      discountValue: 101,
    }
  );

  assert.ok([400, 422].includes(response.status));
});
