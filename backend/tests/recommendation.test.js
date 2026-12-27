import { signalReader } from "./recommendation-signal-fixture.js";
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
assert.match(process.env.DATABASE_URL || "", /^disabled:/, "Recommendation tests must not access application databases");

let products, behaviors, reads;
const matches = (product, where = {}) => {
  if (where.isActive !== undefined && product.isActive !== where.isActive) return false;
  if (where.stock?.gt !== undefined && !(product.stock > where.stock.gt)) return false;
  if (where.sizes?.some && !product.sizes.some(size => size.stock > where.sizes.some.stock.gt)) return false;
  if (where.id?.not !== undefined && product.id === where.id.not) return false;
  if (where.id?.notIn?.includes(product.id)) return false;
  if (where.categoryId?.in && !where.categoryId.in.includes(product.categoryId)) return false;
  if (typeof where.categoryId === "number" && product.categoryId !== where.categoryId) return false;
  for (const key of ["brand", "gender"]) {
    if (where[key]?.in && !where[key].in.includes(product[key].toLowerCase())) return false;
    if (typeof where[key] === "string" && product[key] !== where[key]) return false;
  }
  if (where.price?.gte !== undefined && Number(product.price) < Number(where.price.gte)) return false;
  if (where.price?.lte !== undefined && Number(product.price) > Number(where.price.lte)) return false;
  if (where.OR && !where.OR.some(condition => matches(product, condition))) return false;
  return true;
};
globalThis.prisma = {
  $queryRaw: signalReader(() => products, () => behaviors, row => reads.push(row)),
  product: {
    findUnique: async ({ where }) => {
      reads.push({ kind: "product", where });
      assert.ok(Number.isSafeInteger(where.id), "Prisma product IDs require integers");
      return products.find(p => p.id === where.id) || null;
    },
    findMany: async args => {
      reads.push({ kind: "products", args });
      assert.ok(Number.isSafeInteger(args.take), "Prisma take requires an integer");
      return products.filter(p => matches(p, args.where)).sort((a,b) => b.createdAt - a.createdAt).slice(0, args.take);
    },
  },
  userBehavior: { findMany: async args => {
    reads.push({ kind: "behaviors", args });
    return behaviors.filter(b => args.where?.userId === undefined || b.userId === args.where.userId).slice(0, args.take ?? behaviors.length);
  } },
};
const services = await import("../src/services/recommendation.service.js");
const controllers = await import("../src/controllers/recommendation.controller.js");
const product = (id, extra = {}) => ({
  id, name: "Fixture " + id, isActive: true, stock: 5,
  price: new Prisma.Decimal(250000), discountPrice: null,
  brand: "brand" + id, gender: "UNISEX", categoryId: id,
  category: { id, name: "Category " + id }, images: [],
  sizes: [{ id: id * 10, size: "M", stock: 5 }], reviews: [], _count: {},
  createdAt: new Date("2026-01-01T00:00:00Z"), isFeatured: false, ...extra,
});
const event = (p, actionType = "VIEW", userId = 30) => ({ userId, product: p, actionType, createdAt: new Date() });
beforeEach(() => { products = []; behaviors = []; reads = []; });
const response = () => ({ statusCode: 200, status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } });

