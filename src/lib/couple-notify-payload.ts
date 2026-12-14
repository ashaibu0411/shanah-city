import { createHash } from "node:crypto";

export const LOVE_NOTE_PUSH_TITLE = "You have a new love note ❤️";
export const LOVE_NOTE_PUSH_BODY = "Your partner has sent you something special. Tap to open.";

const CALENDAR_COPY = {
  created: {
    title: "Shared calendar",
    body: "Your partner added a plan to your calendar. Tap to open.",
  },
  updated: {
    title: "Shared calendar",
    body: "Your partner changed a shared plan. Tap to open.",
  },
  cancelled: {
    title: "Shared calendar",
    body: "Your partner cancelled a shared plan. Tap to open.",
  },
  reminder: {
    title: "Shared calendar",
    body: "A shared plan is coming up. Tap to open.",
  },
} as const;

export type CoupleCalendarNotifyKind = keyof typeof CALENDAR_COPY;

export type CoupleCalendarNotifyEvent = {
  id: string;
  title: string;
  startAt: string;
  timezone: string;
};

const GAME_COPY = {
  invite: {
    title: "Couples game",
    body: "Your partner invited you to play. Tap to open.",
  },
  turn: {
    title: "Couples game",
    body: "It's your turn. Tap to open.",
  },
  round: {
    title: "Couples game",
    body: "Your partner finished a round. Tap to open.",
  },
  reveal: {
    title: "Couples game",
    body: "Results are ready when you both agree to look. Tap to open.",
  },
  challenge: {
    title: "Couples game",
    body: "A shared challenge is waiting. Tap to open.",
  },
} as const;

export type CoupleGameNotifyKind = keyof typeof GAME_COPY;

export function gamePush(kind: CoupleGameNotifyKind, sessionId: string, marker: string) {
  const id = sessionId.trim();
  if (!id || /[\s/?#]/.test(id)) throw new Error("Invalid game.");
  const copy = GAME_COPY[kind];
  return {
    title: copy.title,
    body: copy.body,
    url: `/couples/marriage/games?session=${encodeURIComponent(id)}`,
    dedupeKey: `couple-game:${kind}:${id}:${marker}`,
  };
}

export function loveNotePush(noteId: string) {
  const id = noteId.trim();
  if (!id || /[\s/?#]/.test(id)) {
    throw new Error("Invalid love note.");
  }
  return {
    title: LOVE_NOTE_PUSH_TITLE,
    body: LOVE_NOTE_PUSH_BODY,
    url: `/couples/marriage/love-notes?note=${encodeURIComponent(id)}`,
    dedupeKey: `couple-love-note:${id}`,
  };
}

export function loveStudioPush(noteId: string, mode: "card" | "voice" | "surprise") {
  const id = noteId.trim();
  if (!id || /[\s/?#]/.test(id)) throw new Error("Invalid love note.");
  const copy = {
    card: { title: "You have received a love card.", body: "Your partner has sent you something special." },
    voice: { title: "A voice message", body: "Your partner has sent you a voice message." },
    surprise: { title: "A special surprise", body: "A special surprise is waiting for you." },
  }[mode];
  return {
    title: copy.title,
    body: copy.body,
    url: `/couples/marriage/love-notes?note=${encodeURIComponent(id)}`,
    dedupeKey: `couple-love-note:${id}`,
  };
}

export function calendarDateKey(startAt: string, timezone: string) {
  const date = new Date(startAt);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "America/Denver",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return startAt.slice(0, 10);
  }
}

function eventFingerprint(event: CoupleCalendarNotifyEvent) {
  return createHash("sha256")
    .update(`${event.startAt}\n${event.timezone}\n${event.title}`)
    .digest("hex")
    .slice(0, 16);
}

export function calendarDedupeKey(kind: CoupleCalendarNotifyKind, event: CoupleCalendarNotifyEvent) {
  const id = event.id.trim();
  if (!id) throw new Error("Invalid calendar event.");
  if (kind === "updated") return `couple-calendar:updated:${id}:${eventFingerprint(event)}`;
  if (kind === "reminder") return `couple-calendar:reminder:${id}:${eventFingerprint(event)}`;
  return `couple-calendar:${kind}:${id}`;
}

export function calendarReminderPush(eventId: string, occurrenceStartIso: string, timezone: string, offsetMin: number) {
  const date = calendarDateKey(occurrenceStartIso, timezone);
  return {
    title: CALENDAR_COPY.reminder.title,
    body: CALENDAR_COPY.reminder.body,
    url: date ? `/couples/marriage/calendar?date=${date}` : "/couples/marriage/calendar",
    dedupeKey: `couple-calendar-reminder:${eventId}:${occurrenceStartIso}:${offsetMin}`,
  };
}

export function calendarPush(kind: CoupleCalendarNotifyKind, event: CoupleCalendarNotifyEvent) {
  const copy = CALENDAR_COPY[kind];
  const date = calendarDateKey(event.startAt, event.timezone);
  return {
    title: copy.title,
    body: copy.body,
    url: date ? `/couples/marriage/calendar?date=${date}` : "/couples/marriage/calendar",
    dedupeKey: calendarDedupeKey(kind, event),
  };
}
