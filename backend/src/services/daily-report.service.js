import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";
import { businessDateKey, businessDayStart, parseBusinessTimestamp, shiftDateKey } from "../utils/business-time.js";
import { vndNumber } from "../utils/vnd-money.js";

export function dailyPeriod(endDate = businessDateKey(new Date()), days = "1") {
  if (!["1", "7", "30"].includes(days) || typeof endDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || !parseBusinessTimestamp(endDate) ||
      endDate < "1000-02-01" || endDate > "9999-12-30") return null;
  const startDate = shiftDateKey(endDate, 1 - Number(days));
  return { startDate, endDate, days: Number(days) };
}

const emptyTotals = () => ({
  ordersCreated: 0, paidOrders: 0, paidRevenue: 0, completedOrders: 0,
  cancelledOrders: 0, newCustomers: 0, unitsSold: 0,
});

// Column expressions are fixed by the statements below. Bounds are bound parameters
// on the original UTC DATETIME columns. The business offset is only used for grouping.
const day = column => Prisma.sql`DATE_FORMAT(DATE_ADD(${column}, INTERVAL 7 HOUR), '%Y-%m-%d')`;

export async function getDailyReport(period, db = prisma) {
  const start = businessDayStart(period.startDate);
  const end = businessDayStart(shiftDateKey(period.endDate, 1));
  const between = column => Prisma.sql`${column} >= ${start} AND ${column} < ${end}`;
  const paid = Prisma.sql`o.paymentStatus = 'PAID' AND ${between(Prisma.sql`o.paidAt`)}`;
  const items = Prisma.sql`FROM \`Order\` o JOIN OrderItem i ON i.orderId = o.id`;

  const [created, payments, completed, cancelled, customers, units, productRows] = await db.$transaction([
    db.$queryRaw`SELECT ${day(Prisma.sql`createdAt`)} AS dateKey, status, COUNT(*) AS n
      FROM \`Order\` WHERE ${between(Prisma.sql`createdAt`)} GROUP BY dateKey, status`,
    db.$queryRaw`SELECT ${day(Prisma.sql`o.paidAt`)} AS dateKey, paymentMethod, COUNT(*) AS n, SUM(totalAmount) AS revenue
      FROM \`Order\` o WHERE ${paid} GROUP BY dateKey, paymentMethod`,
    db.$queryRaw`SELECT ${day(Prisma.sql`completedAt`)} AS dateKey, COUNT(*) AS n
      FROM \`Order\` WHERE status = 'COMPLETED' AND ${between(Prisma.sql`completedAt`)} GROUP BY dateKey`,
    db.$queryRaw`SELECT ${day(Prisma.sql`e.createdAt`)} AS dateKey, COUNT(*) AS n
      FROM OrderLifecycleEvent e WHERE e.kind IN ('CANCELLED','EXPIRED') AND ${between(Prisma.sql`e.createdAt`)}
      AND NOT EXISTS (SELECT 1 FROM OrderLifecycleEvent prior WHERE prior.orderId = e.orderId
        AND prior.kind IN ('CANCELLED','EXPIRED') AND (prior.createdAt < e.createdAt
          OR (prior.createdAt = e.createdAt AND prior.id < e.id))) GROUP BY dateKey`,
    db.$queryRaw`SELECT ${day(Prisma.sql`createdAt`)} AS dateKey, COUNT(*) AS n
      FROM User WHERE role = 'CUSTOMER' AND ${between(Prisma.sql`createdAt`)} GROUP BY dateKey`,
    db.$queryRaw`SELECT ${day(Prisma.sql`o.paidAt`)} AS dateKey, SUM(i.quantity) AS n
      ${items} WHERE ${paid} GROUP BY dateKey`,
    db.$queryRaw`SELECT i.productId, p.name, SUM(i.quantity) AS unitsSold,
      SUM(i.quantity * i.price) AS itemSales FROM \`Order\` o JOIN OrderItem i ON i.orderId = o.id
      JOIN Product p ON p.id = i.productId WHERE ${paid} GROUP BY i.productId, p.name
      ORDER BY unitsSold DESC, i.productId ASC`,
  ], { isolationLevel: "RepeatableRead" });

  const daily = Array.from({ length: period.days }, (_, i) => ({
    date: shiftDateKey(period.startDate, i), ...emptyTotals(),
  }));
  const byDate = new Map(daily.map(row => [row.date, row]));
  const fulfillment = {};
  const paymentMethods = {};
  for (const { dateKey, status, n } of created) {
    byDate.get(dateKey).ordersCreated += Number(n);
    fulfillment[status] = (fulfillment[status] ?? 0) + Number(n);
  }
  for (const { dateKey, paymentMethod, n, revenue } of payments) {
    const row = byDate.get(dateKey);
    row.paidOrders += Number(n);
    row.paidRevenue = vndNumber(row.paidRevenue + vndNumber(revenue));
    paymentMethods[paymentMethod] = (paymentMethods[paymentMethod] ?? 0) + Number(n);
  }
  for (const [rows, key] of [[completed, "completedOrders"], [cancelled, "cancelledOrders"],
    [customers, "newCustomers"], [units, "unitsSold"]]) {
    for (const { dateKey, n } of rows) byDate.get(dateKey)[key] = Number(n);
  }
  const totals = emptyTotals();
  for (const row of daily) {
    for (const key of Object.keys(totals)) totals[key] = vndNumber(totals[key] + row[key]);
  }
  const products = productRows.map(({ productId, name, unitsSold, itemSales }) => ({
    productId, name, unitsSold: Number(unitsSold), itemSales: vndNumber(itemSales),
  }));
  return { period, daily, totals, products, fulfillment, paymentMethods };
}
