import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import express from "express";
import { MODEL, MODEL_KEY, RUNTIME_DIR, MAX_IMAGE_BYTES } from "../src/config/visual-search.js";
import { normalizeVector, cosineSimilarity, rankImages, resultLimit } from "../src/utils/visual-vectors.js";
import { readCatalogImage, fingerprint } from "../src/utils/catalog-image.js";
import { buildIndex, loadIndex, writeIndex, validateIndex } from "../src/services/catalog-index.service.js";
import { EmbeddingWorker, embeddingWorker } from "../src/utils/image-embedding.js";

// All database access in this file is synthetic. Real inference only reads local images.
globalThis.prisma = { product: { findMany: async () => [] } };
const { visualSearchService } = await import("../src/services/visual-search.service.js");
const { default: router } = await import("../src/routes/visual-search.routes.js");
const directory = path.join(RUNTIME_DIR, "tests-" + randomUUID());
await fs.mkdir(directory, { recursive: true });
const vector = (index = 0) => Array.from({ length: 512 }, (_, i) => Number(i === index));
const source = Buffer.from("synthetic-index-fixture");
const fp = fingerprint(source);
const row = (id, productId, embedding = vector()) => ({ imageId: id, productId, imageUrl: "/uploads/products/fixture.jpg", fingerprint: fp, embedding });
const index = images => ({ format: 1, model: MODEL, modelKey: MODEL_KEY, builtAt: new Date().toISOString(), images });
const catalog = [{ id: 1, productId: 18, imageUrl: "/uploads/products/fixture.jpg" }];
const readImage = async () => ({ bytes: source, fingerprint: fp, extension: ".jpg" });
const embed = async () => ({ embedding: vector(), metrics: { inferenceMs: 1 } });

