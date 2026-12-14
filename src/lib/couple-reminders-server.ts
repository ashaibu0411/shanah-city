import { getActiveCoupleLinkForUserId, getCoupleLinkById } from "@/lib/couple-link-server";
import { publishedDevotionals } from "@/lib/couple-content-server";
import { listCoupleDevotionReminderUserIds } from "@/lib/couple-notify-prefs";
import { sendDueDateReminders } from "@/lib/couple-date-night-server";
import { calendarReminderPush, loveNotePush, loveStudioPush } from "@/lib/couple-notify-payload";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import {
  occurrenceDateKeysInWindow,
  occurrenceInstant,
  recurrenceRuleFromKind,
  reminderIsDue,
} from "@/lib/couple-calendar-recurrence";
import type { CoupleCalendarEventRecord } from "@/lib/couple-calendar-types";
import { addDaysToDateKey, getZonedDateParts } from "@/lib/denver-time";
import { useDatabase } from "@/lib/use-database";
import * as coupleCalendarDb from "@/lib/stores/couple-calendar-db";
import * as coupleCalendarJson from "@/lib/stores/couple-calendar-json";
import * as coupleLoveNoteDb from "@/lib/stores/couple-love-note-db";
import * as coupleLoveNoteJson from "@/lib/stores/couple-love-note-json";
import * as coupleLoveStudioDb from "@/lib/stores/couple-love-studio-db";
import * as coupleLoveStudioJson from "@/lib/stores/couple-love-studio-json";
import { sendDueDailyReminders } from "@/lib/couple-daily-server";
import { sendDueAnniversaryReminders, sendDueGoalReminders } from "@/lib/couple-shared-life-server";

const calendarStore = () => (useDatabase() ? coupleCalendarDb : coupleCalendarJson);
const noteStore = () => (useDatabase() ? coupleLoveNoteDb : coupleLoveNoteJson);

function dueOccurrences(master: CoupleCalendarEventRecord, now: Date) {
  const timezone = master.timezone || "America/Denver";
  const today = getZonedDateParts(now, timezone).dateKey;
  const startKey = getZonedDateParts(new Date(master.startAt), timezone).dateKey;
  const endKey = master.recurrenceEnd
    ? getZonedDateParts(new Date(master.recurrenceEnd), timezone).dateKey
    : null;
  const rule = recurrenceRuleFromKind(master.recurrence ?? "none", {
    interval: master.customInterval,
    unit: master.customUnit,
    endDateKey: endKey,
  });
  return occurrenceDateKeysInWindow({
    startDateKey: startKey,
    rule,
    fromDateKey: addDaysToDateKey(today, -1),
    untilDateKey: addDaysToDateKey(today, 2),
  })
    .map((key) => {
      const instant = occurrenceInstant(key, new Date(master.startAt), timezone, master.allDay);
      return instant ? { key, instant } : null;
    })
    .filter((item): item is { key: string; instant: Date } => item !== null);
}

