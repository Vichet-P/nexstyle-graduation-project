const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 2 });

const number = new Intl.NumberFormat();
export const count = value => Number.isInteger(value) && value >= 0 ? number.format(value) : "Unavailable";
export const amount = value => (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) && Number.isFinite(Number(value))
  ? Number(value) : null;
export const money = value => amount(value) === null ? "Unavailable" : currency.format(value);
export const queueHref = status => `/staff/orders?status=${status}`;
export const isWaiting = message => message.isReadByStaff === false && !message.staffReply;
