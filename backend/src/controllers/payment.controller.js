import {
  wantsPaymentHtml,
  sendPaymentReturnHtml,
  redirectToOrderPage,
} from "../utils/payment-return.js";
import {
  createVnpayPaymentService,
  handleVnpayIpnService,
  handleVnpayReturnService,
} from "../services/payment.service.js";

const handleControllerError = (res, error) => {
  console.error("[Payment Controller Error]", error);

  const messages = {
    ...{"LEGACY_ALLOCATION_REVIEW_REQUIRED":"This order needs an administrator to verify its allocation history.","RESERVATION_EXPIRED":"This reservation has expired. Please create a new order.","PAYMENT_REQUIRES_RECONCILIATION":"A payment was received. Please contact support; do not pay again.","LATE_PAYMENT_REQUIRES_RECONCILIATION":"Payment arrived after the reservation deadline and requires manual review.","ALLOCATION_NOT_SETTLEABLE":"This allocation cannot be fulfilled automatically.","PROMOTION_ALLOCATION_INVALID":"Promotion allocation needs administrative review.","INVENTORY_RESTORE_FAILED":"Inventory could not be restored. No changes were committed.","SIZE_NOT_FOUND":"An ordered product size is missing. No changes were committed.","RETURN_NOT_PENDING":"This order is not awaiting a return, or its return was already confirmed.","EVIDENCE_REQUIRED":"Provide an evidence note of 10 to 2000 characters.","INVALID_CLASSIFICATION":"The selected allocation classification is not valid for this order.","LEGACY_ALREADY_CLASSIFIED":"This order has already been classified.","VERIFIED_RECEIPT_REQUIRED":"No verified successful payment receipt exists.","RETURN_CONFIRMATION_REQUIRED":"Confirm that the entire order was physically received and is resellable.","ORDER_NOT_CANCELLABLE":"This order cannot be cancelled.","UNSUPPORTED_PAYMENT_METHOD":"Only COD and VNPay checkout are currently supported."},
    ORDER_NOT_FOUND: "The specified order was not found or access is denied.",

    ORDER_ALREADY_PAID: "This order has already been paid.",

    ORDER_CANCELLED: "Cannot generate a payment link for a cancelled order.",

    INVALID_SIGNATURE: "Payment signature is invalid.",

    PAYMENT_REQUIRES_RECONCILIATION: "A payment was already received. Please contact support; do not pay again.",

    PRODUCT_NOT_FOUND: "One or more products no longer exist.",

    INSUFFICIENT_STOCK: "One or more products are out of stock.",
  };

  if (messages[error.message]) {
    return res.status(400).json({
      success: false,
      message: messages[error.message],
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
};

export const createVnpayPayment = async (req, res) => {
  try {
    const { orderId } = req.body;

    if (!orderId || isNaN(Number(orderId))) {
      return res.status(400).json({
        success: false,
        message: "A valid numeric Order ID is required.",
      });
    }

    const data = await createVnpayPaymentService(orderId, req.user.id, req.ip);

    return res.status(200).json({
      success: true,
      ...data,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

export const handleVnpayIpn = async (req, res) => {
  try {
    const result = await handleVnpayIpnService(req.query);

    return res.status(200).json(result);
  } catch (error) {
    console.error("[IPN Error]", error);

    return res.status(200).json({
      RspCode: "99",
      Message: "Unknown error",
    });
  }
};

export const handleVnpayReturn = async (req, res) => {
  try {
    const data = await handleVnpayReturnService(req.query);

    if (wantsPaymentHtml(req)) {
      // Automatically redirect successfully settled payments.
      if (redirectToOrderPage(res, data)) {
        return;
      }

      // Preserve the existing page for unsuccessful or review-required payments.
      return sendPaymentReturnHtml(res, data);
    }

    return res.status(200).json({
      success: true,
      ...data,
    });
  } catch (error) {
    if (wantsPaymentHtml(req)) {
      return sendPaymentReturnHtml(
        res,
        {},
        error.message === "INVALID_SIGNATURE" ? 400 : 500
      );
    }

    return handleControllerError(res, error);
  }
};