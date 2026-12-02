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
  "6:00 PM",
  "8:00 PM",
  "12:00 AM — Midnight",
] as const;

export const FASTING_GUIDE_NOTIFY_SLOTS: {
  kind: FastingGuideNotifyKind;
  hour: number;
  minute: number;
  windowMinutes: number;
}[] = [
  { kind: "morning_guide", hour: 17, minute: 30, windowMinutes: 15 },
  { kind: "prayer_morning", hour: 7, minute: 55, windowMinutes: 15 },
  { kind: "prayer_6pm", hour: 17, minute: 55, windowMinutes: 15 },
  { kind: "prayer_8pm", hour: 19, minute: 55, windowMinutes: 15 },
  /** Closing prayer for the fasting day (11:55 PM MST, still on that calendar day). */
  { kind: "prayer_midnight", hour: 23, minute: 55, windowMinutes: 5 },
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
    const start = slot.hour * 60 + slot.minute;
    // Windows may cross the hour so the :00/:05/:10 retry crons still match.
    if (nowMinutes >= start && nowMinutes < start + slot.windowMinutes) {
      return { day, kind: slot.kind };
    }
  }
  return null;
}

/** Legacy helper — morning guide only. */
export function fastingGuideNotifyDue(reference = new Date()) {
  const slot = fastingGuideNotifySlotDue(reference);
  return slot?.kind === "morning_guide" ? slot.day : null;
}