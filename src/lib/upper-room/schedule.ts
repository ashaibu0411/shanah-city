import { DEFAULT_CLOSING_SESSION, ORIGINAL_UPPER_ROOM_SESSIONS, sessionTheme, type UpperRoomSession } from "@/lib/upper-room/content";

export type { UpperRoomSession };

export const UPPER_ROOM_ZONE = "America/Denver";
export const UPPER_ROOM_ID = "upper-room-2026-12-11";
export const UPPER_ROOM_GUIDE_PATH = "/upper-room";

export type UpperRoomSegment = "prayer" | "worship";

export type UpperRoomWindow = {
  hour: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  prayerStart: string;
  worshipStart: string;
  end: string;
};

export type UpperRoomLeaders = { prayer: string; worship: string };

export type UpperRoomClosing = {
  title: string;
  focus: string;
  scriptures: string[];
  points: string[];
};

export type UpperRoomPin = {
  hour: number;
  segment: UpperRoomSegment;
  until: string;
};

export type UpperRoomControlState = {
  leaders: Record<string, UpperRoomLeaders>;
  shiftMinutes: number;
  pin: UpperRoomPin | null;
  meetingEndsAt: string | null;
  endedAt: string | null;
  archivedAt: string | null;
  closing: UpperRoomClosing | null;
};

export const EMPTY_UPPER_ROOM_CONTROL: UpperRoomControlState = {
  leaders: {},
  shiftMinutes: 0,
  pin: null,
  meetingEndsAt: null,
  endedAt: null,
  archivedAt: null,
  closing: null,
};

const WALL_CLOCK: { hour: UpperRoomWindow["hour"]; prayer: [number, number, number, number, number]; worship: [number, number, number, number, number]; end: [number, number, number, number, number] }[] = [
  { hour: 1, prayer: [2026, 12, 11, 18, 0], worship: [2026, 12, 11, 18, 40], end: [2026, 12, 11, 19, 0] },
  { hour: 2, prayer: [2026, 12, 11, 19, 0], worship: [2026, 12, 11, 19, 40], end: [2026, 12, 11, 20, 0] },
  { hour: 3, prayer: [2026, 12, 11, 20, 0], worship: [2026, 12, 11, 20, 40], end: [2026, 12, 11, 21, 0] },
  { hour: 4, prayer: [2026, 12, 11, 21, 0], worship: [2026, 12, 11, 21, 40], end: [2026, 12, 11, 22, 0] },
  { hour: 5, prayer: [2026, 12, 11, 22, 0], worship: [2026, 12, 11, 22, 40], end: [2026, 12, 11, 23, 0] },
  { hour: 6, prayer: [2026, 12, 11, 23, 0], worship: [2026, 12, 11, 23, 40], end: [2026, 12, 12, 0, 0] },
  { hour: 7, prayer: [2026, 12, 12, 0, 0], worship: [2026, 12, 12, 0, 40], end: [2026, 12, 12, 1, 0] },
];

