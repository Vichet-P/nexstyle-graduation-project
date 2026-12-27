import { Prisma } from "@prisma/client";
import { asVnd } from "./vnd-money.js";

const { Decimal } = Prisma;

export const productPriceVnd = (value) => {
  try {
    const price = asVnd(value);
    if (price.lte(0)) throw new Error("Price must be positive");
    return price.toNumber();
  } catch {
    throw new RangeError("INVALID_PRODUCT_PRICE");
  }
};

const parseDiscountPercent = (value) => {
  const text = String(value).trim();
  if (
    (typeof value !== "string" && typeof value !== "number" &&
      !(value instanceof Decimal)) ||
    !/^\d+(?:\.\d+)?$/.test(text)
  ) {
    throw new RangeError("INVALID_DISCOUNT_PERCENT");
  }
  const percent = new Decimal(text);
  if (!percent.isFinite() || percent.lt(0) || percent.gt(100)) {
    throw new RangeError("INVALID_DISCOUNT_PERCENT");
  }
  return percent;
};

// Returns either null (no sale) or a positive, whole-VND sale price.
// Percentage discounts round the *discount* half-up to the nearest VND.
export const productDiscountPriceVnd = (price, data = {}) => {
  const base = new Decimal(productPriceVnd(price));
  const percentProvided =
    data.discountPercent !== undefined &&
    data.discountPercent !== null &&
    data.discountPercent !== "";

  // Preserve existing precedence: a supplied percent overrides a fixed sale price.
  if (percentProvided) {
    const percent = parseDiscountPercent(data.discountPercent);
    if (percent.isZero()) return null;
    const discount = base.mul(percent).div(100)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const salePrice = base.sub(discount);
    if (salePrice.lte(0) || salePrice.gte(base)) {
      throw new RangeError("INVALID_DISCOUNT_PERCENT");
    }
    return salePrice.toNumber();
  }

  if (
    data.discountPrice === undefined ||
    data.discountPrice === null ||
    data.discountPrice === ""
  ) return null;

  let salePrice;
  try {
    salePrice = asVnd(data.discountPrice);
  } catch {
    throw new RangeError("INVALID_DISCOUNT_PRICE");
  }
  if (salePrice.lte(0) || salePrice.gte(base)) {
    throw new RangeError("INVALID_DISCOUNT_PRICE");
  }
  return salePrice.toNumber();
};

// When changing only the base price, existing discounts must still be valid.
export const assertExistingDiscountFits = (price, existingDiscountPrice) => {
  if (existingDiscountPrice !== null && existingDiscountPrice !== undefined) {
    productDiscountPriceVnd(price, { discountPrice: existingDiscountPrice });
  }
};
