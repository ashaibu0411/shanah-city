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
  const monthName = month.length > 3 ? "(?:" + month + "|" + month.slice(0,3) + "\\.?"+ ")" : month;
  const pattern = new RegExp("\\b" + monthName + "\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:\\s*[-–—]\\s*(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?)?(?:,?\\s+(\\d{4}))?\\b", "gi");
  for (const match of text.matchAll(pattern)) {
    if (match[3] && Number(match[3]) !== YEAR) continue;
    const first = Number(match[1]), last = Number(match[2] ?? match[1]);
    if (!isoDay(month, first) || !isoDay(month, last) || last < first) continue;
    for (let day = first; day <= last; day++) dates.add(isoDay(month, day)!);
  }
  // U.S. month/day/year and ISO dates are also accepted. Short numeric
  // fractions such as "1/3" are intentionally not interpreted as dates.
  const monthNumber = VISION_MONTHS.indexOf(month) + 1;
  for (const match of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) {
    if (Number(match[1]) === monthNumber && Number(match[3]) === YEAR) {
      const date = isoDay(month, Number(match[2]));
      if (date) dates.add(date);
    }
  }
  for (const match of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    if (Number(match[1]) === YEAR && Number(match[2]) === monthNumber) {
      const date = isoDay(month, Number(match[3]));
      if (date) dates.add(date);
    }
  }
  return [...dates].sort();
}

export function visionMonthExcerpts(content: string, month: VisionMonth): VisionMonthExcerpt[] {
  const pattern = new RegExp("\\b" + month + "\\b", month === "May" ? "" : "i");
  const headingPattern = new RegExp("^\\s*(?:[-*]\\s*)?(" + VISION_MONTHS.join("|") + ")(?:\\s+2027)?(?:\\s*:\\s*|\\s*$)", "i");
  const entries = new Map<string, VisionMonthExcerpt>();
  let section: string | null = null;
  for (const line of content.split(/\r?\n/)) {
    const text = line.trim();
    if (!text) { section = null; continue; }
    const heading = text.match(headingPattern);
    if (heading) section = heading[1].toLowerCase();
    else if (/^\d{1,2}\s*[·—–]\s+/.test(text) || /^[A-Z][A-Z\s&/]{5,}$/.test(text)) section = null;
    // Keep evidence lines, not inferred dates. Month-heading bullets inherit
    // the month, but unstructured prose and year-round targets are not bookings.
    const dates = explicitVisionDates(text, month);
    if (pattern.test(text) || dates.length || section === month.toLowerCase()) {
      if (heading && text.replace(heading[0], "").trim() === "") continue;
      entries.set(text, { text, dates });
    }
  }
  return [...entries.values()];
}

export function visionMonthFeedback(sectionKey: string, body: string, month: VisionMonth): boolean {
  if (sectionKey.toLowerCase().startsWith("calendar:")) return sectionKey.slice(9).trim().toLowerCase() === month.toLowerCase() || visionMonthExcerpts(body, month).length > 0;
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


/** Date-only formats must not shift a day when displayed in a U.S. timezone. */
export function planningDateLabel(date: string, weekday = true) {
  const [year, month, day] = date.split("-").map(Number);
  const numeric = [String(month).padStart(2, "0"), String(day).padStart(2, "0"), year].join("/");
  return weekday ? new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z")) + ", " + numeric : numeric;
}

export type MonthlyPlanningItem = {
  id: string;
  kind: "proposal" | "booking";
  ministry: string;
  label: string;
  text: string;
  dates: string[];
  time?: string;
  location?: string;
  href?: string;
  status: string;
};

/** Only explicit start/end ranges are compared; unknown durations never mean free. */
export function explicitPlanningTimeRange(text: string) {
  const match = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*(?:[-–—]|to)\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b/i);
  if (!match || /\b(?:UTC|GMT|EST|EDT|CST|CDT|PST|PDT)\b/i.test(text)) return null;
  function minutes(h: string, m: string | undefined, period: string) {
    const hour = Number(h), minute = Number(m || 0);
    if (hour < 1 || hour > 12 || minute > 59) return null;
    return (hour % 12) * 60 + minute + (period.toUpperCase() === "PM" ? 720 : 0);
  }
  const start = minutes(match[1], match[2], match[3]);
  const end = minutes(match[4], match[5], match[6]);
  if (start === null || end === null || end <= start) return null;
  return { start, end, label: match[0] };
}

