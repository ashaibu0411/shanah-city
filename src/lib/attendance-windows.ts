import { addDaysToDateKey, getZonedDateParts } from "@/lib/denver-time";

export const ATTENDANCE_TIME_ZONE = "America/Denver";

export const DEFAULT_ATTENDANCE_SERVICES = [
  {
    key: "sunday",
    label: "Sunday Celebration Service",
    weekday: 0,
    startMinutes: 9 * 60,
    endMinutes: 12 * 60 + 30,
    enabled: true,
  },
  {
    key: "friday",
    label: "Friday Glory Encounter Service",
    weekday: 5,
    startMinutes: 18 * 60 + 30,
    endMinutes: 21 * 60 + 30,
    enabled: true,
  },
] as const;

export type AttendanceServiceSetting = {
  key: string;
  label: string;
  weekday: number;
  startMinutes: number;
  endMinutes: number;
  enabled: boolean;
};

export type AttendanceSessionInput = {
  id: string;
  serviceKey: string;
  label: string;
  dateKey: string;
  opensAt: Date;
  closesAt: Date;
  status: string;
  eventId?: string | null;
};

export type AttendanceEventInput = {
  id: string;
  title: string;
  dateKey: string;
  openMinutes: number;
  closeMinutes: number;
  enabled: boolean;
};

export type OpenAttendanceWindow = {
  key: string;
  label: string;
  dateKey: string;
  source: "recurring" | "session" | "event";
  eventId: string | null;
};

export function mergeAttendanceServices(saved: readonly AttendanceServiceSetting[]) {
  const byKey = new Map(saved.map((row) => [row.key, row]));
  const defaults = DEFAULT_ATTENDANCE_SERVICES.map((service) => byKey.get(service.key) ?? { ...service });
  const extras = saved.filter((row) => !DEFAULT_ATTENDANCE_SERVICES.some((service) => service.key === row.key));
  return [...defaults, ...extras];
}

/** Convert a Denver calendar date and minute-of-day to an absolute instant, including daylight saving. */
export function denverInstant(dateKey: string, minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const [year, month, day] = dateKey.split("-").map(Number);
  let guess = new Date(Date.UTC(year, month - 1, day, hour + 7, minute));
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const parts = getZonedDateParts(guess, ATTENDANCE_TIME_ZONE);
    const got = parts.hour * 60 + parts.minute;
    const dayShift = parts.dateKey === dateKey ? 0 : parts.dateKey < dateKey ? 1 : -1;
    const delta = hour * 60 + minute - got + dayShift * 24 * 60;
    if (delta === 0 && parts.dateKey === dateKey) return guess;
    guess = new Date(guess.getTime() + delta * 60_000);
  }
  return guess;
}

