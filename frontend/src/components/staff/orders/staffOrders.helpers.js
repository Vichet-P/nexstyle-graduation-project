import { BUSINESS_TIME_ZONE } from "../../../utils/businessTime";
export const statusOptions = [
  "ALL",
  "PENDING",
  "PREPARING",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
];

export const nextStatusMap = {
  PENDING: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED"],
  SHIPPED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export const emptyPagination = {
  page: 1,
  limit: 8,
  total: 0,
  pages: 1,
};

export const emptyStatusCounts = {
  all: 0,
  pending: 0,
  preparing: 0,
  shipped: 0,
  completed: 0,
  cancelled: 0,
};

export const buildOrderParams = ({ page, statusFilter, appliedSearch }) => {
  const params = {
    page,
    limit: 8,
  };

  if (statusFilter !== "ALL") {
    params.status = statusFilter;
  }

  if (String(appliedSearch || "").trim()) {
    params.search = String(appliedSearch).trim();
  }

  return params;
};

export const getStatusClass = (status) => {
  if (status === "PENDING") return "bg-yellow-50 text-yellow-700 ring-yellow-100";
  if (status === "PREPARING") return "bg-blue-50 text-blue-700 ring-blue-100";
  if (status === "SHIPPED") return "bg-purple-50 text-purple-700 ring-purple-100";
  if (status === "COMPLETED") return "bg-green-50 text-green-700 ring-green-100";
  if (status === "CANCELLED") return "bg-red-50 text-red-700 ring-red-100";

  return "bg-gray-50 text-gray-700 ring-gray-100";
};

export const getPaymentClass = (status) => {
  if (status === "PAID") return "bg-green-50 text-green-700 ring-green-100";
  if (status === "FAILED") return "bg-red-50 text-red-700 ring-red-100";

  return "bg-gray-50 text-gray-700 ring-gray-100";
};

export const formatDate = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "N/A";

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: BUSINESS_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const getCustomerName = (order) => {
  return order?.user?.name || order?.shippingName || "Customer";
};

export const getCustomerEmail = (order) => {
  return order?.user?.email || order?.shippingEmail || "N/A";
};

export const getCustomerPhone = (order) => {
  return order?.shippingPhone || order?.user?.phone || "N/A";
};

export const getShippingAddress = (order) => {
  return order?.shippingAddress || "N/A";
};

export const getPaymentMethodLabel = (method) => {
  return method || "N/A";
};

export const getItemsCount = (order) => {
  return (
    Number(order?._count?.orderItems || 0) ||
    Number(order?.itemsCount || 0) ||
    Number(order?.orderItems?.length || 0) ||
    Number(order?.items?.length || 0)
  );
};

export const getOrderItems = (order) => {
  return order?.orderItems || order?.items || [];
};

export const getLineTotal = (item) => {
  return Number(
    item.lineTotal ||
      item.totalPrice ||
      item.subtotal ||
      Number(item.price || item.product?.price || 0) * Number(item.quantity || 0),
  );
};

export const getOrderItemImage = (item) => {
  return (
    item.image ||
    item.product?.images?.[0]?.imageUrl ||
    item.product?.images?.[0]?.url ||
    null
  );
};

export const getOrderItemName = (item) => {
  return item.name || item.product?.name || "Product";
};

export const getOrderItemSize = (item) => {
  return item.size || item.productSize || item.variant?.size || "N/A";
};

export const getDeliveryLabel = (method) => {
  if (method === "PICKUP") return "PICKUP";
  return "DELIVERY";
};

export const getContactLabel = (method) => {
  if (method === "TELEGRAM") return "Telegram";
  if (method === "WHATSAPP") return "WhatsApp";
  return "Phone Call";
};

export const getContactValue = (order) => {
  return order?.contactValue || getCustomerPhone(order);
};

export const getOrderSubtotal = (order) => {
  return Number(order?.subtotalAmount || order?.subtotal || order?.totalAmount || 0);
};

export const getOrderDiscount = (order) => {
  return Number(order?.discountAmount || order?.discount || 0);
};

export const getOrderShippingFee = (order) => {
  return Number(order?.shippingFee || 0);
};

export const getOrderTotal = (order) => {
  return Number(order?.totalAmount || order?.total || 0);
};

export const getPromoCode = (order) => {
  const promoCode = order?.promoCodeSnapshot || order?.promoCode;

  if (!promoCode) return "N/A";
  if (typeof promoCode === "string") return promoCode;

  return promoCode.code || promoCode.name || "Applied";
};

export const getStatusCount = (status, statusCounts = emptyStatusCounts) => {
  if (status === "ALL") return statusCounts.all;
  if (status === "PENDING") return statusCounts.pending;
  if (status === "PREPARING") return statusCounts.preparing;
  if (status === "SHIPPED") return statusCounts.shipped;
  if (status === "COMPLETED") return statusCounts.completed;
  if (status === "CANCELLED") return statusCounts.cancelled;

  return 0;
};
