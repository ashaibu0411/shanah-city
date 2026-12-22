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