function denverParts(date: Date) {
  const values = new Intl.DateTimeFormat("en-US", {
    timeZone: UPPER_ROOM_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(values.map((part) => [part.type, part.value]));
}

export function denverDateTime(year: number, month: number, day: number, hour: number, minute: number) {
  let dayOffset = 0;
  let wallHour = hour;
  if (hour >= 24) {
    dayOffset = Math.floor(hour / 24);
    wallHour = hour % 24;
  }
  const wanted = Date.UTC(year, month - 1, day + dayOffset, wallHour, minute);
  let candidate = wanted + 7 * 60 * 60 * 1000;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = denverParts(new Date(candidate));
    const observed = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    candidate += wanted - observed;
  }
  return new Date(candidate);
}

function addMinutes(iso: string, minutes: number) {
  return new Date(Date.parse(iso) + minutes * 60 * 1000).toISOString();
}

function wall(parts: [number, number, number, number, number]) {
  return denverDateTime(parts[0], parts[1], parts[2], parts[3], parts[4]).toISOString();
}

export function upperRoomWindows(shiftMinutes = 0): UpperRoomWindow[] {
  return WALL_CLOCK.map((row) => ({
    hour: row.hour,
    prayerStart: addMinutes(wall(row.prayer), shiftMinutes),
    worshipStart: addMinutes(wall(row.worship), shiftMinutes),
    end: addMinutes(wall(row.end), shiftMinutes),
  }));
}

export function closingSession(control: UpperRoomControlState): UpperRoomSession {
  const closing = control.closing;
  if (!closing) return DEFAULT_CLOSING_SESSION;
  return {
    hour: 7,
    original: false,
    title: closing.title.trim() || DEFAULT_CLOSING_SESSION.title,
    focus: closing.focus.trim() || DEFAULT_CLOSING_SESSION.focus,
    scriptures: closing.scriptures.map((line) => line.trim()).filter(Boolean),
    points: closing.points.map((line) => line.trim()).filter(Boolean),
  };
}

export function upperRoomSessions(control: UpperRoomControlState = EMPTY_UPPER_ROOM_CONTROL) {
  return [...ORIGINAL_UPPER_ROOM_SESSIONS, closingSession(control)];
}

export function effectiveMeetingEnd(control: UpperRoomControlState, windows = upperRoomWindows(control.shiftMinutes)) {
  if (control.endedAt) return control.endedAt;
  if (control.meetingEndsAt) return control.meetingEndsAt;
  return windows[windows.length - 1]?.end ?? "";
}

export function upperRoomArchived(now: Date, control: UpperRoomControlState) {
  if (control.archivedAt) return true;
  const end = Date.parse(effectiveMeetingEnd(control));
  return Number.isFinite(end) && now.getTime() >= end;
}

export type UpperRoomLive = {
  hour: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  segment: UpperRoomSegment;
  theme: string;
  nextAt: string;
  nextLabel: string;
};

function windowFor(hour: number, windows: UpperRoomWindow[]) {
  return windows.find((item) => item.hour === hour) ?? windows[0];
}

function liveFromClock(now: Date, windows: UpperRoomWindow[], sessions: UpperRoomSession[]): UpperRoomLive | null {
  const time = now.getTime();
  for (const item of windows) {
    const prayer = Date.parse(item.prayerStart);
    const worship = Date.parse(item.worshipStart);
    const end = Date.parse(item.end);
    if (time >= prayer && time < worship) {
      const session = sessions[item.hour - 1];
      return { hour: item.hour, segment: "prayer", theme: sessionTheme(session.title), nextAt: item.worshipStart, nextLabel: "Worship" };
    }
    if (time >= worship && time < end) {
      const session = sessions[item.hour - 1];
      const next = windows.find((candidate) => candidate.hour === item.hour + 1);
      return {
        hour: item.hour,
        segment: "worship",
        theme: sessionTheme(session.title),
        nextAt: next?.prayerStart ?? item.end,
        nextLabel: next ? `Hour ${next.hour} prayer` : "Close of the prayer chain",
      };
    }
  }
  return null;
}

export function resolveUpperRoom(now: Date, control: UpperRoomControlState = EMPTY_UPPER_ROOM_CONTROL) {
  const windows = upperRoomWindows(control.shiftMinutes);
  const sessions = upperRoomSessions(control);
  const archived = upperRoomArchived(now, control);
  const start = Date.parse(windows[0].prayerStart);
  const endsAt = effectiveMeetingEnd(control, windows);
  let live = archived ? null : liveFromClock(now, windows, sessions);
  const pin = control.pin;
  if (!archived && pin && now.getTime() < Date.parse(pin.until)) {
    const hour = Math.min(7, Math.max(1, pin.hour)) as UpperRoomLive["hour"];
    const item = windowFor(hour, windows);
    const session = sessions[hour - 1];
    live = {
      hour,
      segment: pin.segment,
      theme: sessionTheme(session.title),
      nextAt: pin.until,
      nextLabel: pin.segment === "prayer" ? "Worship" : "Next session",
    };
    if (pin.segment === "worship") {
      const next = windows.find((candidate) => candidate.hour === hour + 1);
      live.nextLabel = next ? `Hour ${next.hour} prayer` : "Close of the prayer chain";
    }
    void item;
  }
  if (!archived && !live && now.getTime() >= start && now.getTime() < Date.parse(endsAt)) {
    const last = sessions[sessions.length - 1];
    live = {
      hour: 7,
      segment: "worship",
      theme: sessionTheme(last.title),
      nextAt: endsAt,
      nextLabel: "Close of the prayer chain",
    };
  }
  const phase = archived ? "archived" : now.getTime() < start ? "before" : live ? "live" : "archived";
  return { phase, windows, sessions, live, endsAt, start: windows[0].prayerStart, archived } as const;
}

export function nextSegmentPin(now: Date, control: UpperRoomControlState): UpperRoomPin | null {
  const view = resolveUpperRoom(now, { ...control, pin: null, archivedAt: null, endedAt: null });
  const current = view.live ?? { hour: 1 as const, segment: "prayer" as const };
  const windows = view.windows;
  if (current.segment === "prayer") {
    const item = windowFor(current.hour, windows);
    return { hour: current.hour, segment: "worship", until: item.end };
  }
  const nextHour = Math.min(7, current.hour + 1);
  const item = windowFor(nextHour, windows);
  return { hour: nextHour, segment: "prayer", until: item.worshipStart };
}

export function formatCountdown(targetIso: string, now: Date) {
  const remaining = Math.max(0, Date.parse(targetIso) - now.getTime());
  const totalSeconds = Math.floor(remaining / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

export function denverClockLabel(iso: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: UPPER_ROOM_ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

function cleanLine(value: unknown, max: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

export type UpperRoomAction =
  | { type: "leaders"; hour: number; prayer: string; worship: string }
  | { type: "shift"; minutes: number }
  | { type: "advance" }
  | { type: "extend"; minutes: number }
  | { type: "end"; at?: string | null }
  | { type: "archive" }
  | { type: "resume" }
  | { type: "closing"; title: string; focus: string; scriptures: string[]; points: string[] };

export function applyUpperRoomAction(now: Date, control: UpperRoomControlState, action: UpperRoomAction): UpperRoomControlState {
  if (action.type === "leaders") {
    const hour = Math.min(7, Math.max(1, Math.round(action.hour)));
    return {
      ...control,
      leaders: {
        ...control.leaders,
        [String(hour)]: { prayer: cleanLine(action.prayer, 80), worship: cleanLine(action.worship, 80) },
      },
    };
  }
  if (action.type === "shift") {
    const minutes = Math.max(-30, Math.min(90, Math.round(action.minutes)));
    return { ...control, shiftMinutes: minutes };
  }
  if (action.type === "closing") {
    return {
      ...control,
      closing: {
        title: cleanLine(action.title, 180) || DEFAULT_CLOSING_SESSION.title,
        focus: cleanLine(action.focus, 500) || DEFAULT_CLOSING_SESSION.focus,
        scriptures: action.scriptures.map((line) => cleanLine(line, 80)).filter(Boolean).slice(0, 20),
        points: action.points.map((line) => cleanLine(line, 500)).filter(Boolean).slice(0, 40),
      },
    };
  }
  if (action.type === "archive") {
    return { ...control, archivedAt: now.toISOString() };
  }
  if (action.type === "resume") {
    return { ...control, endedAt: null, archivedAt: null, pin: null };
  }
  if (action.type === "end") {
    const at = action.at ? Date.parse(action.at) : now.getTime();
    if (Number.isFinite(at) && at > now.getTime() + 60_000) {
      return { ...control, meetingEndsAt: new Date(at).toISOString(), endedAt: null, archivedAt: null };
    }
    return { ...control, endedAt: now.toISOString(), archivedAt: now.toISOString(), pin: null };
  }
  if (upperRoomArchived(now, control)) return control;
  if (action.type === "advance") {
    const current = resolveUpperRoom(now, control).live;
    if (current?.hour === 7 && current.segment === "worship") {
      return { ...control, endedAt: now.toISOString(), archivedAt: now.toISOString(), pin: null };
    }
    const pin = nextSegmentPin(now, control);
    return pin ? { ...control, pin } : control;
  }
  if (action.type === "extend") {
    const live = resolveUpperRoom(now, control).live;
    if (!live) return control;
    const minutes = Math.max(5, Math.min(60, Math.round(action.minutes)));
    const until = new Date(now.getTime() + minutes * 60 * 1000).toISOString();
    const meetingEndsAt = Date.parse(until) > Date.parse(effectiveMeetingEnd(control)) ? until : control.meetingEndsAt;
    return { ...control, pin: { hour: live.hour, segment: live.segment, until }, meetingEndsAt, endedAt: null, archivedAt: null };
  }
  return control;
}
