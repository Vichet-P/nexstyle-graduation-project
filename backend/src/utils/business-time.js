export const BUSINESS_TIME_ZONE = "Asia/Ho_Chi_Minh";
export const DAY_MS = 86_400_000;
const businessOffset = "+07:00";
const offsetMs = 7 * 60 * 60 * 1000;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timestampPattern = /^(\d{4}-\d{2}-\d{2})[T ]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:?\d{2})?$/i;

function calendarDate(key) {
  if (!datePattern.test(key)) return null;
  const date = new Date(key + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? date : null;
}

// Schedule input accepts UTC/offset instants and legacy offset-free Vietnam wall times.
export function parseBusinessTimestamp(value) {
  if (value instanceof Date || typeof value === "number") {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (calendarDate(text)) return new Date(text + "T00:00:00" + businessOffset);
  const parts = timestampPattern.exec(text);
  if (!parts || !calendarDate(parts[1])) return null;
  const date = new Date(parts[1] + "T" + parts[2] + (parts[3] || businessOffset));
  return Number.isFinite(date.getTime()) ? date : null;
}

export function businessDateKey(instant) {
  return new Date(instant.getTime() + offsetMs).toISOString().slice(0, 10);
}

export function shiftDateKey(key, days) {
  const date = calendarDate(key);
  return new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function businessDayStart(key) {
  return new Date(key + "T00:00:00" + businessOffset);
}

export function businessPeriod(period, now = new Date()) {
  const today = businessDateKey(now);
  const date = calendarDate(today);
  let start;
  let end;
  switch (period) {
    case "today":
      start = today;
      end = shiftDateKey(start, 1);
      break;
    case "week":
      start = shiftDateKey(today, -((date.getUTCDay() + 6) % 7));
      end = shiftDateKey(start, 7);
      break;
    case "month":
      start = today.slice(0, 7) + "-01";
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 1);
      end = date.toISOString().slice(0, 10);
      break;
    case "year":
      start = today.slice(0, 4) + "-01-01";
      date.setUTCMonth(0, 1);
      date.setUTCFullYear(date.getUTCFullYear() + 1);
      end = date.toISOString().slice(0, 10);
      break;
    default:
      return null;
  }
  return { gte: businessDayStart(start), lt: businessDayStart(end) };
}
