import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { MODEL, MODEL_KEY, INDEX_PATH, MAX_INDEX_BYTES, MAX_INDEX_IMAGES } from "../config/visual-search.js";
import { sameCatalog } from "../utils/catalog-identity.js";
import { normalizeVector } from "../utils/visual-vectors.js";
import { readCatalogImage } from "../utils/catalog-image.js";

export function validateIndex(index) {
  if (index?.format !== 1 || index.modelKey !== MODEL_KEY || JSON.stringify(index.model) !== MODEL_KEY || !Array.isArray(index.images) ||
      index.images.length > MAX_INDEX_IMAGES) throw new Error("INVALID_VISUAL_INDEX");
  const ids = new Set();
  for (const image of index.images) {
    if (!Number.isSafeInteger(image.productId) || image.productId < 1 || !Number.isSafeInteger(image.imageId) ||
        image.imageId < 1 || ids.has(image.imageId) || typeof image.imageUrl !== "string" ||
        !/^[a-f0-9]{64}$/.test(image.fingerprint)) throw new Error("INVALID_VISUAL_INDEX");
    normalizeVector(image.embedding);
    if (Math.abs(Math.hypot(...image.embedding) - 1) > 1e-5) throw new Error("INVALID_VISUAL_INDEX");
    ids.add(image.imageId);
  }
  return index;
}
export async function loadIndex(file = INDEX_PATH) {
  const stat = await fs.stat(file);
  if (stat.size > MAX_INDEX_BYTES) throw new Error("INVALID_VISUAL_INDEX");
  return validateIndex(JSON.parse(await fs.readFile(file, "utf8")));
}
export async function writeIndex(index, file = INDEX_PATH) {
  validateIndex(index);
  const data = JSON.stringify(index);
  if (Buffer.byteLength(data) > MAX_INDEX_BYTES) throw new Error("INVALID_VISUAL_INDEX");
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = file + "." + randomUUID() + ".tmp";
  const handle = await fs.open(temporary, "wx");
  try { await handle.writeFile(data); await handle.sync(); } finally { await handle.close(); }
  // Never delete the old index first. A failed rename leaves it intact.
  try { await fs.rename(temporary, file); } catch (error) { await fs.unlink(temporary).catch(() => {}); throw error; }
}
export async function buildIndex(images, { embed, previous = null, readImage = readCatalogImage, onProgress = () => {}, catalogIdentity = null } = {}) {
  if (!Array.isArray(images) || images.length > MAX_INDEX_IMAGES) throw new Error("CATALOG_TOO_LARGE");
  if (previous?.catalogIdentity && !sameCatalog(previous.catalogIdentity, catalogIdentity)) throw new Error("INDEX_CATALOG_MISMATCH");
  const old = new Map();
  if (previous) for (const image of validateIndex(previous).images) old.set(image.fingerprint, image.embedding);
  const next = [], skipped = []; let reused = 0, generated = 0;
  let processed = 0;
  const progress = () => onProgress({ processed, total: images.length, generated, reused, skipped: skipped.length });
  progress();
  for (const image of images) {
    try {
    let source;
    try { source = await readImage(image.imageUrl); }
    catch (error) { skipped.push({ imageId: image.id, productId: image.productId, reason: error.code || error.message }); continue; }
    let embedding = old.get(source.fingerprint);
    if (embedding) reused++;
    else {
      try { embedding = normalizeVector((await embed(source.bytes, source.extension)).embedding); generated++; old.set(source.fingerprint, embedding); }
      catch (error) {
        if (!["INVALID_IMAGE_TYPE", "INVALID_IMAGE_SIZE"].includes(error.message)) throw error; // Do not replace a valid index after model failure.
        skipped.push({ imageId: image.id, productId: image.productId, reason: error.message }); continue;
      }
    }
    next.push({ imageId: image.id, productId: image.productId, imageUrl: image.imageUrl, fingerprint: source.fingerprint, embedding });
    } finally { processed++; progress(); }
  }
  next.sort((a, b) => a.productId - b.productId || a.imageId - b.imageId);
  return validateIndex({ format: 1, model: MODEL, modelKey: MODEL_KEY, ...(catalogIdentity ? { catalogIdentity } : {}), builtAt: new Date().toISOString(),
    images: next, summary: { generated, reused, indexed: next.length, skipped } });
}
