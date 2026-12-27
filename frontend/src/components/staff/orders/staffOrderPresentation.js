import { nextStatusMap } from "./staffOrders.helpers";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat();
const hasMoney = value => (typeof value === "number" || (typeof value === "string" && value.trim() !== ""))
  && Number.isFinite(Number(value));

export const money = value => hasMoney(value) ? currency.format(Number(value)) : "Not recorded";
export const count = value => Number.isInteger(value) && value >= 0 ? integer.format(value) : "Unavailable";
export const lineTotal = item => item.lineTotal ?? (hasMoney(item.price) && Number.isSafeInteger(item.quantity)
  && Number.isSafeInteger(Number(item.price) * item.quantity) ? Number(item.price) * item.quantity : null);

export const actions = {
  PREPARING: { label: "Start preparing", detail: "Move the order into preparation." },
  SHIPPED: { label: "Mark shipped", detail: "Record that the order has been dispatched." },
  COMPLETED: { label: "Complete order", detail: "Confirm fulfillment is complete." },
  CANCELLED: { label: "Cancel order", detail: "Cancel the order and let the server process any held allocation." },
  RETURN: { label: "Confirm return", detail: "Confirm the whole order was physically received and verified resellable. Refunds and rewards are handled separately." },
};

export function eligibleActions(order) {
  const { status, inventoryAllocationState: inventory, promotionAllocationState: promotion,
    paymentMethod, paymentStatus, receiptRecorded, reconciliationRequired, canRetryPayment } = order;
  if (status === "CANCELLED" && inventory === "RETURN_PENDING" && order.canConfirmReturn === true) return ["RETURN"];
  if (reconciliationRequired !== false || inventory === "LEGACY_UNKNOWN" || promotion === "LEGACY_UNKNOWN"
    || !inventory || !promotion) return [];

  return (nextStatusMap[status] ?? []).filter(action => {
    if (action !== "CANCELLED") {
      return inventory === "COMMITTED" && (paymentMethod !== "VNPAY" || paymentStatus === "PAID");
    }
    if (status === "SHIPPED") return inventory === "COMMITTED";
    if (receiptRecorded !== false || !["NONE", "RESERVED", "COMMITTED"].includes(inventory)) return false;
    return inventory !== "RESERVED" || paymentMethod !== "VNPAY" || canRetryPayment === true;
  });
}

export const requiresCodReceipt = (action, order) => action === "COMPLETED" &&
  order.paymentMethod === "COD" && order.paymentStatus !== "PAID";

export function actionDescription(action, order) {
  if (action === "CANCELLED" && order.status === "SHIPPED") return "Cancel this shipment and record that a physical return is pending. This does not issue a refund.";
  if (requiresCodReceipt(action, order)) {
    return order.deliveryMethod === "PICKUP"
      ? "Confirm pickup is complete and payment was received at the store. The server records the payment."
      : "Confirm delivery is complete and cash payment was received. The server records the payment.";
  }
  return actions[action].detail;
}
