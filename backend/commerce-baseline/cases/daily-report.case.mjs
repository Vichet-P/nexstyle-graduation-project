import assert from "node:assert/strict";
import { dailyPeriod, getDailyReport } from "../../src/services/daily-report.service.js";

export async function verifyDailyReport(db) {
  const date = value => new Date(value + "Z");
  const start = date("2026-12-17T17:00:00.000");
  const last = date("2026-12-18T16:59:59.999");
  const end = date("2026-12-18T17:00:00.000");
  const before = date("2026-12-17T16:59:59.999");
  const user = await db.user.create({ data: { name: "Report fixture", email: "report@example.test", createdAt: start } });
  const category = await db.category.create({ data: { name: "Fixture category" } });
  const product = name => db.product.create({ data: { name, description: "Fixture", categoryId: category.id, price: 10000, stock: 0 } });
  const [shirt, scarf] = await Promise.all([product("Áo sơ mi"), product("Khăn cotton")]);
  const order = options => db.order.create({ data: { userId: user.id, totalAmount: 90000, paymentMethod: "COD",
    createdAt: start, ...options } });
  const orderItems = { create: [{ productId: shirt.id, price: 10000, quantity: 2, size: "M" },
    { productId: shirt.id, price: 10000, quantity: 1, size: "S" },
    { productId: scarf.id, price: 10000, quantity: 1, size: "M" }] };
  await order({ createdAt: before, paidAt: start, completedAt: last, paymentStatus: "PAID", status: "COMPLETED",
    totalAmount: 42000, orderItems });
  await order({ paidAt: last, paymentMethod: "VNPAY", paymentStatus: "PAID", totalAmount: 18000,
    orderItems: { create: { productId: scarf.id, price: 9000, quantity: 2, size: "M" } } });
  await order({ paymentStatus: "FAILED", paidAt: start, orderItems });
  await order({ paymentStatus: "PENDING", paidAt: start, orderItems });
  await order({ status: "COMPLETED", completedAt: null, paymentStatus: "PAID", paidAt: null });
  const cancelled = await order({ createdAt: before, status: "CANCELLED" });
  const expired = await order({ status: "CANCELLED" });
  await order({ status: "CANCELLED" }); // legacy, no reliable cancellation time
  await db.orderLifecycleEvent.createMany({ data: [
    { orderId: cancelled.id, createdAt: start, kind: "CANCELLED" },
    { orderId: cancelled.id, createdAt: end, kind: "CANCELLED" },
    { orderId: expired.id, createdAt: last, kind: "EXPIRED" },
    { orderId: expired.id, createdAt: start, kind: "ALLOCATION_ACQUIRED" },
  ] });
  await order({ createdAt: end, paidAt: end, completedAt: end, status: "COMPLETED", paymentStatus: "PAID" });
  for (const createdAt of ["2026-12-11T17:00:00","2026-12-11T16:59:59.999","2026-11-18T17:00:00","2026-11-18T16:59:59.999"]) {
    await order({ createdAt: date(createdAt) });
  }
  for (const [days, first, n] of [["1","2026-12-18",6],["7","2026-12-12",9],["30","2026-11-19",11]]) {
    const report = await getDailyReport(dailyPeriod("2026-12-18", days), db);
    assert.equal(report.daily.length, Number(days));
    assert.equal(report.daily[0].date, first);
    assert.equal(report.daily.at(-1).date, "2026-12-18");
    assert.deepEqual(report.totals, { ordersCreated: n, paidOrders: 2, paidRevenue: 60000,
      completedOrders: 1, cancelledOrders: 2, newCustomers: 1, unitsSold: 6 });
    assert.equal(report.daily.at(-1).ordersCreated, 6);
    assert.deepEqual(report.paymentMethods, { COD: 1, VNPAY: 1 });
    assert.equal(Object.values(report.fulfillment).reduce((sum,v) => sum+v,0), n);
    assert.deepEqual(report.products.map(p => [p.name,p.unitsSold,p.itemSales]), [["Áo sơ mi",3,30000],["Khăn cotton",3,28000]]);
    if (days !== "1") assert.equal(report.daily.find(row => row.date === "2026-12-14").ordersCreated, 0);
  }
  const tomorrow = await getDailyReport(dailyPeriod("2026-12-19", "1"), db);
  assert.equal(tomorrow.totals.cancelledOrders, 0);
  assert.equal(tomorrow.totals.paidRevenue, 90000);
  const empty = await getDailyReport(dailyPeriod("2024-03-01", "7"), db);
  assert.ok(empty.daily.some(r => r.date === "2024-02-29"));
  assert.equal(empty.daily.length, 7);
  assert.ok(Object.values(empty.totals).every(n => n === 0));
  assert.deepEqual(empty.products, []);
  assert.equal(dailyPeriod("2026-02-30","1"), null);
  assert.equal(dailyPeriod("2026-12-18","2"), null);
}
