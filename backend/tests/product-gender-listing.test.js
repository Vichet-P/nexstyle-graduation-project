import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = "disabled:product-listing-tests";
process.env.NODE_ENV = "test";

const product = (id, gender, overrides = {}) => ({
  id, gender, name: "Oxford shirt", categoryId: 1, isActive: true,
  price: 100_000 + id * 10_000, discountPrice: 50_000, ...overrides,
});
const catalog = [
  product(1, "MEN"),
  product(2, "WOMEN"),
  product(3, "UNISEX"),
  product(4, "KIDS"),
  product(5, null),
  product(6, "UNISEX", { isActive: false }),
  product(7, "UNISEX", { categoryId: 2 }),
  product(8, "unisex", { discountPrice: null }),
  product(9, "MEN", { name: "Trousers" }),
];
const priceField = Symbol("price field");
const prisma = {
  product: {
    fields: { price: priceField },
    findMany() { throw new Error("Fixture query was not installed"); },
    count() { throw new Error("Fixture count was not installed"); },
  },
};
globalThis.prisma = prisma;
const { getProductsService } = await import("../src/services/product.service.js");

const matches = (item, where) => {
  if (where.isActive !== undefined && item.isActive !== where.isActive) return false;
  if (where.categoryId !== undefined && item.categoryId !== where.categoryId) return false;
  if (where.name && !item.name.includes(where.name.contains)) return false;
  if (where.gender) {
    const genders = where.gender.in ?? [where.gender];
    if (!genders.some(gender => gender.toUpperCase() === item.gender?.toUpperCase())) return false;
  }
  if (where.discountPrice) {
    assert.deepEqual(where.discountPrice, { gt: 0, lt: priceField });
    return item.discountPrice > 0 && item.discountPrice < item.price;
  }
  return true;
};

function installFixture(t) {
  let listingWhere;
  t.mock.method(prisma.product, "findMany", async ({ where, orderBy, skip, take }) => {
    listingWhere = where;
    const [key, direction] = Object.entries(orderBy)[0];
    const sortBy = key === "createdAt" ? "id" : key;
    return catalog.filter(item => matches(item, where))
      .sort((a, b) => (direction === "asc" ? 1 : -1) * (a[sortBy] - b[sortBy]))
      .slice(skip, skip + take);
  });
  t.mock.method(prisma.product, "count", async ({ where }) => {
    assert.deepEqual(where, listingWhere);
    return catalog.filter(item => matches(item, where)).length;
  });
}

test("Men and Women each include Unisex in rows and totals", async t => {
  installFixture(t);
  for (const [gender, expected] of [
    ["men", [1, 3, 7, 8, 9]],
    ["WOMEN", [2, 3, 7, 8]],
    ["unisex", [3, 7, 8]],
    ["kids", [4]],
  ]) {
    const { products, pagination } = await getProductsService({ gender, sort: "price_asc" });
    assert.deepEqual(products.map(item => item.id), expected);
    assert.equal(pagination.total, expected.length);
  }
});

test("All products retain normal visibility and list each Unisex row once", async t => {
  installFixture(t);
  const { products, pagination } = await getProductsService({ sort: "price_asc" });
  assert.deepEqual(products.map(item => item.id), [1, 2, 3, 4, 5, 7, 8, 9]);
  assert.equal(pagination.total, 8);
});

test("Inclusive gender combines with category, search and sale before sorting and paging", async t => {
  installFixture(t);
  const query = { gender: "men", category: "1", search: "Oxford", filterType: "sale", sort: "price_desc", limit: "1" };
  const first = await getProductsService(query);
  const second = await getProductsService({ ...query, page: "2" });
  assert.deepEqual(first.products.map(item => item.id), [3]);
  assert.deepEqual(second.products.map(item => item.id), [1]);
  assert.deepEqual(first.pagination, { page: 1, limit: 1, total: 2, pages: 2 });
  assert.deepEqual(second.pagination, { page: 2, limit: 1, total: 2, pages: 2 });
});
