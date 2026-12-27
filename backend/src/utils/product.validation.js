import {
  productDiscountPriceVnd,
  productPriceVnd,
} from "./product-pricing.js";

export const validateProductInput = ({
  name,
  description,
  price,
  discountPrice,
  discountPercent,
  stock,
  categoryId,
}) => {
  const errors = {};

  if (typeof name !== "string" || name.trim().length < 2) {
    errors.name = "Product name must be at least 2 characters";
  }

  if (typeof description !== "string" || description.trim().length < 5) {
    errors.description = "Description must be at least 5 characters";
  }

  let normalizedPrice;
  try {
    normalizedPrice = productPriceVnd(price);
  } catch {
    errors.price = "Price must be a positive whole-VND amount";
  }

  if (normalizedPrice !== undefined) {
    try {
      productDiscountPriceVnd(normalizedPrice, {
        discountPercent,
        discountPrice,
      });
    } catch (error) {
      if (error.message === "INVALID_DISCOUNT_PERCENT") {
        errors.discountPercent = "Discount percent must produce a valid whole-VND sale price";
      } else {
        errors.discountPrice = "Discount price must be a positive whole-VND amount below regular price";
      }
    }
  }

  if (typeof stock === "boolean" || stock === null ||
      stock === undefined || String(stock).trim() === "" ||
      !Number.isSafeInteger(Number(stock)) || Number(stock) < 0) {
    errors.stock = "Stock must be a nonnegative whole number";
  }

  if (typeof categoryId === "boolean" || categoryId === null ||
      categoryId === undefined || String(categoryId).trim() === "" ||
      !Number.isSafeInteger(Number(categoryId)) || Number(categoryId) <= 0) {
    errors.categoryId = "Category must be a positive integer";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};
