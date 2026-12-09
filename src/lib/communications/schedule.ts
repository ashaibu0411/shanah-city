/** America/Denver scheduling. A missed window is skipped instead of sent late. */

export function denverLocalToDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const probe = new Date(`${value}:00Z`);
  if (Number.isNaN(probe.getTime())) return null;
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", timeZoneName: "shortOffset" })
    .formatToParts(probe)
    .find((part) => part.type === "timeZoneName")?.value ?? "";
  const offset = name.replace("GMT", "");
  if (!/^[+-]\d{1,2}$/.test(offset)) return null;
  const normalized = `${offset.slice(0, 1)}${offset.slice(1).padStart(2, "0")}:00`;
  const date = new Date(`${value}:00${normalized}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function denverParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { year: get("year"), month: get("month"), day: get("day"), weekday, hour: get("hour"), minute: get("minute") };
}

/** Next weekly instant after `after`, interpreted as America/Denver wall time. */
export function nextWeeklyDenver(weekday: number, time: string, after: Date) {
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || !/^\d{2}:\d{2}$/.test(time)) return null;
  for (let add = 0; add <= 8; add += 1) {
    const probe = new Date(after.getTime() + add * 24 * 60 * 60 * 1000);
    const parts = denverParts(probe);
    if (parts.weekday !== weekday) continue;
    const instant = denverLocalToDate(`${parts.year}-${parts.month}-${parts.day}T${time}`);
    if (instant && instant.getTime() > after.getTime()) return instant;
  }
  return null;
}

export type ScheduleDecision = "run" | "wait" | "skip_stale" | "skip_duplicate" | "disabled";

export function scheduleDecision(input: {
  dueAt: Date;
  now: Date;
  staleMinutes: number;
  enabled: boolean;
  alreadyRan: boolean;
}): ScheduleDecision {
  if (!input.enabled) return "disabled";
  if (input.alreadyRan) return "skip_duplicate";
  if (input.now.getTime() < input.dueAt.getTime()) return "wait";
  const staleMs = Math.max(1, input.staleMinutes) * 60 * 1000;
  if (input.now.getTime() > input.dueAt.getTime() + staleMs) return "skip_stale";
  return "run";
}
