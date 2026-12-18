/** Read-only planning helpers. Month mentions are evidence, never approved events. */
export const VISION_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
export type VisionMonth = typeof VISION_MONTHS[number];
const YEAR = 2027;

export type VisionMonthExcerpt = { text: string; dates: string[] };

export function visionMonth(value?: string | string[]): VisionMonth {
  return VISION_MONTHS.find(month => month.toLowerCase() === (typeof value === "string" ? value.toLowerCase() : undefined)) ?? "January";
}

function isoDay(month: VisionMonth, day: number): string | null {
  const index = VISION_MONTHS.indexOf(month);
  const date = new Date(Date.UTC(YEAR, index, day));
  return day >= 1 && date.getUTCMonth() === index ? date.toISOString().slice(0, 10) : null;
}

/** Exact dates are only extracted from explicit textual month/day or day-range references. */
export function explicitVisionDates(text: string, month: VisionMonth): string[] {
  const dates = new Set<string>();
  const pattern = new RegExp("\\b" + month + "\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:\\s*[-–—]\\s*(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?)?(?:,?\\s+(\\d{4}))?\\b", "gi");
  for (const match of text.matchAll(pattern)) {
    if (match[3] && Number(match[3]) !== YEAR) continue;
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (!isoDay(month, first) || !isoDay(month, last) || last < first) continue;
    for (let day = first; day <= last; day++) dates.add(isoDay(month, day)!);
  }
  return [...dates].sort();
}

export function visionMonthExcerpts(content: string, month: VisionMonth): VisionMonthExcerpt[] {
  const pattern = new RegExp("\\b" + month + "\\b", "i");
  return [...new Set(content.split(/\r?\n/).map(line => line.trim()).filter(line => pattern.test(line)))]
    .map(text => ({ text, dates: explicitVisionDates(text, month) }));
}

export function visionMonthFeedback(sectionKey: string, body: string, month: VisionMonth): boolean {
  if (sectionKey.startsWith("calendar:")) return sectionKey.slice(9).trim().toLowerCase() === month.toLowerCase();
  return visionMonthExcerpts(body, month).length > 0;
}

export type CalendarPlanningEvent = {
  id: string; title: string; date: string; time: string; startsOn?: string | null;
  endsOn?: string | null; recurringWeekday?: number | null; recurringMonthDay?: number | null;
};

/** Use saved dates and explicit recurrence only; ambiguous legacy labels are shown separately. */
export function calendarPlanningDates(event: CalendarPlanningEvent, month: VisionMonth): string[] {
  const valid = (s?: string | null) => Boolean(s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s);
  const start = valid(event.startsOn) ? event.startsOn! : null;
  const end = valid(event.endsOn) ? event.endsOn! : null;
  const weekday = event.recurringWeekday;
  const monthDay = event.recurringMonthDay;
  const isWeekly = typeof weekday === "number" && weekday >= 0 && weekday <= 6 && Number.isInteger(weekday);
  const isMonthly = typeof monthDay === "number" && monthDay >= 1 && monthDay <= 31 && Number.isInteger(monthDay);
  if (!start && !end && !isWeekly && !isMonthly) {
    const explicit = explicitVisionDates(event.date, month);
    if (explicit.length) return explicit;
    if (/\b20\d{2}\b/.test(event.date) || !/\b(every|weekly|each)\b/i.test(event.date)) return [];
    const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const matches = weekdays.map((name, index) => new RegExp(name, "i").test(event.date) ? index : -1).filter(index => index >= 0);
    if (matches.length !== 1 || /\b(first|second|third|fourth|last|monthly)\b/i.test(event.date)) return [];
    return Array.from({ length: 31 }, (_, i) => isoDay(month, i + 1)).filter((date): date is string => Boolean(date && new Date(date).getUTCDay() === matches[0]));
  }
  const dates: string[] = [];
  for (let day = 1; day <= 31; day++) {
    const date = isoDay(month, day);
    if (!date || (start && date < start) || (end && date > end)) continue;
    if (isMonthly ? day !== monthDay : isWeekly ? new Date(date).getUTCDay() !== weekday : !start || (!end && date !== start)) continue;
    dates.push(date);
  }
  return dates;
}

export type PlanningDateRow = { id: string; source: string; label: string; date: string; time?: string };

/** Same-day candidates (not necessarily time conflicts). Duplicate references in one plan don't inflate alerts. */
export function sameDayPlanningChecks(rows: PlanningDateRow[]) {
  const grouped = new Map<string, Map<string, PlanningDateRow>>();
  for (const row of rows) {
    const key = row.date;
    const bucket = grouped.get(key) ?? new Map();
    if (!bucket.has(row.source)) bucket.set(row.source, row);
    grouped.set(key, bucket);
  }
  return [...grouped].filter(([, bucket]) => bucket.size > 1).sort(([a], [b]) => a.localeCompare(b))
    .map(([date, bucket]) => ({ date, rows: [...bucket.values()] }));
}
