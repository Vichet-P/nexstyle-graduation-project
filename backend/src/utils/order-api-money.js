import { Prisma } from "@prisma/client";
import { vndNumber } from "./vnd-money.js";
import { productMoneyForApi } from "./product-api-money.js";

const ORDER_MONEY_FIELDS = [
  "subtotalAmount",
  "discountAmount",
  "shippingFee",
  "totalAmount",
];

const convertVndFields = (source, fields) => {
  const result = { ...source };

  for (const field of fields) {
    if (result[field] !== null && result[field] !== undefined) {
      result[field] = vndNumber(result[field]);
    }
  }

  return result;
};

// Discount values may represent either VND or percentages.
// This conversion is only for JSON responses, not calculations.
const discountForApi = (value) => {
  const amount = new Prisma.Decimal(value);

  if (
    !amount.isFinite() ||
    amount.abs().gt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new RangeError("INVALID_DISCOUNT_VALUE");
  }

  return amount.toNumber();
};

export const orderMoneyForApi = (order) => {
  if (!order) return order;

  const result = convertVndFields(order, ORDER_MONEY_FIELDS);

  if (order.promoCode) {
    result.promoCode = {
      ...order.promoCode,
      discountValue: discountForApi(
        order.promoCode.discountValue
      ),
      minimumOrderAmount: vndNumber(
        order.promoCode.minimumOrderAmount
      ),
    };
  }

  if (Array.isArray(order.items)) {
    result.items = order.items.map((item) => {
      const converted = convertVndFields(item, [
        "price",
        "lineTotal",
      ]);

      if (item.product && item.product.price !== undefined) {
        converted.product = productMoneyForApi(item.product);
      }

      return converted;
    });
  }

  // Staff order details use `orderItems` rather than customer `items`.
  if (Array.isArray(order.orderItems)) {
    result.orderItems = order.orderItems.map((item) => {
      const converted = convertVndFields(item, ["price", "lineTotal"]);
      if (item.product && item.product.price !== undefined) {
        converted.product = {
          ...item.product,
          price: vndNumber(item.product.price),
          ...(item.product.discountPrice != null && {
            discountPrice: vndNumber(item.product.discountPrice),
          }),
        };
      }
      return converted;
    });
  }

  return result;
};
