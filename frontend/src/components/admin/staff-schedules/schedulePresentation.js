import { calendarDate, moveDate } from "../../../utils/businessTime";

export const shiftOptions = [
  ["MORNING", "Morning"], ["AFTERNOON", "Afternoon"], ["EVENING", "Evening"], ["FULL_DAY", "Full day"],
];

const dateShort = new Intl.DateTimeFormat(undefined, { timeZone: "UTC", month: "short", day: "numeric" });
const dateFull = new Intl.DateTimeFormat(undefined, { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
const weekday = new Intl.DateTimeFormat(undefined, { timeZone: "UTC", weekday: "short" });

export function weekDays(start) {
  return Array.from({ length: 7 }, (_, index) => {
    const key = moveDate(start, index);
    const date = calendarDate(key);
    return { key, weekday: weekday.format(date), short: dateShort.format(date), full: dateFull.format(date) };
  });
}

export const formatDay = key => key ? dateFull.format(calendarDate(key)) : "Date unavailable";
export const shiftLabel = shift => shiftOptions.find(option => option[0] === shift)?.[1] || shift || "Shift unavailable";
export const accountLabel = user => user?.name?.trim() || "Unknown account";

export function compareSchedules(left, right) {
  const a = Date.parse(left.workDate);
  const b = Date.parse(right.workDate);
  return (Number.isFinite(a) ? a : Infinity) - (Number.isFinite(b) ? b : Infinity) || left.id - right.id;
}
