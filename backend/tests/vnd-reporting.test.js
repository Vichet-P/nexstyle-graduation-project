import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { getCartService } from "../src/services/cart.service.js";
import { buildDailyRevenueSeries, getRevenueTrendsService, getSalesByCategoryService } from "../src/services/dashboard.service.js";
import { getReportDataService } from "../src/services/report.service.js";
import { addVnd, vndNumber } from "../src/utils/vnd-money.js";

const dayAgo = (days) => {
  const day = new Date();
  day.setDate(day.getDate() - days);
  day.setHours(12, 0, 0, 0);
  return day;
};
const dayKey = (date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(date);

test("adds VND exactly and rejects totals outside the API safe-integer range", () => {
  assert.equal(vndNumber(addVnd("9007199254730000", "9000")), 9007199254739000);
  assert.equal(vndNumber(addVnd(new Prisma.Decimal("49000"), 249000)), 298000);
  assert.throws(() => addVnd(Number.MAX_SAFE_INTEGER, 1), RangeError);
  assert.throws(() => addVnd(249000, 0.5), RangeError);
});

test("empty carts keep the existing numeric API shape", async () => {
  const db = { cart: { findUnique: async () => null } };
  assert.deepEqual(await getCartService(3, db), { items: [], subtotal: 0, totalItems: 0 });
});

test("cart item prices, discounted line totals and subtotal are whole-VND numbers", async () => {
  const db = { cart: { findUnique: async () => ({ cartItems: [
    {
      id: 10, productId: 18, size: "M", quantity: 3,
      product: { name: "Shirt", price: new Prisma.Decimal("359000"),
        discountPrice: new Prisma.Decimal("49000"), stock: 6, images: [{imageUrl: "shirt.png"}] },
    },
    {
      id: 11, productId: 2, size: "L", quantity: 2,
      product: { name: "Tee", price: 249000, discountPrice: null, stock: 8, images: [] },
    },
  ] }) } };
  const cart = await getCartService(3, db);
  assert.equal(cart.subtotal, 645000);
  assert.equal(cart.totalItems, 5);
  assert.equal(cart.items[0].price, 49000);
  assert.equal(cart.items[0].lineTotal, 147000);
  assert.equal(cart.items[0].regularPrice, 359000);
  assert.equal(cart.items[0].discountPrice, 49000);
  assert.equal(cart.items[1].discountPrice, null);
  assert.equal(cart.items[1].lineTotal, 498000);
  assert.equal(typeof cart.items[0].lineTotal, "number");
});

test("cart rejects invalid fractional prices instead of displaying misleading totals", async () => {
  const db = { cart: { findUnique: async () => ({ cartItems: [{
    id: 1, productId: 14, size: "M", quantity: 2,
    product: {name: "Legacy", price: 24.99, discountPrice: null, images: []},
  }] }) } };
  await assert.rejects(getCartService(3, db), /INVALID_VND_AMOUNT/);
});

test("paid-order sales report preserves individual numbers and sums exact whole VND", async () => {
  const orders = [
    { id: 1, user: { name: "Customer A" }, paymentMethod: "VNPAY", totalAmount: new Prisma.Decimal("249000"), createdAt: dayAgo(1) },
    { id: 2, user: { name: "Customer B" }, paymentMethod: "COD", totalAmount: 599000, createdAt: dayAgo(1) },
  ];
  const db = { order: { findMany: async (args) => {
    assert.equal(args.where.paymentStatus, "PAID");
    return orders;
  } } };
  const rows = await getReportDataService("sales", {}, db);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].Total_VND, 249000);
  assert.equal(rows[1].Total_VND, 599000);
  assert.equal(rows[2].Total_VND, 848000);
  assert.equal(rows[2].Customer, "2 paid orders");
});

test("sales report returns a numeric zero total for no paid orders", async () => {
  const db = { order: { findMany: async () => [] } };
  const rows = await getReportDataService("sales", {}, db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].Total_VND, 0);
});

test("revenue trends total PAID order amounts without fractional rounding", async () => {
  const today = dayAgo(0), yesterday = dayAgo(1), earlier = dayAgo(15);
  const db = { order: { findMany: async (args) => {
    assert.equal(args.where.paymentStatus, "PAID");
    return [
      {createdAt: today, totalAmount: new Prisma.Decimal("249000")},
      {createdAt: yesterday, totalAmount: 599000},
      {createdAt: earlier, totalAmount: 349000},
    ];
  } } };
  const result = await getRevenueTrendsService(db);
  assert.equal(result.summary.revenueLast7Days, 848000);
  assert.equal(result.summary.revenueLast30Days, 1197000);
  assert.equal(result.charts.last30Days[dayKey(today)], 249000);
  assert.equal(result.charts.last30Days[dayKey(earlier)], 349000);
  assert.equal(result.charts.last7Days[dayKey(earlier)], undefined);
  assert.equal(typeof result.charts.last30Days[dayKey(today)], "number");
});

test("sales by category sums gross line-item amounts and preserves item quantities", async () => {
  const items = [
    {price: new Prisma.Decimal("49000"), quantity: 3, product: { category: {name: "T-Shirts"} }},
    {price: 249000, quantity: 2, product: { category: {name: "T-Shirts"} }},
    {price: 599000, quantity: 1, product: { category: {name: "Jackets"} }},
  ];
  const db = { orderItem: { findMany: async (args) => {
    assert.equal(args.where.order.paymentStatus, "PAID");
    return items;
  } } };
  const rows = await getSalesByCategoryService(db);
  assert.deepEqual(rows, [
    {category: "T-Shirts", revenue: 645000, unitsSold: 5},
    {category: "Jackets", revenue: 599000, unitsSold: 1},
  ]);
});


test("daily dashboard sales chart adds paid order revenue as whole VND", async () => {
  const todayOrder = new Date("2026-12-31T17:30:00Z");
  const db = { order: { findMany: async (args) => {
    assert.equal(args.where.paymentStatus, "PAID");
    return [
      {createdAt: todayOrder, totalAmount: new Prisma.Decimal("49000")},
      {createdAt: todayOrder, totalAmount: 249000},
    ];
  } } };
  const series = await buildDailyRevenueSeries(2, db, todayOrder);
  assert.equal(series.length, 2);
  assert.equal(series[1].label, "01-01");
  assert.equal(series[1].revenue, 298000);
  assert.equal(typeof series[1].revenue, "number");
});
