import assert from "node:assert/strict";
import test from "node:test";

const quantities = [0, 1, 5, 6, 9, 10, null, -1];
const products = quantities.map((stock, index) => ({
  id: index + 1, name: `Product ${index}`, stock, price: 10000,
  isActive: stock !== 6,
}));
const matchingProducts = stock => products.filter(product => {
  if (stock === undefined) return true;
  if (!Number.isSafeInteger(product.stock)) return false;
  if (typeof stock === "number") return product.stock === stock;
  return Object.entries(stock).every(([operator, limit]) => {
    if (operator === "gte") return product.stock >= limit;
    if (operator === "gt") return product.stock > limit;
    if (operator === "lte") return product.stock <= limit;
    throw new Error(`Unexpected filter ${operator}`);
  });
});
const db = {
  product: {
    count: async ({ where } = {}) => matchingProducts(where?.stock).length,
    findMany: async ({ where, take }) => matchingProducts(where?.stock).slice(0, take),
    aggregate: async ({ where }) => ({
      _sum: { stock: matchingProducts(where?.stock).reduce((sum, product) => sum + product.stock, 0) },
    }),
  },
  productSize: {
    findMany: async () => products.map(product => ({
      id: product.id, productId: product.id, stock: product.stock, product: { ...product, stock: 20 }, size: "M",
    })),
  },
  order: { aggregate: async () => ({ _sum: {} }), count: async () => 0, groupBy: async () => [], findMany: async () => [] },
  user: { count: async () => 0, findMany: async () => [] },
  orderItem: { groupBy: async () => [] },
  userBehavior: { groupBy: async () => [] },
};
globalThis.prisma = db;
const { getDashboardOverviewService, getInventoryAnalyticsService } = await import("../src/services/dashboard.service.js");
const { getInventoryService } = await import("../src/services/productSize.service.js");
const { getReportDataService } = await import("../src/services/report.service.js");

test("Dashboard counts 1–5 as low and includes zero in the capped product alerts", async () => {
  const overview = await getDashboardOverviewService();
  assert.equal(overview.kpis.lowStockProducts, 2);
  assert.deepEqual(overview.productOverview.lowStockProducts.map(product => product.stock), [0, 1, 5]);
});

test("Reports uses product stock and invalid quantities do not count as healthy or reduce unit totals", async () => {
  assert.deepEqual(await getInventoryAnalyticsService(db), {
    totalUnits: 31,
    outOfStockItems: 1,
    lowStockItems: 2,
    healthyStockPercentage: 37.5,
  });
});

test("size inventory uses size quantity independently of parent quantity", async () => {
  const inventory = await getInventoryService();
  assert.deepEqual(inventory.map(row => row.status), [
    "OUT_OF_STOCK", "LOW_STOCK", "LOW_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK", "UNAVAILABLE", "UNAVAILABLE",
  ]);
});

test("inventory export applies the threshold to saved parent stock and includes inactive products", async () => {
  const rows = await getReportDataService("inventory", {}, db);
  assert.deepEqual(rows.map(row => row.Stock), quantities);
  assert.deepEqual(rows.map(row => row.Status), [
    "Out of Stock", "Low Stock", "Low Stock", "In Stock", "In Stock", "In Stock", "Unavailable", "Unavailable",
  ]);
});
