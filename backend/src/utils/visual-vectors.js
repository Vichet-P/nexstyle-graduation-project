export function normalizeVector(values, dimensions = 512) {
  if ((!Array.isArray(values) && !ArrayBuffer.isView(values)) || values.length !== dimensions ||
      !Array.from(values).every(v => typeof v === "number" && Number.isFinite(v))) throw new Error("INVALID_VECTOR");
  const norm = Math.hypot(...values);
  if (!Number.isFinite(norm) || norm < 1e-12) throw new Error("INVALID_VECTOR");
  return Array.from(values, v => v / norm);
}
export function cosineSimilarity(left, right) {
  const a = normalizeVector(left, left.length), b = normalizeVector(right, left.length);
  return Math.max(-1, Math.min(1, a.reduce((sum, v, i) => sum + v * b[i], 0)));
}
export function resultLimit(value = 8) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 24) throw new Error("INVALID_LIMIT");
  return n;
}
export function rankImages(query, images, limit = 8) {
  normalizeVector(query);
  const products = new Map();
  for (const image of images) {
    const similarity = cosineSimilarity(query, image.embedding);
    const old = products.get(image.productId);
    if (!old || similarity > old.similarity || (similarity === old.similarity && image.imageId < old.imageId))
      products.set(image.productId, { productId: image.productId, imageId: image.imageId, similarity });
  }
  return [...products.values()].sort((a, b) => b.similarity - a.similarity || a.productId - b.productId).slice(0, resultLimit(limit));
}