export async function processCoupleReminders(now = new Date()) {
  const masters = await calendarStore().listReminderCandidateEvents();
  const overridesByCouple = new Map<string, CoupleCalendarEventRecord[]>();
  let reminders = 0;

  for (const master of masters) {
    if (!overridesByCouple.has(master.coupleLinkId)) {
      const records = await calendarStore().listCoupleCalendarEvents(master.coupleLinkId);
      overridesByCouple.set(
        master.coupleLinkId,
        records.filter((record) => record.seriesId),
      );
    }
    const overrides = overridesByCouple.get(master.coupleLinkId) ?? [];
    const link = await getCoupleLinkById(master.coupleLinkId);
    if (!link || link.status !== "active") continue;
    const offsets = master.reminderMinutes?.length
      ? master.reminderMinutes
      : master.reminderMin != null
        ? [master.reminderMin]
        : [];

    for (const occurrence of dueOccurrences(master, now)) {
      const override = overrides.find(
        (item) => item.seriesId === master.id && item.occurrenceKey === occurrence.key,
      );
      if (override?.cancelled) continue;
      const start = override?.startAt ? new Date(override.startAt) : occurrence.instant;
      if (Number.isNaN(start.getTime())) continue;
      for (const offset of offsets) {
        if (!reminderIsDue(start, offset, now)) continue;
        const push = calendarReminderPush(master.id, start.toISOString(), master.timezone, offset);
        for (const partnerId of [link.userAId, link.userBId]) {
          await notifyLinkedPartner({
            partnerId,
            coupleLinkId: link.id,
            kind: "calendar-reminder",
            payload: { title: push.title, body: push.body, url: push.url },
            dedupeKey: push.dedupeKey,
          });
          reminders += 1;
        }
      }
    }
  }

  const dueNotes = await noteStore().listDueScheduledLoveNotes(now);
  let notes = 0;
  for (const note of dueNotes) {
    const claimed = await noteStore().claimScheduledLoveNote(note.id, now);
    if (!claimed) continue;
    const link = await getCoupleLinkById(note.coupleLinkId);
    if (!link || link.status !== "active") {
      await noteStore().releaseScheduledLoveNote(note.id);
      continue;
    }
    const partnerId = note.fromUserId === link.userAId ? link.userBId : link.userAId;
    try {
      const studio = useDatabase() ? coupleLoveStudioDb : coupleLoveStudioJson;
      const studioCard = await studio.getStudioCardByNoteId(note.id);
      const design = studioCard ? (JSON.parse(studioCard.designJson) as { voiceMediaId?: string | null }) : null;
      const push = studioCard
        ? loveStudioPush(note.id, design?.voiceMediaId ? "voice" : "surprise")
        : loveNotePush(note.id);
      await notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: studioCard ? "love-studio" : "love-note",
        payload: { title: push.title, body: push.body, url: push.url },
        dedupeKey: push.dedupeKey,
      });
      notes += 1;
    } catch (error) {
      await noteStore().releaseScheduledLoveNote(note.id);
      console.error("[couples-reminders] note", error instanceof Error ? error.message : "failed");
    }
  }

  let daily = 0;
  try {
    daily = await sendDueDailyReminders(now);
  } catch (error) {
    console.error("[couples-reminders] daily", error instanceof Error ? error.message : "failed");
  }

  let anniversaries = 0;
  try {
    anniversaries = await sendDueAnniversaryReminders(now);
  } catch (error) {
    console.error("[couples-reminders] anniversary", error instanceof Error ? error.message : "failed");
  }

  let goals = 0;
  try {
    goals = await sendDueGoalReminders(now);
  } catch (error) {
    console.error("[couples-reminders] goals", error instanceof Error ? error.message : "failed");
  }

  let dates = 0;
  try {
    dates = await sendDueDateReminders(now);
  } catch (error) {
    console.error("[couples-reminders] dates", error instanceof Error ? error.message : "failed");
  }

  let devotions = 0;
  try {
    devotions = await sendDueMarriageDevotionReminders(now);
  } catch (error) {
    console.error("[couples-reminders] devotion", error instanceof Error ? error.message : "failed");
  }

  return { reminders, notes, daily, anniversaries, goals, dates, devotions };
}

async function sendDueMarriageDevotionReminders(now: Date) {
  const parts = getZonedDateParts(now);
  if (parts.hour < 8 || parts.hour >= 11) return 0;
  const published = await publishedDevotionals(now);
  if (published.length === 0) return 0;
  const userIds = await listCoupleDevotionReminderUserIds();
  let sent = 0;
  for (const userId of userIds) {
    const link = await getActiveCoupleLinkForUserId(userId);
    if (!link) continue;
    try {
      await notifyLinkedPartner({
        partnerId: userId,
        coupleLinkId: link.id,
        kind: "devotion-reminder",
        payload: {
          title: "A marriage devotion",
          body: "A devotion is ready when you want to read it together.",
          url: "/couples/marriage/devotionals/library",
        },
        dedupeKey: `couple-devotion-reminder:${userId}:${parts.dateKey}`,
      });
      sent += 1;
    } catch (error) {
      console.error("[couples-reminders] devotion", error instanceof Error ? error.message : "failed");
    }
  }
  return sent;
}