export function parseClock(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

export function formatClock(minutes: number) {
  const hour24 = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour = hour24 % 12 || 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function selectAttendanceWindow(open: readonly OpenAttendanceWindow[], requestedKey?: string | null) {
  if (requestedKey) return open.find((window) => window.key === requestedKey) ?? null;
  if (open.length === 1) return open[0];
  return null;
}

export function attendanceWindowState(input: {
  now?: Date;
  services: readonly AttendanceServiceSetting[];
  sessions: readonly AttendanceSessionInput[];
  events: readonly AttendanceEventInput[];
}) {
  const now = input.now ?? new Date();
  const parts = getZonedDateParts(now, ATTENDANCE_TIME_ZONE);
  const minutes = parts.hour * 60 + parts.minute;
  const services = mergeAttendanceServices(input.services);
  const closedKeys = new Set(
    input.sessions
      .filter((session) => session.status === "closed" && session.opensAt <= now && session.closesAt >= now)
      .map((session) => session.serviceKey),
  );

  const open: OpenAttendanceWindow[] = [];
  for (const service of services) {
    if (!service.enabled || closedKeys.has(service.key)) continue;
    const session = input.sessions.find(
      (row) =>
        row.serviceKey === service.key &&
        row.status !== "closed" &&
        row.opensAt <= now &&
        row.closesAt >= now,
    );
    if (session) {
      open.push({
        key: service.key,
        label: session.label || service.label,
        dateKey: parts.dateKey,
        source: "session",
        eventId: session.eventId ?? null,
      });
      continue;
    }
    if (service.weekday === parts.weekday && minutes >= service.startMinutes && minutes <= service.endMinutes) {
      open.push({
        key: service.key,
        label: service.label,
        dateKey: parts.dateKey,
        source: "recurring",
        eventId: null,
      });
    }
  }

  for (const session of input.sessions) {
    if (session.status === "closed" || session.opensAt > now || session.closesAt < now) continue;
    if (closedKeys.has(session.serviceKey) || open.some((window) => window.key === session.serviceKey)) continue;
    open.push({
      key: session.serviceKey,
      label: session.label,
      dateKey: session.dateKey || parts.dateKey,
      source: "session",
      eventId: session.eventId ?? null,
    });
  }

  for (const event of input.events) {
    const key = `event:${event.id}`;
    if (!event.enabled || event.dateKey !== parts.dateKey || closedKeys.has(key)) continue;
    if (minutes < event.openMinutes || minutes > event.closeMinutes) continue;
    open.push({
      key,
      label: event.title,
      dateKey: parts.dateKey,
      source: "event",
      eventId: event.id,
    });
  }

  const scheduled = input.sessions.filter((session) => session.status === "scheduled" && session.opensAt > now);
  const laterToday = services.filter(
    (service) => service.enabled && service.weekday === parts.weekday && minutes < service.startMinutes && !closedKeys.has(service.key),
  );
  const status = open.length ? "open" : scheduled.length || laterToday.length ? "scheduled" : "closed";
  return { open, scheduled, laterToday, status, dateKey: parts.dateKey };
}

export function previousEquivalentDateKey(dateKey: string) {
  return addDaysToDateKey(dateKey, -7);
}

export function attendanceRange(period: string, anchor: string, custom?: { start?: string; end?: string }) {
  if (period === "custom") {
    const start = custom?.start && /^\d{4}-\d{2}-\d{2}$/.test(custom.start) ? custom.start : anchor;
    const end = custom?.end && /^\d{4}-\d{2}-\d{2}$/.test(custom.end) ? custom.end : anchor;
    return start <= end ? { start, end } : { start: end, end: start };
  }
  if (period === "week") {
    const parts = getZonedDateParts(denverInstant(anchor, 12 * 60), ATTENDANCE_TIME_ZONE);
    const start = addDaysToDateKey(parts.dateKey, -parts.weekday);
    return { start, end: addDaysToDateKey(start, 6) };
  }
  if (period === "month") return { start: `${anchor.slice(0, 7)}-01`, end: monthEnd(anchor) };
  if (period === "quarter") {
    const month = Number(anchor.slice(5, 7));
    const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
    const start = `${anchor.slice(0, 4)}-${String(quarterStart).padStart(2, "0")}-01`;
    return { start, end: monthEnd(`${anchor.slice(0, 4)}-${String(quarterStart + 2).padStart(2, "0")}-01`) };
  }
  if (period === "year") return { start: `${anchor.slice(0, 4)}-01-01`, end: `${anchor.slice(0, 4)}-12-31` };
  return { start: anchor, end: anchor };
}

function monthEnd(dateKey: string) {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(5, 7));
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${dateKey.slice(0, 7)}-${String(last).padStart(2, "0")}`;
}

export function eventAttendanceDateKey(event: { startsOn?: string | null; date?: string | null }) {
  if (event.startsOn && /^\d{4}-\d{2}-\d{2}$/.test(event.startsOn)) return event.startsOn;
  if (event.date && /^\d{4}-\d{2}-\d{2}$/.test(event.date)) return event.date;
  return null;
}
