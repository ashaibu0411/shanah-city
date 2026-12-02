import { type FastingGuideNotifyKind } from "@/lib/fasting-guide-2026";
import { SHIFT_YOUR_MORNING_ID } from "@/lib/meeting-catalog";

export function fastingGuidePushPayload(day: number, kind: FastingGuideNotifyKind) {
  const guideUrl = `/fasting-prayer-2027/day/${day}`;
  const prayerUrl = `${guideUrl}#prayer-line`;

  switch (kind) {
    case "morning_guide":
      return {
        title: "Today's Fasting & Prayer Guide",
        body: "Prepare your heart and review today's scriptures and prayer points.",
        url: guideUrl,
      };
    case "prayer_morning":
      return {
        title: "Morning Prayer Begins in 2 Minutes",
        body: "Join us as we seek God together during our fasting and prayer.",
        url: prayerUrl,
      };
    case "prayer_6pm":
    case "prayer_8pm":
      return {
        title: "Prayer Begins in 2 Minutes",
        body: "Get ready to join the Shanah City prayer line.",
        url: prayerUrl,
      };
    case "prayer_midnight":
      return {
        title: "Midnight Prayer Begins in 2 Minutes",
        body: "Join us as we close the day in prayer.",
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