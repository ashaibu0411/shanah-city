import { addDaysToDateKey, getZonedDateParts, wallClockInTimeZoneToInstant } from "@/lib/denver-time";

export const COUPLE_CALENDAR_RECURRENCES = [
  "none",
  "daily",
  "weekly",
  "biweekly",
  "monthly",
  "yearly",
  "custom",
] as const;

export type CoupleCalendarRecurrenceKind = (typeof COUPLE_CALENDAR_RECURRENCES)[number];
export type CoupleCalendarCustomUnit = "day" | "week" | "month" | "year";

export type CoupleCalendarRecurrenceRule = {
  kind: CoupleCalendarRecurrenceKind;
  interval: number;
  unit: CoupleCalendarCustomUnit;
  endDateKey?: string | null;
};

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatDateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return { year, month, day };
}

export function shiftDateKey(
  startDateKey: string,
  unit: CoupleCalendarCustomUnit,
  steps: number,
  anchorDay: number,
) {
  if (unit === "day") return addDaysToDateKey(startDateKey, steps);
  if (unit === "week") return addDaysToDateKey(startDateKey, steps * 7);
  const { year, month } = parseDateKey(startDateKey);
  if (unit === "month") {
    const total = year * 12 + (month - 1) + steps;
    const nextYear = Math.floor(total / 12);
    const nextMonth = (total % 12) + 1;
    return formatDateKey(nextYear, nextMonth, Math.min(anchorDay, daysInMonth(nextYear, nextMonth)));
  }
  const nextYear = year + steps;
  return formatDateKey(nextYear, month, Math.min(anchorDay, daysInMonth(nextYear, month)));
}

export function parseCoupleRecurrence(value: unknown): CoupleCalendarRecurrenceKind {
  if (
    value === "daily" ||
    value === "weekly" ||
    value === "biweekly" ||
    value === "monthly" ||
    value === "yearly" ||
    value === "custom"
  ) {
    return value;
  }
  return "none";
}

export function recurrenceRuleFromKind(
  kind: CoupleCalendarRecurrenceKind,
  options: { interval?: number; unit?: CoupleCalendarCustomUnit; endDateKey?: string | null } = {},
): CoupleCalendarRecurrenceRule {
  if (kind === "daily") return { kind, interval: 1, unit: "day", endDateKey: options.endDateKey };
  if (kind === "weekly") return { kind, interval: 1, unit: "week", endDateKey: options.endDateKey };
  if (kind === "biweekly") return { kind, interval: 2, unit: "week", endDateKey: options.endDateKey };
  if (kind === "monthly") return { kind, interval: 1, unit: "month", endDateKey: options.endDateKey };
  if (kind === "yearly") return { kind, interval: 1, unit: "year", endDateKey: options.endDateKey };
  const interval = Math.min(30, Math.max(1, Math.floor(options.interval ?? 1)));
  const unit = options.unit === "week" || options.unit === "month" || options.unit === "year" ? options.unit : "day";
  return { kind: kind === "custom" ? "custom" : "none", interval, unit, endDateKey: options.endDateKey };
}

function dateKeyToUtcDay(dateKey: string) {
  const { year, month, day } = parseDateKey(dateKey);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function occurrenceDateKeysInWindow(input: {
  startDateKey: string;
  rule: CoupleCalendarRecurrenceRule;
  fromDateKey: string;
  untilDateKey: string;
  limit?: number;
}) {
  if (!DATE_KEY.test(input.startDateKey) || !DATE_KEY.test(input.fromDateKey) || !DATE_KEY.test(input.untilDateKey)) {
    return [];
  }
  const end = input.rule.endDateKey && DATE_KEY.test(input.rule.endDateKey) ? input.rule.endDateKey : null;
  if (input.rule.kind === "none") {
    const key = input.startDateKey;
    if (key < input.fromDateKey || key > input.untilDateKey) return [];
    if (end && key > end) return [];
    return [key];
  }
  const anchorDay = parseDateKey(input.startDateKey).day;
  const limit = input.limit ?? 800;
  let step = 0;
  if (input.rule.unit === "day" || input.rule.unit === "week") {
    const unitDays = (input.rule.unit === "week" ? 7 : 1) * input.rule.interval;
    const span = dateKeyToUtcDay(input.fromDateKey) - dateKeyToUtcDay(input.startDateKey);
    if (span > 0 && unitDays > 0) step = Math.floor(span / unitDays);
  }
  const keys: string[] = [];
  for (let index = 0; index < limit; index += 1) {
    const key = shiftDateKey(input.startDateKey, input.rule.unit, (step + index) * input.rule.interval, anchorDay);
    if (key > input.untilDateKey) break;
    if (end && key > end) break;
    if (key >= input.startDateKey && key >= input.fromDateKey) keys.push(key);
  }
  return keys;
}

export function occurrenceDateKeys(input: {
  startDateKey: string;
  rule: CoupleCalendarRecurrenceRule;
  untilDateKey: string;
  limit?: number;
}) {
  if (!DATE_KEY.test(input.startDateKey) || !DATE_KEY.test(input.untilDateKey)) return [];
  if (input.rule.kind === "none") {
    return input.startDateKey <= input.untilDateKey ? [input.startDateKey] : [];
  }
  const anchorDay = parseDateKey(input.startDateKey).day;
  const limit = input.limit ?? 800;
  const end = input.rule.endDateKey && DATE_KEY.test(input.rule.endDateKey) ? input.rule.endDateKey : null;
  const keys: string[] = [];
  for (let step = 0; step < limit; step += 1) {
    const key = shiftDateKey(input.startDateKey, input.rule.unit, step * input.rule.interval, anchorDay);
    if (key > input.untilDateKey) break;
    if (end && key > end) break;
    if (key >= input.startDateKey) keys.push(key);
  }
  return keys;
}

export function occurrenceInstant(
  dateKey: string,
  templateStart: Date,
  timezone: string,
  allDay: boolean,
) {
  const parts = getZonedDateParts(templateStart, timezone);
  const time = allDay
    ? "12:00"
    : `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
  return wallClockInTimeZoneToInstant(dateKey, time, timezone);
}

export function parseReminderMinutes(raw: unknown, legacy?: number | null) {
  const fromList = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(",")
      : [];
  const minutes = fromList
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0 && value <= 10080);
  if (minutes.length === 0 && legacy != null && Number.isFinite(legacy) && legacy >= 0) {
    return [legacy];
  }
  return [...new Set(minutes)].sort((a, b) => a - b);
}

export function reminderIsDue(occurrenceStart: Date, offsetMin: number, now: Date, windowMin = 10) {
  const fire = occurrenceStart.getTime() - offsetMin * 60_000;
  return fire <= now.getTime() + 30_000 && now.getTime() - fire < windowMin * 60_000;
}

export function reminderDedupeKey(eventId: string, occurrenceStartIso: string, offsetMin: number) {
  return `couple-calendar-reminder:${eventId}:${occurrenceStartIso}:${offsetMin}`;
}
