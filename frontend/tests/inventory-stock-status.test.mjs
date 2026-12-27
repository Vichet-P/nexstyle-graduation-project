import assert from "node:assert/strict";
import test from "node:test";
import { classifyStock, inStockRange, lowStockRange, sumStock } from "../src/utils/stockStatus.js";

test("product badges and size status filters use the same stock boundaries", () => {
  assert.deepEqual([0, 1, 5, 6, 9, 10].map(classifyStock),
    ["OUT_OF_STOCK", "LOW_STOCK", "LOW_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK"]);
  assert.equal(lowStockRange, "1–5 units");
  assert.equal(inStockRange, "6 or more units");
});

test("invalid stock stays unavailable in badges, filters and size totals", () => {
  for (const stock of [undefined, null, -1, 1.5, "", "5", false, NaN, Infinity]) {
    assert.equal(classifyStock(stock), "UNAVAILABLE");
    assert.equal(sumStock([{ stock: 5 }, { stock }]), null);
  }
  assert.equal(sumStock([{ stock: 0 }, { stock: 5 }, { stock: 6 }]), 11);
});
