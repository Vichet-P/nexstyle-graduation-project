import {
  checkoutService,
  createOrderService,
  getMyOrdersService,
  getOrderByIdService,
  cancelOrderService,
  ORDER_ERRORS,
} from "../services/order.service.js";

const ERROR_MESSAGES = {
  ...{"LEGACY_ALLOCATION_REVIEW_REQUIRED":"This order needs an administrator to verify its allocation history.","RESERVATION_EXPIRED":"This reservation has expired. Please create a new order.","PAYMENT_REQUIRES_RECONCILIATION":"A payment was received. Please contact support; do not pay again.","LATE_PAYMENT_REQUIRES_RECONCILIATION":"Payment arrived after the reservation deadline and requires manual review.","ALLOCATION_NOT_SETTLEABLE":"This allocation cannot be fulfilled automatically.","PROMOTION_ALLOCATION_INVALID":"Promotion allocation needs administrative review.","INVENTORY_RESTORE_FAILED":"Inventory could not be restored. No changes were committed.","SIZE_NOT_FOUND":"An ordered product size is missing. No changes were committed.","RETURN_NOT_PENDING":"This order is not awaiting a return, or its return was already confirmed.","EVIDENCE_REQUIRED":"Provide an evidence note of 10 to 2000 characters.","INVALID_CLASSIFICATION":"The selected allocation classification is not valid for this order.","LEGACY_ALREADY_CLASSIFIED":"This order has already been classified.","VERIFIED_RECEIPT_REQUIRED":"No verified successful payment receipt exists.","RETURN_CONFIRMATION_REQUIRED":"Confirm that the entire order was physically received and is resellable.","ORDER_NOT_CANCELLABLE":"This order cannot be cancelled.","UNSUPPORTED_PAYMENT_METHOD":"Only COD and VNPay checkout are currently supported."},
  [ORDER_ERRORS.CART_EMPTY]: "Your cart is empty.",
  [ORDER_ERRORS.SIZE_NOT_FOUND]: "Product size no longer exists.",
  [ORDER_ERRORS.VARIANT_RESELECTION_REQUIRED]: "Review your cart and select the color and size again.",
  [ORDER_ERRORS.INSUFFICIENT_STOCK]: "Insufficient stock.",
  [ORDER_ERRORS.ORDER_NOT_FOUND]: "Order not found.",
  [ORDER_ERRORS.ORDER_NOT_CANCELLABLE]: "This order can no longer be cancelled.",

  [ORDER_ERRORS.ADDRESS_REQUIRED]: "Delivery address is required.",

  [ORDER_ERRORS.PROMO_NOT_FOUND]: "Promo code not found.",
  [ORDER_ERRORS.PROMO_INACTIVE]: "Promo code is inactive.",
  [ORDER_ERRORS.PROMO_NOT_STARTED]: "Promo code is not active yet.",
  [ORDER_ERRORS.PROMO_EXPIRED]: "Promo code has expired.",
  [ORDER_ERRORS.PROMO_USAGE_LIMIT_REACHED]:
    "Promo code usage limit reached.",
  [ORDER_ERRORS.PROMO_MINIMUM_ORDER_NOT_MET]:
    "Order total does not meet the promo minimum.",
};

const ERROR_STATUS = {
  [ORDER_ERRORS.CART_EMPTY]: 400,
  [ORDER_ERRORS.SIZE_NOT_FOUND]: 400,
  [ORDER_ERRORS.VARIANT_RESELECTION_REQUIRED]: 409,
  [ORDER_ERRORS.INSUFFICIENT_STOCK]: 400,
  [ORDER_ERRORS.ORDER_NOT_FOUND]: 404,
  [ORDER_ERRORS.ORDER_NOT_CANCELLABLE]: 400,

  [ORDER_ERRORS.ADDRESS_REQUIRED]: 400,

  [ORDER_ERRORS.PROMO_NOT_FOUND]: 400,
  [ORDER_ERRORS.PROMO_INACTIVE]: 400,
  [ORDER_ERRORS.PROMO_NOT_STARTED]: 400,
  [ORDER_ERRORS.PROMO_EXPIRED]: 400,
  [ORDER_ERRORS.PROMO_USAGE_LIMIT_REACHED]: 400,
  [ORDER_ERRORS.PROMO_MINIMUM_ORDER_NOT_MET]: 400,
};

