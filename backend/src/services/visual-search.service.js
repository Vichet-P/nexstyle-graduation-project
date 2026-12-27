import { verifyCatalogDatabase, verifyIndexCatalog } from "../utils/catalog-identity.js";
import prisma from "../config/prisma.js";
import { MODEL, AVAILABLE_PRODUCT } from "../config/visual-search.js";
import { embeddingWorker } from "../utils/image-embedding.js";
import { readCatalogImage } from "../utils/catalog-image.js";
import { productMoneyForApi } from "../utils/product-api-money.js";
import { rankImages, resultLimit } from "../utils/visual-vectors.js";
import { loadIndex } from "./catalog-index.service.js";
import { assertSearchAvailable } from "../utils/visual-search-lock.js";

export async function currentIndexedImages(index, products, readImage = readCatalogImage) {
  const byId = new Map(products.filter(p => p.isActive && p.stock > 0 && p.sizes.some(s => s.stock > 0)).map(p => [p.id, p]));
  const current = [];
  for (const image of index.images) {
    // Admin saves can recreate image rows. Reuse only the same product URL and bytes,
    // returning its current ID rather than trusting an obsolete image-record ID.
    const currentImage = byId.get(image.productId)?.images
      .filter(i => i.imageUrl === image.imageUrl).sort((a, b) => a.id - b.id)[0];
    if (!currentImage) continue;
    try {
      // Changed/replaced/deleted image bytes cannot use stale embeddings.
      if ((await readImage(image.imageUrl)).fingerprint === image.fingerprint) current.push({ ...image, imageId: currentImage.id });
    } catch { /* Missing catalog file is not a query-image error. */ }
  }
  return current;
}



export async function visualSearchService(bytes, extension, limit = 8, dependencies = {}) {
  const started = performance.now();
  const { db = prisma, embed = (b, e) => embeddingWorker.embed(b, e), readIndex = loadIndex, readImage = readCatalogImage } = dependencies;
  limit = resultLimit(limit);
  let index;
  try {
    const identity = await verifyCatalogDatabase(db);
    index = await readIndex();
    await verifyIndexCatalog(index, db, identity);
  } catch { throw new Error("VISUAL_SEARCH_UNAVAILABLE"); }
  assertSearchAvailable();
  const query = await embed(bytes, extension);
  // Read current availability after inference, not from index metadata.
  const ids = [...new Set(index.images.map(image => image.productId))];
  const products = ids.length ? await db.product.findMany({
    where: { ...AVAILABLE_PRODUCT, id: { in: ids } }, take: ids.length,
    include: { images: true, sizes: true, category: { select: { id: true, name: true } } },
  }) : [];
  const byId = new Map(products.map(p => [p.id, p]));
  const current = await currentIndexedImages(index, products, readImage);
  const ranked = rankImages(query.embedding, current, limit);
  return {
    products: ranked.map(result => ({ ...productMoneyForApi(byId.get(result.productId)),
      similarity: result.similarity, matchedImageId: result.imageId })),
    metadata: { model: MODEL.id, revision: MODEL.revision, dimensions: MODEL.dimensions,
      indexBuiltAt: index.builtAt, indexedImages: index.images.length, eligibleImages: current.length,
      scoreType: "cosine_similarity", searchMs: Math.round(performance.now() - started), inferenceMs: Math.round(query.metrics.inferenceMs) },
  };
}
