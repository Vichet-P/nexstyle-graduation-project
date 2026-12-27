const PAYMENT_METHODS = ["COD", "KHQR", "VISA"];

export const validateCreateOrderInput = (data) => {
  const errors = {};
  const paymentMethod =
    typeof data.paymentMethod === "string"
      ? data.paymentMethod.trim().toUpperCase()
      : data.paymentMethod;

  if (!paymentMethod) {
    errors.paymentMethod = "Payment method is required.";
  } else if (!PAYMENT_METHODS.includes(paymentMethod)) {
    errors.paymentMethod = "Invalid payment method";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

export const ORDER_STATUSES = Object.freeze([
  "PENDING",
  "PREPARING",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
]);

export const validateOrderStatus = (status) => {
  const errors = {};
  const normalizedStatus =
    typeof status === "string" ? status.trim().toUpperCase() : status;

  if (!normalizedStatus) {
    errors.status = "Status is required.";
  } else if (!ORDER_STATUSES.includes(normalizedStatus)) {
    errors.status = "Invalid order status.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};