const allowedPaymentMethods = ["COD", "VNPAY"];
const allowedDeliveryMethods = ["DELIVERY", "PICKUP"];
const allowedContactMethods = ["PHONE", "TELEGRAM", "WHATSAPP"];

/**
 * Centralized domain error responder.
 * Returns true if the error was a known domain error and a response was sent.
 */
const handleDomainError = (error, res) => {
  const message = ERROR_MESSAGES[error.message];
  const status = ERROR_STATUS[error.message] || (message ? 400 : undefined);

  if (message && status) {
    res.status(status).json({
      success: false,
      message,
    });

    return true;
  }

  return false;
};

const normalizeUpperText = (value) => {
  const text = String(value || "").trim();

  if (!text) return "";

  return text.toUpperCase();
};

// ======================================================
// Checkout Preview
// ======================================================

export const checkout = async (req, res) => {
  try {
    const result = await checkoutService(req.user.id);

    return res.status(200).json({
      success: true,
      checkout: result,
    });
  } catch (error) {
    console.error(error);

    if (handleDomainError(error, res)) return;

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ======================================================
// Create Order
// ======================================================

export const createOrder = async (req, res) => {
  try {
    const {
      paymentMethod,
      promoCode,
      note,
      deliveryMethod,
      shippingName,
      shippingPhone,
      shippingAddress,
      saveAddressToProfile,
      contactMethod,
      contactValue,
    } = req.body;

    const normalizedPaymentMethod = normalizeUpperText(paymentMethod);

    if (!normalizedPaymentMethod) {
      return res.status(400).json({
        success: false,
        message: "Payment method is required.",
      });
    }

    if (!allowedPaymentMethods.includes(normalizedPaymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method.",
      });
    }

    const normalizedDeliveryMethod = normalizeUpperText(deliveryMethod);

    if (
      normalizedDeliveryMethod &&
      !allowedDeliveryMethods.includes(normalizedDeliveryMethod)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid delivery method.",
      });
    }

    const normalizedContactMethod = normalizeUpperText(contactMethod);

    if (
      normalizedContactMethod &&
      !allowedContactMethods.includes(normalizedContactMethod)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid contact method.",
      });
    }

    const order = await createOrderService(req.user.id, {
      paymentMethod: normalizedPaymentMethod,
      promoCode,
      note,

      deliveryMethod: normalizedDeliveryMethod || undefined,

      shippingName,
      shippingPhone,
      shippingAddress,
      saveAddressToProfile: Boolean(saveAddressToProfile),

      contactMethod: normalizedContactMethod || undefined,
      contactValue,
    });

    return res.status(201).json({
      success: true,
      order,
    });
  } catch (error) {
    console.error(error);

    if (handleDomainError(error, res)) return;

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ======================================================
// My Orders
// ======================================================

export const getMyOrders = async (req, res) => {
  try {
    const orders = await getMyOrdersService(req.user.id);

    return res.status(200).json({
      success: true,
      orders,
    });
  } catch (error) {
    console.error(error);

    if (handleDomainError(error, res)) return;

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ======================================================
// Order Detail
// ======================================================

export const getOrderById = async (req, res) => {
  try {
    const order = await getOrderByIdService(req.params.id, req.user.id);

    return res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    console.error(error);

    if (handleDomainError(error, res)) return;

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ======================================================
// Cancel Order
// ======================================================

export const cancelOrder = async (req, res) => {
  try {
    const order = await cancelOrderService(req.params.id, req.user.id);

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully.",
      order,
    });
  } catch (error) {
    console.error(error);

    if (handleDomainError(error, res)) return;

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
