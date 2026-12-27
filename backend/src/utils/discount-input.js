import { Prisma } from "@prisma/client";
import { asVnd, vndNumber } from "./vnd-money.js";

const MAX_PERCENT_DECIMAL_PLACES = 6;

const isNumericInput = (value) =>
  typeof value === "number" ||
  (typeof value === "string" && value.trim() !== "") ||
  value instanceof Prisma.Decimal;

export const isValidVnd = (value, allowZero = false) => {
  if (!isNumericInput(value)) return false;

  try {
    const amount = asVnd(value);
    vndNumber(amount);
    return allowZero || amount.gt(0);
  } catch {
    return false;
  }
};

export const isValidPercent = (value) => {
  if (!isNumericInput(value)) return false;

  try {
    const percent = new Prisma.Decimal(value);

    return (
      percent.isFinite() &&
      percent.gt(0) &&
      percent.lte(100) &&
      percent.decimalPlaces() <= MAX_PERCENT_DECIMAL_PLACES
    );
  } catch {
    return false;
  }
};

export const isPositiveSafeInteger = (value) => {
  if (!isNumericInput(value)) return false;

  const number = Number(value);

  return Number.isSafeInteger(number) && number > 0;
};
