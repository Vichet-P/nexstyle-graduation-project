export const LOW_STOCK_MAX = 5;
export const lowStockRange = `1–${LOW_STOCK_MAX} units`;
export const inStockRange = `${LOW_STOCK_MAX + 1} or more units`;

export const stockStates = {
  IN_STOCK: ["In stock", "success"],
  LOW_STOCK: ["Low stock", "warning"],
  OUT_OF_STOCK: ["Out of stock", "error"],
  UNAVAILABLE: ["Unavailable", ""],
};

export function isStockQuantity(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function classifyStock(value) {
  if (!isStockQuantity(value)) return "UNAVAILABLE";
  if (value === 0) return "OUT_OF_STOCK";
  return value <= LOW_STOCK_MAX ? "LOW_STOCK" : "IN_STOCK";
}

export function sumStock(rows) {
  if (!rows.every(row => isStockQuantity(row.stock))) return null;
  return rows.reduce((sum, row) => sum + row.stock, 0);
}
