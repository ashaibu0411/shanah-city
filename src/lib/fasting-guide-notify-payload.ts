import {
  FASTING_GUIDE_DAYS,
  type FastingGuideNotifyKind,
} from "@/lib/fasting-guide-2026";
import { SHIFT_YOUR_MORNING_ID } from "@/lib/meeting-catalog";

export function fastingGuidePushPayload(day: number, kind: FastingGuideNotifyKind) {
  const [focus] = FASTING_GUIDE_DAYS[day - 1];
  const guideUrl = `/fasting-prayer-2027/day/${day}`;
  const scheduleUrl = `${guideUrl}#prayer-times`;

  switch (kind) {
    case "morning_guide":
      return {
        title: `Day ${day} · 14 Days of Prayer`,
        body: `${focus}. Tap to read today's scriptures and prophetic prayers.`,
        url: guideUrl,
      };
    case "prayer_6pm":
      return {
        title: `6:00 PM prayer · Day ${day}`,
        body: `${focus}. Tap for today's guide and Zoom links before the 6:00 PM MST prayer time.`,
        url: scheduleUrl,
      };
    case "prayer_8pm":
      return {
        title: `8:00 PM prayer · Day ${day}`,
        body: `${focus}. Tap for today's guide and the Prayer Line before 8:00 PM MST.`,
        url: scheduleUrl,
      };
    case "prayer_midnight":
      return {
        title: `Midnight prayer · Day ${day}`,
        body: `${focus}. Closing prayer at 12:00 AM MST. Tap for today's guide and the Prayer Line.`,
        url: guideUrl,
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