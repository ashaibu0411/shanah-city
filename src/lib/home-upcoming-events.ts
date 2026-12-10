import { getDatesInMonth, isPrivateChurchCalendarEvent } from "@/lib/calendar-utils";
import { addDaysToDateKey, denverWallClockToDate, getZonedDateParts } from "@/lib/denver-time";
import type { ChurchEvent } from "@/lib/types";

export type HomeUpcomingEventRow = {
  event: ChurchEvent;
  /** Next occurrence in America/Denver (yyyy-mm-dd). */
  occurrenceDate: string;
};

function denverTodayKey() {
  return getZonedDateParts(new Date(), "America/Denver").dateKey;
}

export function parseChurchEventDay(event: ChurchEvent): Date | null {
  const raw = event.startsOn?.trim() || event.date?.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const parsed = new Date(`${raw.slice(0, 10)}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isoDayAfter(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const next = new Date(year, month - 1, day + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

/** A one-night service that starts on one date and ends after midnight. */
export function isOvernightChurchEvent(event: ChurchEvent) {
  if (!event.startsOn || !event.endsOn) return false;
  if (event.recurringWeekday != null || event.recurringMonthDay != null) return false;
  return event.endsOn === isoDayAfter(event.startsOn);
}

export function churchEventOccurrenceDate(event: ChurchEvent, todayKey: string): string | null {
  if (
    isOvernightChurchEvent(event) &&
    event.startsOn &&
    event.endsOn &&
    event.startsOn <= todayKey &&
    todayKey <= event.endsOn
  ) {
    return event.startsOn;
  }

  const [startYear, startMonth] = todayKey.split("-").map(Number);
  let best: string | null = null;

  for (let offset = 0; offset < 4; offset += 1) {
    const cursor = new Date(startYear, startMonth - 1 + offset, 1);
    const dates = getDatesInMonth(event, cursor.getFullYear(), cursor.getMonth())
      .filter((iso) => iso >= todayKey)
      .sort();
    if (dates[0] && (!best || dates[0] < best)) {
      best = dates[0];
    }
  }

  if (best) return best;

  const fallback = parseChurchEventDay(event);
  if (!fallback) return null;
  const iso = `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, "0")}-${String(fallback.getDate()).padStart(2, "0")}`;
  return iso >= todayKey ? iso : null;
}

/** Next occurrences for the home list — matches church calendar logic (Denver dates). */
export function pickUpcomingHomeEventRows(events: ChurchEvent[], limit = 3): HomeUpcomingEventRow[] {
  const todayKey = denverTodayKey();
  const rows: HomeUpcomingEventRow[] = [];

  for (const event of events) {
    if (event.published === false || event.archived) continue;
    if (isPrivateChurchCalendarEvent(event)) continue;
    const occurrenceDate = churchEventOccurrenceDate(event, todayKey);
    if (occurrenceDate) {
      rows.push({ event, occurrenceDate });
    }
  }

  return rows
    .sort(
      (a, b) =>
        Number(Boolean(b.event.featured)) - Number(Boolean(a.event.featured)) ||
        a.occurrenceDate.localeCompare(b.occurrenceDate),
    )
    .slice(0, limit);
}

const APP_HOME_TIME_ZONE = "America/Denver";

function clocksInLabel(time: string) {
  const clocks: number[] = [];
  const pattern = /(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/gi;
  for (const match of time.matchAll(pattern)) {
    let hour = Number(match[1]);
    const minute = Number(match[2] ?? "0");
    const meridiem = match[3].toLowerCase().replace(/\./g, "");
    if (hour > 12 || minute > 59) continue;
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    clocks.push(hour * 60 + minute);
  }
  return clocks;
}

function clockInput(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function appHomeOccurrenceWindow(event: ChurchEvent, occurrenceDate: string) {
  const label = event.time?.trim() ?? "";
  const clocks = /all\s*day/i.test(label) ? [] : clocksInLabel(label);
  const startMinutes = clocks[0] ?? 0;
  let endDate = occurrenceDate;
  let endMinutes = 24 * 60;

  if (clocks.length >= 2) {
    if (clocks[1] <= startMinutes) {
      endDate = addDaysToDateKey(occurrenceDate, 1);
      endMinutes = clocks[1];
    } else {
      endMinutes = clocks[1];
    }
  } else if (isOvernightChurchEvent(event) && event.endsOn) {
    endDate = event.endsOn;
  }

  const start = denverWallClockToDate(occurrenceDate, clockInput(startMinutes), APP_HOME_TIME_ZONE);
  const end =
    endMinutes >= 24 * 60
      ? denverWallClockToDate(addDaysToDateKey(endDate, 1), "00:00", APP_HOME_TIME_ZONE)
      : denverWallClockToDate(endDate, clockInput(endMinutes), APP_HOME_TIME_ZONE);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

function appHomeCandidateDates(event: ChurchEvent, todayKey: string) {
  if (isOvernightChurchEvent(event) && event.startsOn) return [event.startsOn];

  const [year, month] = todayKey.split("-").map(Number);
  const dates: string[] = [];
  for (let offset = -1; offset < 4; offset += 1) {
    const cursor = new Date(year, month - 1 + offset, 1);
    dates.push(...getDatesInMonth(event, cursor.getFullYear(), cursor.getMonth()));
  }
  if (dates.length === 0) {
    const fallback = parseChurchEventDay(event);
    if (fallback) {
      dates.push(
        `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, "0")}-${String(fallback.getDate()).padStart(2, "0")}`,
      );
    }
  }
  return [...new Set(dates)].sort();
}

/** Next three church-app homepage events, nearest start first. Ongoing events stay until they end. */
export function pickAppHomeUpcomingEvents(events: ChurchEvent[], now = new Date(), limit = 3) {
  const todayKey = getZonedDateParts(now, APP_HOME_TIME_ZONE).dateKey;
  const rows: Array<HomeUpcomingEventRow & { startMs: number }> = [];

  for (const event of events) {
    if (event.published === false || event.archived) continue;
    if (isPrivateChurchCalendarEvent(event)) continue;
    let chosen: { occurrenceDate: string; startMs: number } | null = null;
    for (const occurrenceDate of appHomeCandidateDates(event, todayKey)) {
      const window = appHomeOccurrenceWindow(event, occurrenceDate);
      if (window.endMs <= now.getTime()) continue;
      if (!chosen || window.startMs < chosen.startMs) {
        chosen = { occurrenceDate, startMs: window.startMs };
      }
    }
    if (chosen) rows.push({ event, occurrenceDate: chosen.occurrenceDate, startMs: chosen.startMs });
  }

  return rows
    .sort(
      (a, b) =>
        Number(Boolean(b.event.featured)) - Number(Boolean(a.event.featured)) ||
        a.startMs - b.startMs ||
        a.event.title.localeCompare(b.event.title) ||
        a.event.id.localeCompare(b.event.id),
    )
    .slice(0, Math.max(0, limit))
    .map(({ event, occurrenceDate }) => ({ event, occurrenceDate }));
}

/** Nearest events, plus later events that already have their own flyer. */
export function pickHomeEventRowsWithArtwork(events: ChurchEvent[], nearest = 3, artworkWindow = 12) {
  const nearestRows = pickUpcomingHomeEventRows(events, nearest);
  const featured = pickUpcomingHomeEventRows(events, artworkWindow).filter(
    (row) => row.event.artworkWideUrl || row.event.artworkBannerUrl || row.event.artworkSquareUrl,
  );
  const seen = new Set(nearestRows.map((row) => row.event.id));
  return [...nearestRows, ...featured.filter((row) => !seen.has(row.event.id))];
}

/** @deprecated Use pickUpcomingHomeEventRows — kept for any legacy callers. */
export function pickUpcomingPublishedEvents(events: ChurchEvent[], limit = 3) {
  return pickUpcomingHomeEventRows(events, limit).map((row) => row.event);
}

export function formatHomeEventMeta(event: ChurchEvent, occurrenceDate?: string) {
  const day = occurrenceDate
    ? new Date(`${occurrenceDate}T12:00:00`)
    : parseChurchEventDay(event);
  const dateLabel = day
    ? day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
    : event.date || "Date TBA";
  const meta = [dateLabel, event.time].filter(Boolean).join(" · ");
  return { day, dateLabel, meta };
}
