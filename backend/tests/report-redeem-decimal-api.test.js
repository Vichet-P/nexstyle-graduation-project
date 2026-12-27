import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";

import {
  getReportDataService,
} from "../src/services/report.service.js";

import {
  generateCode,
} from "../src/services/redeem.service.js";

const D = (value) => new Prisma.Decimal(value);

test("inventory report returns numeric Decimal prices", async () => {
  const db = {
    product: {
      findMany: async () => [{
        id: 18,
        name: "Test Product",
        category: { name: "Clothing" },
        price: D("279000"),
        stock: 12,
      }],
    },
  };

  const rows = await getReportDataService(
    "inventory",
    {},
    db
  );

  assert.equal(rows.length, 1);
  assert.equal(rows[0].Price, 279000);
  assert.equal(typeof rows[0].Price, "number");

  const json = JSON.parse(JSON.stringify(rows));

  assert.equal(json[0].Price, 279000);
});

test("inventory report rejects fractional VND", async () => {
  const db = {
    product: {
      findMany: async () => [{
        id: 19,
        name: "Invalid Product",
        category: null,
        price: D("279000.5"),
        stock: 5,
      }],
    },
  };

  await assert.rejects(
    getReportDataService("inventory", {}, db),
    { message: "INVALID_VND_AMOUNT" }
  );
});

test("Decimal reward retains SAVE30K voucher format", () => {
  const code = generateCode(D("30000"));

  assert.match(
    code,
    /^SAVE30K-[0-9A-F]{6}$/
  );

  const otherCode = generateCode(D("25000"));

  assert.match(
    otherCode,
    /^SAVE25K-[0-9A-F]{6}$/
  );
});
