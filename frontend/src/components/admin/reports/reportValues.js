import { orderMoney } from "../../../utils/orderPresentation";

const integerFormat = new Intl.NumberFormat("en");

export function reportNumber(value) {
  if (value == null || (typeof value !== "number" && typeof value !== "string") ||
      String(value).trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function reportCount(value) {
  const number = reportNumber(value);
  return Number.isSafeInteger(number) && number >= 0 ? integerFormat.format(number) : "Unavailable";
}

export function reportMoney(value) {
  const amount = reportNumber(value);
  return amount === null ? "Unavailable" : orderMoney(amount);
}

