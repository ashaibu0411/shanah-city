const DENVER = "America/Denver";

export function denverIsoDate(reference = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DENVER,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(reference);
}

function civilUtc(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Monday–Sunday week for a civil date, independent of the server timezone. */
export function denverWeek(isoDate: string): { startMonday: string; endSunday: string } {
  const date = civilUtc(isoDate);
  const weekday = date.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = new Date(date);
  monday.setUTCDate(date.getUTCDate() + mondayOffset);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return { startMonday: formatUtc(monday), endSunday: formatUtc(sunday) };
}

export function addDays(isoDate: string, days: number): string {
  const date = civilUtc(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtc(date);
}

export type ReportPeriod = "week" | "month" | "quarter" | "year" | "custom" | "service";

export function periodRange(period: ReportPeriod, anchor: string, custom?: { start: string; end: string }) {
  if (period === "custom" || period === "service") {
    return { start: custom?.start || anchor, end: custom?.end || anchor };
  }
  if (period === "week") return { start: denverWeek(anchor).startMonday, end: denverWeek(anchor).endSunday };
  const [year, month] = anchor.split("-").map(Number);
  if (period === "month") {
    const start = `${anchor.slice(0, 7)}-01`;
    const end = formatUtc(new Date(Date.UTC(year, month, 0)));
    return { start, end };
  }
  if (period === "quarter") {
    const quarterStartMonth = Math.floor((month - 1) / 3) * 3;
    const start = formatUtc(new Date(Date.UTC(year, quarterStartMonth, 1)));
    const end = formatUtc(new Date(Date.UTC(year, quarterStartMonth + 3, 0)));
    return { start, end };
  }
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

function civilParts(isoDate: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** Date-only values stay on their civil day. Never parse them as UTC midnight. */
export function formatFinanceDate(isoDate: string) {
  const parts = civilParts(isoDate);
  if (!parts) return isoDate;
  return `${String(parts.month).padStart(2, "0")}/${String(parts.day).padStart(2, "0")}/${parts.year}`;
}

export function formatFinanceDay(isoDate: string) {
  const parts = civilParts(isoDate);
  if (!parts) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12)));
}

export function formatFinanceTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatFinanceDay(value);
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: DENVER,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: DENVER,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${day} · ${time}`;
}

export function formatFinanceRange(start: string, end: string) {
  const from = civilParts(start);
  const to = civilParts(end);
  if (!from || !to) return `${start} – ${end}`;
  if (from.year === to.year && from.month === to.month) {
    const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(from.year, from.month - 1, from.day, 12)));
    return `${month} ${from.day}–${to.day}, ${from.year}`;
  }
  if (from.year === to.year) {
    const startText = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(from.year, from.month - 1, from.day, 12)));
    const endText = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(to.year, to.month - 1, to.day, 12)));
    return `${startText}–${endText}, ${from.year}`;
  }
  return `${formatFinanceDay(start)}–${formatFinanceDay(end)}`;
}

export function formatWeekLabel(start: string, end: string) {
  return formatFinanceRange(start, end);
}

export function lastWeekAnchor(isoDate: string) {
  return addDays(denverWeek(isoDate).startMonday, -1);
}

export function lastMonthAnchor(isoDate: string) {
  return addDays(`${isoDate.slice(0, 7)}-01`, -1);
}

export function previousRange(start: string, end: string) {
  const startDate = civilUtc(start);
  const endDate = civilUtc(end);
  const days = Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));
  return { start: prevStart, end: prevEnd };
}
