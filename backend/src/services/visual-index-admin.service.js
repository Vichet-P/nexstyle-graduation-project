import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { verifyCatalogDatabase, verifyIndexCatalog } from "../utils/catalog-identity.js";
import prisma from "../config/prisma.js";
import { MODEL, MODEL_FILES, MODEL_DIR, INDEX_PATH, MAX_INDEX_IMAGES, AVAILABLE_PRODUCT } from "../config/visual-search.js";
import { loadIndex, buildIndex, writeIndex } from "./catalog-index.service.js";
import { currentIndexedImages } from "./visual-search.service.js";
import { embeddingWorker } from "../utils/image-embedding.js";
import { acquireVisualLock, readVisualLock } from "../utils/visual-search-lock.js";

const messages = {
  VISUAL_SEARCH_BUSY: "Another refresh or inference process owns the resource. Retry after it is idle; ask an operator to inspect abandoned locks.",
  VISUAL_SEARCH_TIMEOUT: "Image inference timed out. The previous index was preserved.",
  INDEX_REFRESH_TIMEOUT: "Refresh exceeded its five-minute budget. The previous index was preserved.",
  INVALID_VISUAL_INDEX: "The existing index is invalid. Restore a verified index before refreshing.",
  CATALOG_TOO_LARGE: "The catalog exceeds the configured image limit.",
};
export const refreshErrorMessage = error => messages[error.message] || "Refresh could not complete. Check local model files, memory and runtime-directory permissions. The previous index was preserved.";
const reasons = {
  EXTERNAL_CATALOG_IMAGE: "External or placeholder URL; not downloaded",
  UNSUPPORTED_CATALOG_IMAGE: "Unsupported catalog image location",
  UNSAFE_IMAGE_PATH: "Unsafe image path",
  ENOENT: "Local image file missing",
  INVALID_IMAGE_SIZE: "Empty, oversized or invalid image size",
  INVALID_IMAGE_TYPE: "Unsupported or corrupt image content",
};
let modelCache;
export async function modelReadiness() {
  try {
    const entries = await Promise.all(Object.keys(MODEL_FILES).map(async name => {
      const stat = await fs.stat(path.join(MODEL_DIR, name));
      return [name, stat.size, stat.mtimeMs];
    }));
    const key = JSON.stringify(entries);
    if (modelCache?.key !== key) {
      const promise = (async () => {
        for (const [name] of entries) {
          const hash = createHash("sha256");
          for await (const bytes of createReadStream(path.join(MODEL_DIR, name))) hash.update(bytes);
          if (hash.digest("hex") !== MODEL_FILES[name]) return false;
        }
        return true;
      })();
      modelCache = { key, promise };
    }
    return { artifactsVerified: await modelCache.promise, memoryAvailable: Boolean(embeddingWorker.child) || os.freemem() >= 512 * 1024 * 1024,
      loaded: embeddingWorker.modelReady === true };
  } catch { modelCache = null; return { artifactsVerified: false, memoryAvailable: os.freemem() >= 512 * 1024 * 1024, loaded: false }; }
}

export function createIndexManager({ db = prisma, indexPath = INDEX_PATH, worker = embeddingWorker,
  readiness = modelReadiness, readImage, publish = writeIndex, budgetMs = 300000 } = {}) {
  let job = { state: "idle", processed: 0, total: 0 }, completion = Promise.resolve();
  const lockPath = indexPath + ".lock";
  const getJob = () => {
    const lock = readVisualLock(lockPath);
    return { ...job, active: ["queued", "running"].includes(job.state) || Boolean(lock),
      externalLock: Boolean(lock) && !["queued", "running"].includes(job.state),
      lockMessage: lock && !["queued", "running"].includes(job.state) ? "CLI/other process refresh or interrupted operation. Do not remove its lock without verifying the owner." : null };
  };
  async function status() {
    const identity = await verifyCatalogDatabase(db);
    let index, indexError = null, indexBytes = 0;
    try { index = await loadIndex(indexPath); await verifyIndexCatalog(index, db, identity, indexPath); indexBytes = (await fs.stat(indexPath)).size; }
    catch (error) { index = null; indexError = error.code === "ENOENT" ? "No index yet. Refresh to create it." : "Index is unreadable or incompatible."; }
    const ids = [...new Set(index?.images.map(i => i.productId) || [])];
    const [totalProducts, availableProducts, products, model] = await Promise.all([
      db.product.count(), db.product.count({ where: AVAILABLE_PRODUCT }),
      ids.length ? db.product.findMany({ where: { ...AVAILABLE_PRODUCT, id: { in: ids } },
        select: { id: true, isActive: true, stock: true, sizes: { select: { stock: true } }, images: { select: { id: true, imageUrl: true } } } }) : [],
      readiness(),
    ]);
    const current = index ? await currentIndexedImages(index, products, readImage) : [];
    const eligible = new Set(current.map(i => i.productId)).size;
    return { model: { ...MODEL, ...model }, totalProducts, availableProducts,
      indexedProducts: ids.length, indexedImages: index?.images.length || 0, eligibleIndexedProducts: eligible,
      coverage: { indexedOfCatalog: totalProducts ? ids.length / totalProducts : 0, eligibleOfAvailable: availableProducts ? eligible / availableProducts : 0 },
      lastSuccessfulRefresh: index?.builtAt || null, indexBytes, indexError,
      skippedImages: (index?.summary?.skipped || []).map(i => ({ productId: i.productId, imageId: i.imageId, reason: reasons[i.reason] || "Local image could not be read safely" })),
      refresh: getJob() };
  }
  function start() {
    if (["queued", "running"].includes(job.state)) throw new Error("VISUAL_SEARCH_BUSY");
    const release = acquireVisualLock(lockPath, "catalog-refresh");
    job = { state: "queued", startedAt: new Date().toISOString(), processed: 0, total: 0, generated: 0, reused: 0, skipped: 0, error: null };
    completion = new Promise(resolve => setImmediate(async () => {
      const deadline = Date.now() + budgetMs;
      try {
        job.state = "running";
        const identity = await verifyCatalogDatabase(db);
        if (!(await readiness()).artifactsVerified) throw new Error("VISUAL_SEARCH_UNAVAILABLE");
        const images = await db.productImage.findMany({ select: { id: true, productId: true, imageUrl: true },
          orderBy: [{ productId: "asc" }, { id: "asc" }], take: MAX_INDEX_IMAGES + 1 });
        let previous;
        try { previous = await loadIndex(indexPath); await verifyIndexCatalog(previous, db, identity, indexPath); } catch (error) { if (error.code !== "ENOENT") throw error; }
        const index = await buildIndex(images, { previous, catalogIdentity: identity, readImage, embed: (bytes, ext) => worker.embed(bytes, ext),
          onProgress: progress => { Object.assign(job, progress); if (Date.now() > deadline) throw new Error("INDEX_REFRESH_TIMEOUT"); } });
        if (Date.now() > deadline) throw new Error("INDEX_REFRESH_TIMEOUT");
        await publish(index, indexPath);
        job.state = "succeeded";
      } catch (error) { job.state = "failed"; job.error = refreshErrorMessage(error); }
      finally {
        job.finishedAt = new Date().toISOString();
        try { release(); } catch { job.error = "Refresh finished but its lock needs operator inspection."; }
        resolve();
      }
    }));
    return getJob();
  }
  return { status, start, getJob, wait: () => completion };
}
export const visualIndexManager = createIndexManager();
