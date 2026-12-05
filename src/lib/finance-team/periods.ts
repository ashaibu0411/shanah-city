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

export function formatWeekLabel(start: string, end: string) {
  const startText = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${start}T12:00:00Z`));
  const endText = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${end}T12:00:00Z`));
  return `${startText} – ${endText}`;
}

export function previousRange(start: string, end: string) {
  const startDate = civilUtc(start);
  const endDate = civilUtc(end);
  const days = Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(days - 1));
  return { start: prevStart, end: prevEnd };
}
