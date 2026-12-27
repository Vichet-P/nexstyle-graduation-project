export const LOW_STOCK_MAX = 5;

export function classifyStock(stock) {
  if (!Number.isSafeInteger(stock) || stock < 0) return "UNAVAILABLE";
  if (stock === 0) return "OUT_OF_STOCK";
  return stock <= LOW_STOCK_MAX ? "LOW_STOCK" : "IN_STOCK";
}
