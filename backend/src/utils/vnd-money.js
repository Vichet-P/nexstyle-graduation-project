import { Prisma } from "@prisma/client";

const { Decimal } = Prisma;
const MAX_SAFE = new Decimal(Number.MAX_SAFE_INTEGER);
const ZERO = new Decimal(0);

const decimalFromValue = (value) => {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) ||
    (typeof value === "number" && !Number.isFinite(value)) ||
    (typeof value !== "string" && typeof value !== "number" &&
      !(value instanceof Decimal))
  ) {
    throw new RangeError("INVALID_VND_AMOUNT");
  }

  let result;
  try {
    result = new Decimal(value);
  } catch {
    throw new RangeError("INVALID_VND_AMOUNT");
  }
  if (!result.isFinite() || result.isNegative() || result.gt(MAX_SAFE)) {
    throw new RangeError("INVALID_VND_AMOUNT");
  }
  return result;
};

// The NexStyle storefront uses whole Vietnamese dong (VND), not cents.
export const asVnd = (value) => {
  const amount = decimalFromValue(value);
  if (!amount.isInteger()) throw new RangeError("INVALID_VND_AMOUNT");
  return amount;
};

// Add whole-VND values without floating-point accumulation. The result
// must also remain representable as an exact JavaScript number for the API.
export const addVnd = (left, right) => asVnd(asVnd(left).add(asVnd(right)));

// Preserve existing JSON / Prisma Float API contracts until the DB migration.
export const vndNumber = (value) => asVnd(value).toNumber();

export const salePriceVnd = (product) => {
  const price = asVnd(product?.price);
  if (!price.gt(0)) throw new RangeError("INVALID_PRODUCT_PRICE");
  if (product?.discountPrice === null || product?.discountPrice === undefined) {
    return price;
  }
  const discountPrice = asVnd(product.discountPrice);
  return discountPrice.gt(0) && discountPrice.lt(price) ? discountPrice : price;
};

export const lineTotalVnd = (price, quantity) => {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new RangeError("INVALID_ITEM_QUANTITY");
  }
  return asVnd(asVnd(price).mul(quantity));
};

export const discountVnd = (subtotal, discountType, value) => {
  const base = asVnd(subtotal);
  if (discountType === "FREE_SHIPPING") return ZERO;
  let discount;
  if (discountType === "PERCENT") {
    const percentage = decimalFromValue(value);
    if (percentage.gt(100)) throw new RangeError("INVALID_DISCOUNT_PERCENT");
    // Documented rule: half-up to the nearest whole VND.
    discount = base.mul(percentage).div(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  } else if (discountType === "FIXED_AMOUNT") {
    discount = asVnd(value);
  } else {
    throw new RangeError("INVALID_DISCOUNT_TYPE");
  }
  return asVnd(Decimal.min(base, discount));
};

export const finalTotalVnd = (subtotal, shippingFee, discount) => {
  const total = asVnd(subtotal).add(asVnd(shippingFee)).sub(asVnd(discount));
  return asVnd(Decimal.max(ZERO, total));
};

// VNPay requires the number of Vietnamese dong multiplied by 100.
// The resulting encoded value must be an exact safe JavaScript integer.
export const toVnpayAmount = (amount) => {
  const vnd = asVnd(amount);
  if (vnd.lte(0)) throw new RangeError("INVALID_VND_AMOUNT");
  const encoded = vnd.mul(100);
  if (encoded.gt(MAX_SAFE)) {
    throw new RangeError("VNPAY_AMOUNT_OUT_OF_RANGE");
  }
  return encoded.toNumber();
};

// Compare the received query field as an integer, without floating-point coercion.
// Call this only after verifying the VNPay callback signature.
export const matchesVnpayAmount = (orderAmount, receivedAmount) => {
  if (typeof receivedAmount !== "string" || !/^\d+$/.test(receivedAmount)) {
    return false;
  }
  try {
    return BigInt(receivedAmount) === BigInt(toVnpayAmount(orderAmount));
  } catch {
    return false;
  }
};
