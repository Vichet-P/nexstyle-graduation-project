import { BUSINESS_TIME_ZONE } from "./businessTime";
import { formatCurrency } from "./formatCurrency";

export const ORDER_STATUSES = ["PENDING", "PREPARING", "SHIPPED", "COMPLETED", "CANCELLED"];
export const orderStatusLabels = { PENDING: "Pending", PREPARING: "Preparing", SHIPPED: "Shipped", COMPLETED: "Completed", CANCELLED: "Cancelled" };
export const paymentStatusLabels = { PENDING: "Pending", PAID: "Paid", FAILED: "Failed" };
export const orderDate = value => {
  if (!value || !Number.isFinite(new Date(value).getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("vi-VN", { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
};
// Missing historical values stay missing; do not substitute current catalog prices or zero.
export const orderMoney = value => value === null || value === undefined || value === "" || !Number.isFinite(Number(value))
  ? "Not recorded" : formatCurrency(value);
export const deliveryLabel = value => ({ DELIVERY: "Home delivery", PICKUP: "Store pickup" }[value] || value || "Not recorded");
export const paymentLabel = (method, delivery) => method === "COD"
  ? delivery === "PICKUP" ? "Pay at store" : "Cash on delivery"
  : method === "VNPAY" ? "VNPay" : method || "Not recorded";
export const contactLabel = value => ({ PHONE: "Phone call", TELEGRAM: "Telegram", WHATSAPP: "WhatsApp" }[value] || value || "Not recorded");
export const purchasedVariantLabel = item => [item.colorName, item.size && `Size ${item.size}`].filter(Boolean).join(" · ");
export const orderVariantSummary = items => [...new Set((items || []).map(purchasedVariantLabel).filter(Boolean))].join(", ");
export const lineCountLabel = count => Number.isInteger(count) && count >= 0 ? `${count} order ${count === 1 ? "line" : "lines"}` : "Item count unavailable";
