import {
  FASTING_GUIDE_DAYS,
  type FastingGuideNotifyKind,
} from "@/lib/fasting-guide-2026";
import { SHIFT_YOUR_MORNING_ID } from "@/lib/meeting-catalog";

export function fastingGuidePushPayload(day: number, kind: FastingGuideNotifyKind) {
  const [focus] = FASTING_GUIDE_DAYS[day - 1];
  const guideUrl = `/fasting-prayer-2027/day/${day}`;
  const prayerUrl = `${guideUrl}#prayer-line`;

  switch (kind) {
    case "morning_guide":
      return {
        title: `Day ${day} · 14 Days of Prayer`,
        body: `${focus}. Tap to read today's scriptures and prophetic prayers.`,
        url: guideUrl,
      };
    case "prayer_morning":
      return {
        title: "Morning Prayer",
        body: `${focus}. 8:00 AM MST. Tap to open today's prayer and join the Prayer Line.`,
        url: prayerUrl,
      };
    case "prayer_6pm":
      return {
        title: "Evening Prayer (6:00 PM)",
        body: `${focus}. Tap to open today's prayer and join the Prayer Line.`,
        url: prayerUrl,
      };
    case "prayer_8pm":
      return {
        title: "Evening Prayer (8:00 PM)",
        body: `${focus}. Tap to open today's prayer and join the Prayer Line.`,
        url: prayerUrl,
      };
    case "prayer_midnight":
      return {
        title: "Midnight Prayer",
        body: `${focus}. 12:00 AM MST. Tap to open today's prayer and join the Prayer Line.`,
        url: prayerUrl,
      };
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

export function fastingGuideZoomJoinPath() {
  return `/api/meetings/join?meetingId=${encodeURIComponent(SHIFT_YOUR_MORNING_ID)}&source=fasting_guide`;
}