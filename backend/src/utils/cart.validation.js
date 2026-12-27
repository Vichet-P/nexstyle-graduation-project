const isPositiveSafeInteger = (value) => {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    return (
      /^[1-9]\d*$/.test(trimmed) &&
      Number.isSafeInteger(Number(trimmed))
    );
  }

  return false;
};

export const validateCartInput = ({
  productId,
  size,
  productSizeId,
  quantity,
}) => {
  const errors = {};

  if (!isPositiveSafeInteger(productId)) {
    errors.productId = "A valid Product ID is required";
  }

  if (productSizeId !== undefined) {
    if (!isPositiveSafeInteger(productSizeId) || Number(productSizeId) > 2147483647) {
      errors.productSizeId = "A valid variant ID is required";
    }
  } else if (typeof size !== "string" || !size.trim()) {
    errors.size = "Size is required";
  }

  if (!isPositiveSafeInteger(quantity)) {
    errors.quantity =
      "Quantity must be a valid integer greater than 0";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};