export function planningTimeOverlap(a: MonthlyPlanningItem, b: MonthlyPlanningItem) {
  const first = explicitPlanningTimeRange(a.time || "");
  const second = explicitPlanningTimeRange(b.time || "");
  return Boolean(first && second && first.start < second.end && second.start < first.end);
}

export function planningWeeklyLimit(value?: string | string[]) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return 2;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 2;
}

/** Actual calendar bookings and proposed date references share one agenda.
 * Counts are date occurrences, not unique events or verified volunteer hours. */
export function monthlyPlanningAgenda(items: MonthlyPlanningItem[], month: VisionMonth, weeklyLimit: number) {
  const distinct = [...new Map(items.map(item => [item.id, item])).values()];
  const byDay = new Map<string, MonthlyPlanningItem[]>();
  const undated = distinct.filter(item => !item.dates.length);
  const weeks: { start: string; end: string; days: { date: string; items: MonthlyPlanningItem[] }[]; proposals: number; bookings: number; occupiedDays: number; overLimit: boolean }[] = [];
  for (let day = 1; day <= 31; day++) {
    const date = isoDay(month, day);
    if (!date) continue;
    const matches = distinct.filter(item => item.dates.includes(date));
    const rows = [...new Map(matches.map(item => [item.id, item])).values()].sort((a,b) => Number(b.kind === "booking") - Number(a.kind === "booking") || a.ministry.localeCompare(b.ministry) || a.label.localeCompare(b.label));
    if (rows.length) byDay.set(date, rows);
    if (!weeks.length || new Date(date + "T12:00:00Z").getUTCDay() === 0) weeks.push({ start: date, end: date, days: [], proposals: 0, bookings: 0, occupiedDays: 0, overLimit: false });
    const week = weeks[weeks.length - 1];
    week.end = date;
    if (rows.length) {
      week.days.push({ date, items: rows });
      week.occupiedDays++;
      week.proposals += rows.filter(item => item.kind === "proposal").length;
      week.bookings += rows.filter(item => item.kind === "booking").length;
      week.overLimit = week.proposals > weeklyLimit;
    }
  }
  const checks = [...byDay].filter(([,rows]) => rows.length > 1).map(([date,rows]) => {
    const timeOverlaps = rows.flatMap((a,i) => rows.slice(i+1).filter(b => planningTimeOverlap(a,b)).map(b => ({ first: a, second: b })));
    return { date, rows, timeOverlaps };
  });
  return { weeks, checks, undated, bookings: distinct.filter(item => item.kind === "booking" && item.dates.length).length, datedProposals: distinct.filter(item => item.kind === "proposal" && item.dates.length).length, occupiedDays: byDay.size };
}

/** Mentioned monthly/weekly gatherings with no specific month remain unscheduled
 * recurring commitments for review. Exclude generic reporting and metrics. */
export function recurringVisionGatheringExcerpts(content: string) {
  return [...new Set(content.split(/\r?\n/).map(line => line.trim()).filter(line =>
    /\b(?:weekly|monthly|every\s+(?:week|month|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|one\s+every\s+month)\b/i.test(line) &&
    /\b(?:prayer|Bible study|gathering|meeting|rehearsal|breakfast|fellowship|training|brunch)\b/i.test(line) &&
    !/^(?:Annual target|Monthly reports?|Quarterly reviews?|Leader expectations|Monthly discipleship\/connection checkpoints|Monthly prayer\/training checkpoints)/i.test(line) &&
    !VISION_MONTHS.some(m => visionMonthExcerpts(line,m).length) &&
    /\b(?:hold|host|maintain|organize|plan|provide|meet|gather|weekly Bible study|weekly prayer|monthly prayer|monthly Bible study|monthly gathering)\b/i.test(line)
  ))];
}