test("L2 normalization and cosine are independently correct", () => {
  assert.deepEqual(normalizeVector([3, 4], 2), [0.6, 0.8]);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([2, 0], [-1, 0]), -1);
});
test("zero, empty, nonfinite, nonnumeric and wrong-dimension vectors are rejected", () => {
  for (const v of [[], Array(512).fill(0), [NaN], [Infinity], ["1"], [1]]) assert.throws(() => normalizeVector(v));
  assert.throws(() => cosineSimilarity([1, 0], [1]));
});
test("multi-image maximum, product deduplication and deterministic product-id ties", () => {
  const actual = rankImages(vector(), [row(1, 9, vector(1)), row(2, 9), row(3, 4), row(4, 7, vector(1))], 3);
  assert.deepEqual(actual.map(r => r.productId), [4, 9, 7]);
  assert.deepEqual(actual.map(r => r.similarity), [1, 1, 0]);
  assert.equal(actual[1].imageId, 2);
});
test("result limits reject fractions, nonnumbers and oversized queries", () => {
  for (const v of [0, -1, 1.2, 25, "abc", Infinity]) assert.throws(() => resultLimit(v));
  assert.equal(resultLimit("8"), 8);
});
test("index validation rejects other models, duplicate images and invalid vectors", () => {
  assert.throws(() => validateIndex({ ...index([]), modelKey: "different" }));
  assert.throws(() => validateIndex(index([row(1, 18), row(1, 19)])));
  assert.throws(() => validateIndex(index([row(1, 18, [1])])));
});
test("index persists, reloads and atomically replaces; invalid writes preserve prior index", async () => {
  const file = path.join(directory, "index.json");
  await writeIndex(index([row(1, 18)]), file);
  assert.equal((await loadIndex(file)).images[0].productId, 18);
  await writeIndex(index([row(2, 19)]), file);
  const before = await fs.readFile(file, "utf8");
  await assert.rejects(writeIndex(index([row(2, 19, [0])]), file));
  assert.equal(await fs.readFile(file, "utf8"), before);
});
test("unchanged bytes reuse embeddings; changed bytes rebuild; removed images disappear", async () => {
  let calls = 0;
  const compute = async () => { calls++; return embed(); };
  const first = await buildIndex(catalog, { embed: compute, readImage });
  const second = await buildIndex(catalog, { embed: compute, readImage, previous: first });
  assert.equal(calls, 1); assert.equal(second.summary.reused, 1);
  const third = await buildIndex(catalog, { embed: compute, previous: second,
    readImage: async () => ({ ...await readImage(), fingerprint: fingerprint(Buffer.from("changed")) }) });
  assert.equal(calls, 2); assert.equal(third.summary.generated, 1);
  assert.equal((await buildIndex([], { embed: compute, previous: third })).images.length, 0);
});
test("missing/corrupt images are skipped; model failures abort rebuilding", async () => {
  const missing = await buildIndex(catalog, { embed, readImage: async () => { throw Object.assign(new Error("missing"), { code: "ENOENT" }); } });
  assert.equal(missing.images.length, 0); assert.equal(missing.summary.skipped[0].reason, "ENOENT");
  const corrupt = await buildIndex(catalog, { readImage, embed: async () => { throw new Error("INVALID_IMAGE_TYPE"); } });
  assert.equal(corrupt.images.length, 0);
  await assert.rejects(buildIndex(catalog, { readImage, embed: async () => { throw new Error("VISUAL_SEARCH_UNAVAILABLE"); } }), /UNAVAILABLE/);
});
test("catalog paths reject remote URLs and traversal; local catalog files can be read", async () => {
  for (const url of ["https://example.com/a.jpg", "https://picsum.photos/300", "/uploads/products/../../.env",
    "/uploads/products/%2e%2e%2fsecret.jpg", "file:///C:/secret.jpg", "http://localhost:5000@evil.test/a.jpg"])
    await assert.rejects(readCatalogImage(url));
  const actual = await readCatalogImage("http://localhost:5000/uploads/products/1781686832500-910618396.jpg");
  assert.ok(actual.bytes.length > 1000); assert.match(actual.fingerprint, /^[a-f0-9]{64}$/);
});
const product = (id, extra = {}) => ({ id, name: "Synthetic", isActive: true, stock: 2, price: "100000", discountPrice: null,
  sizes: [{ size: "M", stock: 2 }], images: [{ id, imageUrl: "/uploads/products/fixture.jpg" }], ...extra });
