import type { ChoirCalendarEventCategory, ChoirCalendarEvent } from "@/lib/choir-calendar-types";

export type ChoirCalendarDisplayMode = "month" | "agenda";

export type ChoirCalendarCategoryFilter = "all" | "setlists" | ChoirCalendarEventCategory | "mine";

export function parseCalendarDisplayMode(value: string | null): ChoirCalendarDisplayMode {
  return value === "agenda" ? "agenda" : "month";
}

export function parseCalendarCategoryFilter(
  filter: string | null,
  tab: string | null,
): ChoirCalendarCategoryFilter {
  if (filter === "rehearsals" || tab === "rehearsals") return "rehearsal";
  if (filter === "mine" || filter === "my" || filter === "assignments") return "mine";
  if (filter === "service" || filter === "services") return "service";
  if (filter === "rehearsal") return "rehearsal";
  if (filter === "event" || filter === "events" || filter === "special") return "event";
  if (filter === "time-away" || filter === "away") return "time-away";
  if (filter === "other") return "other";
  if (filter === "all" || (!filter && (tab === "team" || tab === "list"))) return "all";
  return "setlists";
}

export function categoryFilterToParam(filter: ChoirCalendarCategoryFilter): string | null {
  if (filter === "setlists") return null;
  if (filter === "mine") return "mine";
  return filter;
}


export function filterChoirCalendarEvents(events: ChoirCalendarEvent[], filter: ChoirCalendarCategoryFilter) {
  if (filter === "all") return events;
  if (filter === "setlists") return events.filter((event) => event.sourceType === "worship-plan" && event.category === "service");
  if (filter === "mine") return events.filter((event) => event.category !== "time-away" && Boolean(event.personalRoleLabel && event.personalStatus));
  return events.filter((event) => event.category === filter);
}

export function choirEventsForMonth(events: ChoirCalendarEvent[], year: number, month: number) {
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  return events.filter((event) => event.dateKey.startsWith(prefix)).sort((a,b) => a.startsAtMs - b.startsAtMs);
}

export function partitionChoirScheduleRecipients(memberIds: string[], assignedIds: string[]) {
  const assigned = new Set(assignedIds);
  const members = [...new Set(memberIds)];
  return { assigned: members.filter((id) => assigned.has(id)), others: members.filter((id) => !assigned.has(id)) };
}

/** Published service events grouped for the Schedule page, with the current month first when available. */
export function choirScheduleSetlistMonths(events: ChoirCalendarEvent[], currentMonth: string) {
  const grouped = new Map<string, ChoirCalendarEvent[]>();
  for (const event of filterChoirCalendarEvents(events, "setlists").sort((a, b) => a.startsAtMs - b.startsAtMs)) {
    const month = event.dateKey.slice(0, 7);
    if (!grouped.has(month)) grouped.set(month, []);
    grouped.get(month)!.push(event);
  }
  const months = [...grouped.keys()].sort();
  const defaultMonth = months.find((month) => month >= currentMonth) ?? months[months.length - 1] ?? currentMonth;
  return {
    defaultMonth,
    months: months.map((month) => ({ month, events: grouped.get(month)! })),
  };
}

/** Upcoming published set lists include today's Denver date; older dates remain available through history. */
export function upcomingChoirSetlists(events: ChoirCalendarEvent[], todayKey: string) {
  return filterChoirCalendarEvents(events, "setlists").filter(event => event.dateKey >= todayKey);
}
