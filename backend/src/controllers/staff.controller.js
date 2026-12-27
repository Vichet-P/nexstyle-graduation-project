import {
  getAllOrdersService,
  getCompletionSummaryService,
  getOrderDetailService,
  updateOrderStatusService,
} from "../services/staff.service.js";

import { validateOrderStatus } from "../utils/order.validation.js";

// COMMON ERROR HANDLER
const handleControllerError = (res, error) => {
  console.error("[Staff Error]", error);

  const lifecycleMessages = {"LEGACY_ALLOCATION_REVIEW_REQUIRED":"This order needs an administrator to verify its allocation history.","RESERVATION_EXPIRED":"This reservation has expired. Please create a new order.","PAYMENT_REQUIRES_RECONCILIATION":"A payment was received. Please contact support; do not pay again.","LATE_PAYMENT_REQUIRES_RECONCILIATION":"Payment arrived after the reservation deadline and requires manual review.","ALLOCATION_NOT_SETTLEABLE":"This allocation cannot be fulfilled automatically.","PROMOTION_ALLOCATION_INVALID":"Promotion allocation needs administrative review.","INVENTORY_RESTORE_FAILED":"Inventory could not be restored. No changes were committed.","SIZE_NOT_FOUND":"An ordered product size is missing. No changes were committed.","RETURN_NOT_PENDING":"This order is not awaiting a return, or its return was already confirmed.","EVIDENCE_REQUIRED":"Provide an evidence note of 10 to 2000 characters.","INVALID_CLASSIFICATION":"The selected allocation classification is not valid for this order.","LEGACY_ALREADY_CLASSIFIED":"This order has already been classified.","VERIFIED_RECEIPT_REQUIRED":"No verified successful payment receipt exists.","RETURN_CONFIRMATION_REQUIRED":"Confirm that the entire order was physically received and is resellable.","ORDER_NOT_CANCELLABLE":"This order cannot be cancelled.","UNSUPPORTED_PAYMENT_METHOD":"Only COD and VNPay checkout are currently supported."};
  if(error.message==="FORBIDDEN")return res.status(403).json({success:false,message:"Permission denied"});
  if(lifecycleMessages[error.message])return res.status(400).json({success:false,message:lifecycleMessages[error.message]});

  if(error.message==="PAYMENT_RECEIPT_CONFLICT")return res.status(400).json({success:false,message:"The recorded receipt does not match this order. Manual payment review is required."});

  switch (error.message) {
    case "ORDER_NOT_FOUND":
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });

    case "COD_RECEIPT_CONFIRMATION_REQUIRED":
      return res.status(400).json({
        success: false,
        message: "Confirm receipt of COD payment before completing the order.",
      });

    case "INVALID_STATUS_TRANSITION":
      return res.status(400).json({
        success: false,
        message: "Invalid status transition",
      });

    case "INVALID_STATUS_FILTER":
      return res.status(400).json({
        success: false,
        message:
          "Invalid status filter. Use PENDING, PREPARING, SHIPPED, COMPLETED, CANCELLED, PAID, PENDING, or FAILED.",
      });

    case "INVALID_PAYMENT_STATUS_FILTER":
      return res.status(400).json({
        success: false,
        message: "Invalid payment status filter. Use PENDING, PAID, or FAILED.",
      });

    case "INVALID_DELIVERY_METHOD_FILTER":
      return res.status(400).json({
        success: false,
        message: "Invalid delivery method filter. Use DELIVERY or PICKUP.",
      });

    default:
      return res.status(500).json({
        success: false,
        message: "Internal server error",
      });
  }
};

export const getCompletionSummary = async (_req, res) => {
  try {
    const summary = await getCompletionSummaryService();
    return res.set("Cache-Control", "private, no-store").json({ success: true, ...summary });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// GET ALL ORDERS
export const getAllOrders = async (req, res) => {
  try {
    const result = await getAllOrdersService(req.query);

    return res.status(200).json({
      success: true,
      orders: result.orders,
      pagination: result.pagination,
      statusCounts: result.statusCounts,
      paymentCounts: result.paymentCounts,
      deliveryCounts: result.deliveryCounts,
      filters: result.filters,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// GET ORDER DETAIL
export const getOrderDetail = async (req, res) => {
  try {
    const { id } = req.params;

    if (Number.isNaN(Number(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Order ID",
      });
    }

    const order = await getOrderDetailService(id, req.user.id);

    return res.status(200).json({
      success: true,
      order,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};

// UPDATE STATUS
export const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, codPaymentReceived } = req.body ?? {};
    const normalizedStatus = typeof status === "string" ? status.trim().toUpperCase() : status;

    if (Number.isNaN(Number(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Order ID",
      });
    }

    const { valid, errors } = validateOrderStatus(normalizedStatus);

    if (!valid) {
      return res.status(422).json({
        success: false,
        errors,
      });
    }

    const order = await updateOrderStatusService(id, normalizedStatus, req.user.id, { codPaymentReceived });

    return res.status(200).json({
      success: true,
      message: `Order updated to ${order.status}`,
      order,
    });
  } catch (error) {
    return handleControllerError(res, error);
  }
};
import { confirmReturnService, classifyLegacyService, cancelCapturedService } from "../services/order-lifecycle.service.js";
import { retryRecordedPaymentService } from "../services/payment.service.js";
import { getCommerceReviewService } from "../services/staff.service.js";
import { orderMoneyForApi } from "../utils/order-api-money.js";

const commerceAction = action => async (req,res) => {
  try {
    if(!req.user?.id)return res.status(401).json({success:false,message:"Authentication required"});
    const result=await action(req);
    return res.json({success:true,...result});
  } catch(error) { return handleControllerError(res,error); }
};
export const getCommerceReview = commerceAction(async req => getCommerceReviewService(req.query));
export const confirmReturn = commerceAction(async req => {
  if(req.body.wholeOrderResellable!==true)throw new Error("RETURN_CONFIRMATION_REQUIRED");
  return {order:orderMoneyForApi(await confirmReturnService(Number(req.params.id),req.user.id,req.body.note))};
});
export const classifyLegacy = commerceAction(async req => ({order:orderMoneyForApi(
  await classifyLegacyService(Number(req.params.id),req.user.id,req.body))}));
export const retryRecordedPayment = commerceAction(async req => retryRecordedPaymentService(Number(req.params.id),req.user.id));
export const cancelCapturedOrder = commerceAction(async req => ({order:orderMoneyForApi(
  await cancelCapturedService(Number(req.params.id),req.user.id,req.body.note))}));
