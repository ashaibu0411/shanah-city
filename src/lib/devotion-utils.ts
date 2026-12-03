import type { Devotion } from "@/lib/types";
import { defaultDevotionScheduleTime, isDevotionNotifyDue } from "@/lib/devotion-schedule";
import { denverWallClockToDate, getZonedDateParts } from "@/lib/denver-time";

export type DevotionPublishMode = "now" | "schedule" | "draft";

export function estimateReadingTime(parts: {
  verse?: string;
  content?: string;
  prayer?: string;
}) {
  const stripMarkers = (value: string) => value.replace(/[*_]/g, "");
  const text = [parts.verse, parts.content, parts.prayer]
    .filter(Boolean)
    .map((part) => stripMarkers(part ?? ""))
    .join(" ");
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 180));
  return `${minutes} min`;
}

export function formatDisplayDateFromInput(dateInput: string) {
  const [year, month, day] = dateInput.split("-").map(Number);
  if (!year || !month || !day) {
    return dateInput;
  }
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function toDateInputValue(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return getZonedDateParts(date).dateKey;
}

export function toTimeInputValue(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return defaultDevotionScheduleTime();
  }
  const zoned = getZonedDateParts(date);
  return `${String(zoned.hour).padStart(2, "0")}:${String(zoned.minute).padStart(2, "0")}`;
}

export function combineScheduleInputs(dateInput: string, timeInput: string) {
  return denverWallClockToDate(dateInput, timeInput);
}

export function defaultScheduleDateInput() {
  return getZonedDateParts().dateKey;
}

export function isDevotionPubliclyVisible(devotion: Devotion, now = new Date()) {
  if (devotion.published === false) {
    return false;
  }
  if (!devotion.publishAt) {
    return true;
  }
  return new Date(devotion.publishAt) <= now;
}

export function getDevotionStatus(
  devotion: Devotion,
  now = new Date(),
): "draft" | "scheduled" | "live" {
  if (devotion.published === false) {
    return "draft";
  }
  if (devotion.publishAt && new Date(devotion.publishAt) > now) {
    return "scheduled";
  }
  return "live";
}

