import { BUSINESS_TIME_ZONE } from "../../../utils/businessTime";
const dateFormat = new Intl.DateTimeFormat("vi-VN", { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium", timeStyle: "short" });
const positiveId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

export function notificationDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? { iso: date.toISOString(), label: dateFormat.format(date) } : null;
}

// Translate known legacy links into Admin routes. Never pass the stored URL
// or any unrelated query parameter through to the router.
export function adminNotificationDestination({ type, entityType, entityId, actionUrl }) {
  const kind = type?.startsWith("ORDER_") ? "ORDER"
    : type?.startsWith("SUPPORT_") ? "SUPPORT"
    : type === "LOW_STOCK" ? "INVENTORY" : entityType;
  const url = actionUrl || "";
  const order = /^\/(?:staff|admin)\/orders\/?(?:\?(?:orderId|search)=([1-9]\d*))?$/.exec(url);
  const ticket = /^\/(?:staff|admin)\/support(?:\/([1-9]\d*))?\/?$/.exec(url);
  const inventory = /^\/(?:staff|admin)\/inventory\/?$/.test(url);
  const route = order ? "ORDER" : ticket ? "SUPPORT" : inventory ? "INVENTORY" : null;
  if (url && (!route || (kind && route !== kind))) return null;

  const resource = kind || route;
  if (resource === "INVENTORY") return { to: "/admin/inventory", label: "Review stock" };
  const linkId = order?.[1] ?? ticket?.[1];
  const id = entityId ?? linkId;
  if (id != null && (!/^[1-9]\d*$/.test(String(id)) || Number(id) > 2147483647 ||
    (linkId && String(id) !== linkId))) return null;
  if (resource === "ORDER") return id
    ? { to: "/admin/orders?orderId=" + id, label: "View order" }
    : { to: "/admin/orders", label: "View orders" };
  if (resource === "SUPPORT") return { to: "/admin/support" + (id ? "/" + id : ""), label: "Open support" };
  return null;
}

export function staffNotificationDestination(notification, moduleStatus) {
  const type = notification.type ?? "";
  const { entityId } = notification;
  let target = notification.actionUrl;
  if (!target && positiveId(entityId)) {
    if (type.startsWith("ORDER")) target = `/staff/orders?search=${Number(entityId)}`;
    if (type.startsWith("SUPPORT")) target = `/staff/support/${Number(entityId)}`;
  }

  if (typeof target !== "string" || !target.startsWith("/staff/") || target.includes("\\")) return null;
  const { pathname, search, hash } = new URL(target, "https://nexstyle.invalid");
  const path = pathname.replace(/\/$/, "");
  let module;
  let label;
  if (path === "/staff/orders") [module, label] = ["orders", "View order"];
  else if (/^\/staff\/support(?:\/[1-9]\d*)?$/.test(path)) [module, label] = ["support", "Open support"];
  else if (path === "/staff/inventory") [module, label] = ["inventory", "Review stock"];
  else if (path === "/staff/schedule") label = "View schedule";
  else if (path === "/staff/profile") label = "View profile";
  else return null;

  return !module || moduleStatus?.(module) === "allowed" ? { to: path + search + hash, label } : null;
}
