export const FASTING_TIME_ZONE = "America/Denver";
export const FASTING_GUIDE_YEAR = 2026;
export const FASTING_GUIDE_START = "2026-11-30";
export const FASTING_GUIDE_END = "2026-12-13";
export const FASTING_GUIDE_NOTIFY_HOUR = 17;
export const FASTING_GUIDE_NOTIFY_MINUTE = 30;

export type FastingGuideNotifyKind =
  | "morning_guide"
  | "prayer_morning"
  | "prayer_6pm"
  | "prayer_8pm"
  | "prayer_midnight";

export const FASTING_GUIDE_PRAYER_TIMES_MST = [
  "8:00 AM",
  "12:00 AM — Midnight",
] as const;

/** Recurring 6:00 PM and 8:00 PM prayer sessions are cancelled. Midnight stays. */
export const CANCELLED_FASTING_PRAYER_KINDS = ["prayer_6pm", "prayer_8pm"] as const;

export function isCancelledFastingPrayerKind(kind: FastingGuideNotifyKind) {
  return (CANCELLED_FASTING_PRAYER_KINDS as readonly string[]).includes(kind);
}

export const FASTING_GUIDE_NOTIFY_SLOTS: {
  kind: FastingGuideNotifyKind;
  hour: number;
  minute: number;
  windowMinutes: number;
}[] = [
  { kind: "morning_guide", hour: 17, minute: 30, windowMinutes: 15 },
  /** 8:00 AM session. Opens at 7:58 and retries only through 8:01. */
  { kind: "prayer_morning", hour: 7, minute: 58, windowMinutes: 4 },
  /** 6:00 PM session. Opens at 5:58, after the 5:30 booklet window has closed. */
  { kind: "prayer_6pm", hour: 17, minute: 58, windowMinutes: 4 },
  /** 8:00 PM session. Opens at 7:58 and retries only through 8:01. */
  { kind: "prayer_8pm", hour: 19, minute: 58, windowMinutes: 4 },
  /** Midnight session. 11:58–11:59 only, so the retry stays on this fasting day. */
  { kind: "prayer_midnight", hour: 23, minute: 58, windowMinutes: 2 },
];

export const FASTING_GUIDE_DAYS = [
  ["Consecration for Expansion", "Romans 12:1–2"],
  ["Breaking the Limitations", "Isaiah 54:2–3"],
  ["Divine Enlargement", "1 Chronicles 4:10"],
  ["Evidence of God's Promises", "Hebrews 11:1–2"],
  ["Supernatural Fruitfulness", "Genesis 26:12–14"],
  ["Restoration of Lost Years", "Joel 2:25–27"],
  ["Open Doors and Divine Opportunities", "Revelation 3:7–8"],
  ["Financial and Material Expansion", "Deuteronomy 8:18"],
  ["Expansion of Shanah City", "Isaiah 54:2–3"],
  ["Families and Generational Blessings", "Isaiah 44:3–4"],
  ["Divine Speed and Acceleration", "Amos 9:13"],
  ["Victory Over Opposition", "Isaiah 54:17"],
  ["Manifestation and Testimonies", "Luke 1:45"],
  ["Thanksgiving and Prophetic Entrustment", "Psalm 65:11"],
] as const;

export function fastingGuideDay(reference = new Date()) {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: FASTING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(reference);
  const index = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${FASTING_GUIDE_START}T00:00:00Z`)) / 86400000,
  );
  return index >= 0 && index < FASTING_GUIDE_DAYS.length ? index + 1 : null;
}

function denverHourMinute(reference: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: FASTING_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(reference);
  return {
    hour: Number(parts.find((p) => p.type === "hour")?.value ?? -1),
    minute: Number(parts.find((p) => p.type === "minute")?.value ?? -1),
  };
}

export function fastingGuideNotifySlotDue(
  reference = new Date(),
): { day: number; kind: FastingGuideNotifyKind } | null {
  const day = fastingGuideDay(reference);
  if (!day) return null;
  const { hour, minute } = denverHourMinute(reference);
  const nowMinutes = hour * 60 + minute;
  for (const slot of FASTING_GUIDE_NOTIFY_SLOTS) {
    if (isCancelledFastingPrayerKind(slot.kind)) continue;
    const start = slot.hour * 60 + slot.minute;
    // Short windows cover the 2-minute reminder plus the next few minutes of retry.
    if (nowMinutes >= start && nowMinutes < start + slot.windowMinutes) {
      return { day, kind: slot.kind };
    }
  }
  return null;
}

/** Day 12 evening reminders would collide with the Upper Room prayer chain. The morning booklet reminder stays. */
export function fastingGuideSlotYieldsToUpperRoom(slot: { day: number; kind: FastingGuideNotifyKind }) {
  return slot.day === 12 && (slot.kind === "prayer_6pm" || slot.kind === "prayer_8pm" || slot.kind === "prayer_midnight");
}

/** Legacy helper — morning guide only. */
export function fastingGuideNotifyDue(reference = new Date()) {
  const slot = fastingGuideNotifySlotDue(reference);
  return slot?.kind === "morning_guide" ? slot.day : null;
}