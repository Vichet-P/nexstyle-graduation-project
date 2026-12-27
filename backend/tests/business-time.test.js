import assert from "node:assert/strict";
import test from "node:test";
import { businessDateKey, businessPeriod, parseBusinessTimestamp } from "../src/utils/business-time.js";
import { buildDailyRevenueSeries, getRevenueTrendsService } from "../src/services/dashboard.service.js";
import { getReportDataService } from "../src/services/report.service.js";

const instant = text => new Date(text);
const now = instant("2027-01-03T17:05:00Z");
const bounds = range => Object.values(range).map(date => date.toISOString());

test("Vietnam business midnight, Monday week, month and year are half-open", () => {
  assert.equal(businessDateKey(instant("2026-12-31T16:59:59.999Z")), "2026-12-31");
  assert.equal(businessDateKey(instant("2026-12-31T17:00:00Z")), "2027-01-01");
  assert.deepEqual(bounds(businessPeriod("today", now)), ["2027-01-03T17:00:00.000Z", "2027-01-04T17:00:00.000Z"]);
  assert.deepEqual(bounds(businessPeriod("week", now)), ["2027-01-03T17:00:00.000Z", "2027-01-10T17:00:00.000Z"]);
  assert.deepEqual(bounds(businessPeriod("month", now)), ["2026-12-31T17:00:00.000Z", "2027-01-31T17:00:00.000Z"]);
  assert.deepEqual(bounds(businessPeriod("year", now)), ["2026-12-31T17:00:00.000Z", "2027-12-31T17:00:00.000Z"]);
});

test("schedule input interprets Vietnam wall time and preserves explicit offset instants", () => {
  const expected = "2026-12-31T17:00:00.123Z";
  for (const value of ["2027-01-01T00:00:00.123", "2027-01-01T00:00:00.123+07:00", expected]) {
    assert.equal(parseBusinessTimestamp(value).toISOString(), expected);
  }
  assert.equal(parseBusinessTimestamp("2027-01-01").toISOString(), "2026-12-31T17:00:00.000Z");
  assert.equal(parseBusinessTimestamp("2027-02-29T08:00"), null);
  assert.equal(parseBusinessTimestamp("2027-01-01T24:00"), null);
});

test("Dashboard calendar days and Reports elapsed windows use Vietnam dates", async () => {
  const orders = [
    { createdAt: instant("2027-01-03T16:59:59.999Z"), totalAmount: 20 },
    { createdAt: instant("2027-01-03T17:00:00Z"), totalAmount: 30 },
  ];
  const queries = [];
  const db = { order: { findMany: async ({ where }) => { queries.push(where); return orders; } } };
  assert.deepEqual(await buildDailyRevenueSeries(2, db, now), [
    { label: "01-03", revenue: 20 }, { label: "01-04", revenue: 30 },
  ]);
  assert.deepEqual(bounds(queries[0].createdAt), ["2027-01-02T17:00:00.000Z", "2027-01-04T17:00:00.000Z"]);
  const report = await getRevenueTrendsService(db, now);
  assert.deepEqual(report.charts.last7Days, { "2027-01-03": 20, "2027-01-04": 30 });
  assert.deepEqual(bounds(queries[1].createdAt), ["2026-12-04T17:05:00.000Z", "2027-01-03T17:05:00.000Z"]);
  assert.ok(queries.every(query => query.paymentStatus === "PAID"));
});

test("export uses the same business day in its predicate and output", async () => {
  const db = { order: { findMany: async ({ where }) => {
    assert.deepEqual(where, { paymentStatus: "PAID", createdAt: businessPeriod("today", now) });
    return [{ id: 1, createdAt: instant("2027-01-03T17:00:00Z"), totalAmount: 30,
      paymentMethod: "COD", user: { name: "Synthetic customer" } }];
  } } };
  const [row, total] = await getReportDataService("sales", { period: "today", now }, db);
  assert.equal(row.Date, "2027-01-04");
  assert.equal(total.Total_VND, 30);
});