test("search filters current inactive, unavailable and deleted products; preserves API money", async () => {
  let query;
  const db = { product: { findMany: async args => { query = args; return [product(1), product(2, { isActive: false }),
    product(3, { stock: 0 }), product(4, { sizes: [] })]; } } };
  const result = await visualSearchService(source, ".jpg", 8, { db, embed, readImage,
    readIndex: async () => index([row(1, 1), row(2, 2), row(3, 3), row(4, 4), row(5, 5)]) });
  assert.deepEqual(result.products.map(p => p.id), [1]); assert.equal(result.products[0].price, 100000);
  assert.equal(query.where.isActive, true); assert.deepEqual(query.where.sizes, { some: { stock: { gt: 0 } } });
});
test("changed file bytes or removed image relationship cannot retrieve stale vectors", async () => {
  const db = { product: { findMany: async () => [product(1), product(2, { images: [] })] } };
  const result = await visualSearchService(source, ".jpg", 8, { db, embed,
    readIndex: async () => index([row(1, 1), row(2, 2)]), readImage: async () => ({ fingerprint: "changed" }) });
  assert.equal(result.products.length, 0);
});
test("missing index and model failure produce controlled errors without database access", async () => {
  const db = { product: { findMany: () => { throw Error("Database must not be called"); } } };
  await assert.rejects(visualSearchService(source, ".jpg", 8, { db, readIndex: async () => { throw Error("missing"); } }), /UNAVAILABLE/);
  await assert.rejects(visualSearchService(source, ".jpg", 8, { db, readIndex: async () => index([]),
    embed: async () => { throw Error("VISUAL_SEARCH_UNAVAILABLE"); } }), /UNAVAILABLE/);
});
test("empty valid catalog returns an empty result", async () => {
  const result = await visualSearchService(source, ".jpg", 8, { embed, readIndex: async () => index([]) });
  assert.deepEqual(result.products, []);
});
test("real pinned model returns finite normalized 512-dimensional embeddings", async () => {
  const image = await readCatalogImage("/uploads/products/1781686832500-910618396.jpg");
  try {
    const actual = await embeddingWorker.embed(image.bytes, ".jpg");
    assert.equal(actual.embedding.length, 512);
    assert.ok(actual.embedding.every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(...actual.embedding) - 1) < 1e-6);
    const stored = await loadIndex();
    assert.equal(rankImages(actual.embedding, stored.images, 2)[0].productId, 18);
    assert.ok(rankImages(actual.embedding, stored.images, 2)[0].similarity > 0.99999);
  } finally { await embeddingWorker.stop(); }
});
test("worker rejects active content, corrupt rasters and declared extension mismatch", async () => {
  try {
    await assert.rejects(embeddingWorker.embed(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"), ".png"), /INVALID_IMAGE/);
    const image = await readCatalogImage("/uploads/products/1781686832500-910618396.jpg");
    await assert.rejects(embeddingWorker.embed(image.bytes, ".png"), /INVALID_IMAGE_TYPE/);
    await assert.rejects(embeddingWorker.embed(image.bytes.subarray(0, 100), ".jpg"), /INVALID_IMAGE_TYPE/);
  } finally { await embeddingWorker.stop(); }
});
test("worker queue is bounded; deadline terminates only the owned stalled process", async () => {
  const file = path.join(directory, "stalled.mjs");
  await fs.writeFile(file, 'process.on("message",()=>{});process.on("disconnect",()=>process.exit(0));', { flag: "wx" });
  const worker = new EmbeddingWorker({ workerUrl: pathToFileURL(file), timeoutMs: 250, maxQueue: 1 });
  const first = assert.rejects(worker.embed(Buffer.alloc(12), ".jpg"), /TIMEOUT/);
  const second = assert.rejects(worker.embed(Buffer.alloc(12), ".jpg"), /TIMEOUT|UNAVAILABLE/);
  await assert.rejects(worker.embed(Buffer.alloc(12), ".jpg"), /BUSY/);
  await Promise.all([first, second]); await worker.stop();
});
test("HTTP route rejects invalid, multiple, oversized uploads and remote-URL JSON; rate limit works", async () => {
  const app = express(); app.use("/visual", router);
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/visual";
  const send = async (bytes, name = "invalid.png", multiple = false) => {
    const form = new FormData(); form.append("image", new Blob([bytes]), name);
    if (multiple) form.append("image", new Blob([bytes]), name);
    return fetch(url, { method: "POST", body: form });
  };
  try {
    assert.equal((await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: '{"url":"http://example.com/a.jpg"}' })).status, 415);
    const valid = await readCatalogImage("/uploads/products/1781686832500-910618396.jpg");
    const successful = await send(valid.bytes, "photo.jpg");
    assert.equal(successful.status, 200);
    assert.equal((await successful.json()).success, true);
    assert.equal((await send("bad", "a.svg")).status, 400);
    assert.equal((await send(Buffer.alloc(MAX_IMAGE_BYTES + 1), "a.jpg")).status, 413);
    assert.equal((await send("bad", "a.jpg", true)).status, 400);
    assert.equal((await send("<svg>unsafe active content</svg>")).status, 400);
    let response;
    for (let n = 0; n < 8; n++) response = await fetch(url, { method: "POST" });
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get("retry-after")) > 0);
  } finally { await embeddingWorker.stop(); await new Promise(resolve => server.close(resolve)); }
});