export function formatScheduleLabel(devotion: Devotion) {
  if (!devotion.publishAt) {
    return devotion.date;
  }
  return new Date(devotion.publishAt).toLocaleString(undefined, {
    timeZone: "America/Denver",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function resolveDevotionPublishFields(input: {
  publishMode?: DevotionPublishMode;
  scheduleDate?: string;
  scheduleTime?: string;
}) {
  const mode = input.publishMode ?? "schedule";
  const scheduleDate = input.scheduleDate || defaultScheduleDateInput();
  const scheduleTime = input.scheduleTime || defaultDevotionScheduleTime();
  const displayDate = formatDisplayDateFromInput(scheduleDate);

  if (mode === "draft") {
    return {
      published: false as const,
      publishAt: null,
      date: displayDate,
    };
  }

  if (mode === "now") {
    const now = new Date();
    return {
      published: true as const,
      publishAt: now.toISOString(),
      date: formatDisplayDateFromInput(toDateInputValue(now)),
    };
  }

  const publishAt = combineScheduleInputs(scheduleDate, scheduleTime);
  return {
    published: true as const,
    publishAt: publishAt.toISOString(),
    date: displayDate,
  };
}

export function devotionToPublishMode(
  devotion: Devotion,
  now = new Date(),
): DevotionPublishMode {
  if (devotion.published === false) {
    return "draft";
  }
  if (devotion.publishAt && new Date(devotion.publishAt) > now) {
    return "schedule";
  }
  return devotion.publishAt ? "schedule" : "now";
}

export function devotionToScheduleInputs(devotion: Devotion) {
  if (devotion.publishAt) {
    return {
      scheduleDate: toDateInputValue(devotion.publishAt),
      scheduleTime: toTimeInputValue(devotion.publishAt),
    };
  }

  const parsed = Date.parse(devotion.date);
  if (!Number.isNaN(parsed)) {
    return {
      scheduleDate: toDateInputValue(new Date(parsed)),
      scheduleTime: defaultDevotionScheduleTime(),
    };
  }

  return {
    scheduleDate: defaultScheduleDateInput(),
    scheduleTime: defaultDevotionScheduleTime(),
  };
}

export function sortDevotionsForDisplay(a: Devotion, b: Devotion) {
  const aTime = new Date(a.publishAt ?? a.updatedAt ?? a.createdAt ?? a.date).getTime();
  const bTime = new Date(b.publishAt ?? b.updatedAt ?? b.createdAt ?? b.date).getTime();
  return bTime - aTime;
}

export function devotionMatchesDenverDate(devotion: Devotion, dateKey: string) {
  if (devotion.publishAt) {
    return toDateInputValue(devotion.publishAt) === dateKey;
  }
  const parsed = Date.parse(devotion.date);
  if (!Number.isNaN(parsed)) {
    return toDateInputValue(new Date(parsed)) === dateKey;
  }
  return false;
}

export function pickTodayDevotionForNotify(devotions: Devotion[], now = new Date()) {
  const todayKey = getZonedDateParts(now).dateKey;
  const forToday = devotions
    .filter(
      (devotion) =>
        devotion.published !== false && devotionMatchesDenverDate(devotion, todayKey),
    )
    .sort(sortDevotionsForDisplay);
  const churchWide = forToday.filter((devotion) => !devotionHasTag(devotion, DEVOTION_TAG_COUPLES));
  return churchWide[0] ?? forToday[0] ?? null;
}

export function pickTodayDevotion(devotions: Devotion[], now = new Date()) {
  const visible = devotions.filter((devotion) => isDevotionPubliclyVisible(devotion, now));
  if (visible.length === 0) {
    return null;
  }

  const todayKey = getZonedDateParts(now).dateKey;
  const todays = visible.filter((devotion) => devotionMatchesDenverDate(devotion, todayKey));

  // Prefer the newest devotion for today; otherwise show the newest live devotion.
  return todays[0] ?? visible[0];
}

export function shouldNotifyDevotionPublish(devotion: Devotion, now = new Date()) {
  if (devotion.notifiedAt) return false;
  if (devotion.published === false) return false;
  if (!devotion.publishAt) return true;
  if (new Date(devotion.publishAt) <= now) return true;
  // During the 7:30 AM Denver window, allow same-day scheduled devotions that go live at 7:30.
  if (isDevotionNotifyDue(now)) {
    return devotionMatchesDenverDate(devotion, getZonedDateParts(now).dateKey);
  }
  return false;
}

export function devotionHasAudio(devotion: Devotion) {
  return Boolean(devotion.audioUrl?.trim());
}

const DEVICE_TTS_AUDIO_NAMES = new Set([
  "device narration",
  "device tts",
  "text-to-speech",
  "text to speech",
]);

/** A stored, published devotion recording. Device text-to-speech is not an archive entry. */
export function isArchivedDevotionRecording(
  devotion: Pick<Devotion, "published" | "publishAt" | "audioUrl" | "audioName">,
  now = new Date(),
) {
  if (!isDevotionPubliclyVisible(devotion as Devotion, now)) return false;
  const url = devotion.audioUrl?.trim() ?? "";
  if (!url || url.startsWith("blob:") || url.startsWith("data:")) return false;
  const name = devotion.audioName?.trim().toLowerCase() ?? "";
  if (DEVICE_TTS_AUDIO_NAMES.has(name)) return false;
  return true;
}

export function devotionEditorBody(
  devotion: Pick<Devotion, "verse" | "reference" | "content" | "prayer">,
) {
  const parts: string[] = [];
  if (devotion.reference?.trim() || devotion.verse?.trim()) {
    if (devotion.reference?.trim()) {
      parts.push(`**${devotion.reference.trim()}**`);
    }
    if (devotion.verse?.trim()) {
      parts.push(devotion.verse.trim());
    }
  }
  if (devotion.content?.trim()) {
    parts.push(devotion.content.trim());
  }
  if (devotion.prayer?.trim()) {
    parts.push(`**Prayer**\n${devotion.prayer.trim()}`);
  }
  return parts.join("\n\n");
}

export function devotionFieldsFromEditorBody(body: string) {
  return {
    verse: "",
    reference: "",
    content: body.trim(),
    prayer: "",
  };
}

export function devotionHasLegacySections(
  devotion: Pick<Devotion, "verse" | "reference" | "prayer">,
) {
  return Boolean(devotion.verse?.trim() || devotion.reference?.trim() || devotion.prayer?.trim());
}

export const DEVOTION_TAG_COUPLES = "couples";

export const DEVOTION_TAGS = [{ value: DEVOTION_TAG_COUPLES, label: "For couples" }] as const;

export function normalizeDevotionTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))];
}

export function devotionHasTag(devotion: Pick<Devotion, "tags">, tag: string) {
  return normalizeDevotionTags(devotion.tags).includes(tag);
}

export function filterDevotionsByTag(devotions: Devotion[], tag: string) {
  return devotions.filter((devotion) => devotionHasTag(devotion, tag));
}
