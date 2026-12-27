import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { matchesVnpayAmount, toVnpayAmount } from "../src/utils/vnd-money.js";
import { createPaymentUrl } from "../src/utils/vnpay.js";

test("VNPay multiplies exact whole VND amounts by 100", () => {
  assert.equal(toVnpayAmount(249000), 24900000);
  assert.equal(toVnpayAmount(new Prisma.Decimal("399000")), 39900000);
});

test("VNPay rejects invalid, fractional, zero, or too-large amounts", () => {
  for (const amount of [0, -1, 24.99, "24.99", NaN, Infinity, null]) {
    assert.throws(() => toVnpayAmount(amount), RangeError);
  }
  assert.throws(() => toVnpayAmount("90071992547410"), RangeError);
});

test("VNPay amount match rejects malformed and different values", () => {
  assert.equal(matchesVnpayAmount(249000, "24900000"), true);
  assert.equal(matchesVnpayAmount(249000, "24900001"), false);
  assert.equal(matchesVnpayAmount(249000, "2.49e7"), false);
  assert.equal(matchesVnpayAmount(249000, ["24900000"]), false);
});

test("VNPay payment URL contains the encoded exact amount", () => {
  const keys = ["VNP_TMNCODE", "VNP_HASHSECRET", "VNP_URL", "VNP_RETURN_URL"];
  const previous = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    process.env.VNP_TMNCODE = "DEMO";
    process.env.VNP_HASHSECRET = "test-secret-only";
    process.env.VNP_URL = "https://example.test/vnpay";
    process.env.VNP_RETURN_URL = "https://example.test/return";
    const url = new URL(createPaymentUrl({
      amount: new Prisma.Decimal("249000"),
      orderId: 123,
      ipAddr: "127.0.0.1",
      expiresAt: new Date("2026-11-24T10:15:00.000Z"),
    }));
    assert.equal(url.searchParams.get("vnp_Amount"), "24900000");
    assert.equal(url.searchParams.get("vnp_ExpireDate"), "20261124171500");
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