test("cold start preserves featured/popularity ranking and product price snapshots", async () => {
  products = [product(1), product(2, { isFeatured: true })];
  const out = await services.getRecommendationsService(30, 2);
  assert.deepEqual(out.map(p => p.id), [2, 1]);
  assert.equal(out[0].recommendationSource, "COLD_START");
  assert.equal(out[0].price, products[1].price);
  assert.ok(out.every(p => Number.isFinite(p.recommendationScore) && p.recommendationReason));
});
test("cold start excludes inactive products", async () => {
  products = [product(1, { isActive: false, isFeatured: true }), product(2)];
  assert.deepEqual((await services.getRecommendationsService(30, 8)).map(p => p.id), [2]);
});
test("recommendations exclude products without a sellable size even if parent stock is positive", async () => {
  products = [product(1, { sizes: [] }), product(2, { sizes: [{ size: "M", stock: 0 }] }), product(3)];
  assert.deepEqual((await services.getRecommendationsService(30, 8)).map(p => p.id), [3]);
});
test("all recommendation paths exclude zero parent stock", async () => {
  products = [product(1, { stock: 0, isFeatured: true }), product(2)];
  assert.deepEqual((await services.getRecommendationsService(30)).map(p => p.id), [2]);
});
test("personalization scopes history to the current user and keeps purchase weighting", async () => {
  const purchased = product(10, { categoryId: 5, brand: "preferred" }), viewed = product(11, { categoryId: 6, brand: "other" });
  behaviors = [event(purchased, "PURCHASE"), event(viewed), {...event(viewed), createdAt:new Date(Date.now()-86400000)}, ...Array.from({ length: 10 }, () => event(viewed, "PURCHASE", 99))];
  products = [product(1, { categoryId: 5, brand: "preferred" }), product(2, { categoryId: 6, brand: "other" })];
  const out = await services.getRecommendationsService(30, 2);
  assert.equal(out[0].id, 1);
  assert.equal(out[0].recommendationSource, "PERSONALIZED");
  assert.equal(reads[0].userId, 30);
  assert.match(reads[0].sql, /LIMIT 150/);
});
test("personalized candidates and backfill exclude inactive or unallocated-size products", async () => {
  const seen = product(10);
  behaviors = [event(seen), {...event(seen), createdAt:new Date(Date.now()-86400000)}, {...event(seen), createdAt:new Date(Date.now()-2*86400000)}];
  products = [product(1, { isActive: false }), product(2, { sizes: [] }), product(3)];
  assert.deepEqual((await services.getRecommendationsService(30, 3)).map(p => p.id), [3]);
});
test("related fallback never returns the source product", async () => {
  products = [product(1)];
  assert.deepEqual(await services.getRelatedProductsService(1, 4), []);
});
test("related products exclude inactive candidates and preserve category ranking", async () => {
  products = [product(1), product(2, { categoryId: 1 }), product(3, { categoryId: 1, isActive: false, isFeatured: true })];
  assert.deepEqual((await services.getRelatedProductsService(1, 4)).map(p => p.id), [2]);
});
test("inactive related-product source is unavailable", async () => {
  products = [product(1, { isActive: false }), product(2)];
  await assert.rejects(services.getRelatedProductsService(1), { message: "PRODUCT_NOT_FOUND" });
});
test("fractional and oversized limits produce bounded integer query sizes", async () => {
  products = Array.from({ length: 30 }, (_,i) => product(i+1));
  for (const limit of [1.1, 2.5, "3.7", 999]) {
    const out = await services.getRecommendationsService(30, limit);
    assert.ok(out.length <= 24 && out.length >= 1);
  }
});
test("invalid product identifiers return 400 without database access", async () => {
  for (const productId of ["abc", "1.5", "-1", "0", "2147483648"]) {
    const res = response();
    await controllers.getRelatedProducts({ query: {}, params: { productId } }, res);
    assert.equal(res.statusCode, 400);
  }
  assert.equal(reads.length, 0);
});
test("empty catalog returns a usable empty array", async () => {
  assert.deepEqual(await services.getRecommendationsService(30), []);
});
test("recommendation statistics preserve action counts and documented weights", async () => {
  behaviors = [event(product(1)), event(product(1), "PURCHASE"), event(product(2), "CART")];
  const stats = await services.getRecommendationStatsService();
  assert.equal(stats.totalBehaviors, 3); assert.equal(stats.views, 1); assert.equal(stats.purchases, 1); assert.equal(stats.carts, 1);
  assert.equal(stats.topProducts[0].productId, 1); assert.equal(stats.topProducts[0].weightedScore, 11);
});

test("clients cannot fabricate purchase-weight recommendation events", async () => {
  products = [product(1)];
  let writes = 0;
  globalThis.prisma.userBehavior.create = async () => { writes++; return {}; };
  const { trackBehavior } = await import("../src/controllers/behavior.controller.js");
  const res = response();
  await trackBehavior({ user: { id: 30 }, body: { productId: 1, actionType: "PURCHASE" } }, res);
  assert.equal(res.statusCode, 400); assert.equal(writes, 0);
});
test("valid client behavior remains tied to the authenticated user", async () => {
  products = [product(1)];
  const recorded = [];
  globalThis.prisma.userBehavior.create = async ({ data }) => { recorded.push(data); return data; };
  const { trackBehavior } = await import("../src/controllers/behavior.controller.js");
  for (const actionType of ["VIEW", "CLICK", "CART", "WISHLIST"]) {
    const res = response();
    await trackBehavior({ user: { id: 30 }, body: { productId: 1, actionType, userId: 99 } }, res);
    assert.equal(res.statusCode, 201);
  }
  assert.equal(recorded.length, 4); assert.ok(recorded.every(row => row.userId === 30));
});
