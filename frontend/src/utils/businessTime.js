export const BUSINESS_TIME_ZONE = "Asia/Ho_Chi_Minh";
const DAY_MS = 86_400_000;
const OFFSET_MS = 7 * 60 * 60 * 1000;
const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;
const wallTimePattern = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/;

function shiftedInstant(value) {
  if (value == null || value === "") return null;
  // Accept explicit instants and interpret legacy offset-free wall times in Vietnam.
  const timestamp = typeof value === "string" && wallTimePattern.test(value) ? value + "+07:00" : value;
  const instant = new Date(timestamp);
  return Number.isFinite(instant.getTime()) ? new Date(instant.getTime() + OFFSET_MS) : null;
}

export function calendarDate(key) {
  if (!dateKeyPattern.test(key)) return null;
  const date = new Date(key + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? date : null;
}

export function businessDateKey(value) {
  return shiftedInstant(value)?.toISOString().slice(0, 10) ?? "";
}

export function workDateKey(value) {
  if (typeof value === "string" && dateKeyPattern.test(value)) return calendarDate(value) ? value : "";
  return businessDateKey(value);
}

export function moveDate(key, days) {
  const date = calendarDate(key);
  return date ? new Date(date.getTime() + days * DAY_MS).toISOString().slice(0, 10) : "";
}

export function startOfWeek(key) {
  const date = calendarDate(key);
  return date ? moveDate(key, -((date.getUTCDay() + 6) % 7)) : "";
}

export function businessDayRange(now) {
  const today = businessDateKey(now);
  const start = Date.parse(today + "T00:00:00+07:00");
  return [start, start + DAY_MS];
}

export function businessTimeInput(value) {
  return shiftedInstant(value)?.toISOString().slice(0, 16) ?? "";
}

export function serializeBusinessTime(value) {
  const parts = wallTimePattern.exec(value);
  if (!parts || !calendarDate(parts[1])) return null;
  return new Date(value + "+07:00").toISOString();
}
