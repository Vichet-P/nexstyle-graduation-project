import test from "node:test";
import assert from "node:assert/strict";
import { fingerprint } from "../src/utils/catalog-image.js";
import { buildIndex } from "../src/services/catalog-index.service.js";
import { MODEL_KEY } from "../src/config/visual-search.js";
globalThis.prisma = {};
const { visualSearchService } = await import("../src/services/visual-search.service.js");
const bytes = Buffer.from("synthetic-step6c-photo");
const hash = fingerprint(bytes);
const vector = Array.from({ length: 512 }, (_, i) => Number(i === 0));
const url = "/uploads/products/synthetic.jpg";
const old = { format: 1, modelKey: MODEL_KEY, builtAt: "2026-11-27T00:00:00.000Z",
  images: [{ imageId: 37, productId: 18, imageUrl: url, fingerprint: hash, embedding: vector }] };
const product = overrides => ({ id: 18, isActive: true, stock: 3, price: 100000, discountPrice: null,
  sizes: [{ size: "M", stock: 3 }], images: [{ id: 901, imageUrl: url }], ...overrides });
const embed = async () => ({ embedding: vector, metrics: { inferenceMs: 1 } });
const run = (p, actualHash = hash) => visualSearchService(bytes, ".jpg", 3, {
  db: { product: { findMany: async () => p } }, embed, readIndex: async () => old,
  readImage: async () => ({ bytes, fingerprint: actualHash, extension: ".jpg" }),
});
test("admin recreation of image rows preserves identical-photo results and returns the CURRENT image ID", async () => {
  const result = await run([product()]);
  assert.deepEqual(result.products.map(p => p.id), [18]);
  assert.equal(result.products[0].matchedImageId, 901);
});
test("recreated rows with duplicate URLs use the lowest current image ID deterministically", async () => {
  const result = await run([product({ images: [{ id: 902, imageUrl: url }, { id: 900, imageUrl: url }] })]);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].matchedImageId, 900);
});
test("deleted images cannot borrow a similarly named image from another product", async () => {
  const result = await run([product({ images: [] }), product({ id: 19 })]);
  assert.deepEqual(result.products, []);
});
test("same URL with replaced bytes remains excluded until explicit refresh", async () => {
  assert.deepEqual((await run([product()], fingerprint(Buffer.from("replaced")))).products, []);
});
test("newly unavailable products remain excluded even if the image row was recreated", async () => {
  for (const overrides of [{ isActive: false }, { stock: 0 }, { sizes: [{ size: "M", stock: 0 }] }])
    assert.deepEqual((await run([product(overrides)])).products, []);
});
test("explicit refresh remaps IDs, reuses unchanged bytes, embeds new images, and excludes removed rows", async () => {
  let calls = 0;
  const images = [{ id: 901, productId: 18, imageUrl: url }, { id: 902, productId: 18, imageUrl: "/uploads/products/new.jpg" }];
  const result = await buildIndex(images, { previous: old, embed: async () => { calls++; return embed(); },
    readImage: async name => ({ bytes, fingerprint: name === url ? hash : fingerprint(Buffer.from("new photo")), extension: ".jpg" }) });
  assert.equal(calls, 1); assert.equal(result.summary.reused, 1);
  assert.deepEqual(result.images.map(i => i.imageId), [901, 902]);
  assert.equal(result.images.some(i => i.imageId === 37), false);
});
