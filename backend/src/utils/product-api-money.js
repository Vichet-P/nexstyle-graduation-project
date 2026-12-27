import { vndNumber } from "./vnd-money.js";

// Preserve the existing numeric JSON contract for product prices.
// Use for API responses, not for exact monetary calculations.
export const productMoneyForApi = (product) => {
  if (!product) return product;

  return {
    ...product,
    price: vndNumber(product.price),
    discountPrice:
      product.discountPrice == null ? null : vndNumber(product.discountPrice),
  };
};
