/**
 * Isolated linked-couple verification. Uses a temp data directory and never
 * opens the production database or a push provider.
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PublicMember } from "@/lib/auth-types";

const isolated = mkdtempSync(join(tmpdir(), "couples-hub-release-"));
process.chdir(isolated);
process.env.MARRIAGE_E2E_ISOLATED = "1";
process.env.AUTH_DATA_DIR = join(isolated, "data");
for (const key of [
  "DATABASE_URL",
  "DIRECT_URL",
  "DIRECT_DATABASE_URL",
  "VAPID_PRIVATE_KEY",
  "VAPID_SUBJECT",
  "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
  "FIREBASE_SERVICE_ACCOUNT_JSON",
  "APNS_KEY_P8",
  "APNS_KEY_ID",
  "APNS_TEAM_ID",
]) {
  delete process.env[key];
}

function member(id: string, role: PublicMember["role"] = "member"): PublicMember {
  return {
    id,
    name: id,
    email: `${id}@isolated.test`,
    campusId: "colorado",
    role,
    family: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

async function main() {
  const { createCoupleLink, updateCoupleLinkStatus } = await import("../src/lib/stores/couple-link-json");
  const { getZonedDateParts } = await import("../src/lib/denver-time");
  const { addDaysToDateKey } = await import("../src/lib/denver-time");
  const notes = await import("../src/lib/couple-love-note-server");
  const calendar = await import("../src/lib/couple-calendar-server");
  const reminders = await import("../src/lib/couple-reminders-server");
  const { isPushConfigured } = await import("../src/lib/push-server");
  const { isNativePushConfigured } = await import("../src/lib/native-push-server");

  assert.equal(isPushConfigured(), false);
  assert.equal(isNativePushConfigured(), false);

  const ada = member("ada");
  const ben = member("ben");
  const outsider = member("outsider", "leader");
  const pending = await createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await updateCoupleLinkStatus(pending.id, "active");

  const today = getZonedDateParts().dateKey;

  const scheduled = await notes.sendCoupleLoveNoteForUser(ada, {
    noteType: "appreciation",
    body: "A private scheduled sentence that Ben must not see yet.",
    scheduledFor: new Date(Date.now() + 3 * 60 * 60_000).toISOString(),
  });
  assert.equal(scheduled.notes.some((note) => note.isScheduled), true);
  const benBefore = await notes.getCoupleLoveNotesForUser(ben);
  assert.equal(
    benBefore.notes.some((note) => note.body.includes("must not see")),
    false,
    "scheduled note is hidden from the recipient",
  );

  const sent = await notes.sendCoupleLoveNoteForUser(ada, {
    noteType: "encouragement",
    body: "I noticed how you prayed tonight.",
  });
  const live = sent.notes.find((note) => note.body.startsWith("I noticed"));
  assert.ok(live);
  assert.equal(live.isFromMe, true);

  const benInbox = await notes.getCoupleLoveNotesForUser(ben);
  const received = benInbox.notes.find((note) => note.id === live.id);
  assert.ok(received);
  assert.equal(received.isUnread, true);
  assert.equal(benInbox.unreadCount >= 1, true);

  const read = await notes.markCoupleLoveNoteReadForUser(ben, live.id);
  const readNote = read.notes.find((note) => note.id === live.id);
  assert.equal(readNote?.isUnread, false);
  assert.ok(readNote?.readAt);

  const reacted = await notes.reactToCoupleLoveNoteForUser(ben, live.id, "❤️");
  assert.equal(reacted.notes.find((note) => note.id === live.id)?.reactions.some((item) => item.emoji === "❤️"), true);

  const saved = await notes.favoriteCoupleLoveNoteForUser(ada, live.id);
  assert.equal(saved.notes.find((note) => note.id === live.id)?.isFavorite, true);
  const favorites = await notes.getCoupleLoveNotesForUser(ada, { filter: "favorites" });
  assert.equal(favorites.notes.some((note) => note.id === live.id), true);

  const reply = await notes.sendCoupleLoveNoteForUser(ben, {
    noteType: "appreciation",
    body: "That prayer meant a lot.",
    replyToId: live.id,
  });
  assert.equal(reply.notes.some((note) => note.replyToId === live.id), true);

  await assert.rejects(() => notes.getCoupleLoveNotesForUser(outsider), /marriage space|access/i);
  await assert.rejects(() => notes.markCoupleLoveNoteReadForUser(outsider, live.id), /marriage space|access|not in your marriage/i);

  async function datesFor(title: string) {
    const feed = await calendar.getCoupleCalendarForUser(ada);
    return feed.items
      .filter((item) => item.title === title)
      .map((item) => item.occurrenceKey ?? item.startsOn)
      .filter((value): value is string => Boolean(value))
      .sort();
  }

  await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Weekly walk",
    dateKey: today,
    time: "18:00",
    recurrence: "weekly",
    reminderMinutes: [60, 1440],
    category: "date",
  });
  const weekly = await datesFor("Weekly walk");
  assert.ok(weekly.includes(today));
  assert.ok(weekly.includes(addDaysToDateKey(today, 7)));
  assert.equal(weekly.includes(addDaysToDateKey(today, 1)), false);

  await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Month mark",
    dateKey: "2026-01-31",
    time: "12:00",
    recurrence: "monthly",
    category: "general",
  });
  const monthly = await datesFor("Month mark");
  assert.ok(monthly.includes("2026-01-31"));
  assert.ok(monthly.includes("2026-02-28"));
  assert.ok(monthly.includes("2026-03-31"));

  await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Year mark",
    dateKey: "2024-02-29",
    time: "12:00",
    recurrence: "yearly",
    category: "anniversary",
  });
  const yearly = await datesFor("Year mark");
  assert.ok(yearly.includes("2026-02-28") || yearly.includes("2024-02-29") || yearly.includes("2028-02-29"));
  assert.equal(yearly.includes("2025-02-28") || yearly.includes("2028-02-29") || yearly.includes("2026-02-28"), true);

  await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Custom rhythm",
    dateKey: today,
    time: "15:00",
    recurrence: "custom",
    customInterval: 3,
    customUnit: "day",
    category: "general",
  });
  const custom = await datesFor("Custom rhythm");
  assert.ok(custom.includes(today));
  assert.ok(custom.includes(addDaysToDateKey(today, 3)));
  assert.equal(custom.includes(addDaysToDateKey(today, 1)), false);

  const feed = await calendar.getCoupleCalendarForUser(ada);
  const secondWalk = feed.items.find(
    (item) => item.title === "Weekly walk" && item.occurrenceKey === addDaysToDateKey(today, 7),
  );
  assert.ok(secondWalk?.id.includes("@"));
  await calendar.updateCoupleCalendarEventForUser(ada, secondWalk.id, {
    title: "Weekly walk",
    dateKey: addDaysToDateKey(today, 7),
    time: "19:30",
    editScope: "occurrence",
    occurrenceKey: addDaysToDateKey(today, 7),
    notes: "Only this Saturday.",
  });
  const afterOne = await calendar.getCoupleCalendarForUser(ada);
  const edited = afterOne.items.find((item) => item.occurrenceKey === addDaysToDateKey(today, 7) && item.seriesId);
  const firstStill = afterOne.items.find((item) => item.occurrenceKey === today && item.title === "Weekly walk");
  assert.equal(edited?.notes?.includes("Only this Saturday"), true);
  assert.equal(Boolean(firstStill?.notes?.includes("Only this Saturday")), false);

  const third = addDaysToDateKey(today, 14);
  await calendar.updateCoupleCalendarEventForUser(ada, `${secondWalk.masterId}@${third}`, {
    title: "Future walks",
    dateKey: third,
    time: "18:00",
    recurrence: "weekly",
    editScope: "future",
    occurrenceKey: third,
  });
  const afterFuture = await calendar.getCoupleCalendarForUser(ada);
  assert.ok(afterFuture.items.some((item) => item.title === "Weekly walk" && item.occurrenceKey === today));
  assert.ok(afterFuture.items.some((item) => item.title === "Future walks" && item.occurrenceKey === third));

  const futureDay = afterFuture.items.find(
    (item) => item.title === "Future walks" && item.occurrenceKey === addDaysToDateKey(today, 21),
  );
  assert.ok(futureDay);
  await calendar.deleteCoupleCalendarEventForUser(ada, futureDay.id, {
    editScope: "occurrence",
    occurrenceKey: futureDay.occurrenceKey,
  });
  const afterCancelOne = await calendar.getCoupleCalendarForUser(ada);
  assert.equal(
    afterCancelOne.items.some(
      (item) => item.title === "Future walks" && item.occurrenceKey === addDaysToDateKey(today, 21),
    ),
    false,
  );
  assert.ok(afterCancelOne.items.some((item) => item.title === "Future walks" && item.occurrenceKey === third));

  const series = afterCancelOne.items.find((item) => item.title === "Future walks" && item.occurrenceKey === third);
  assert.ok(series);
  await calendar.deleteCoupleCalendarEventForUser(ada, series.masterId ?? series.id, { editScope: "series" });
  const afterSeries = await calendar.getCoupleCalendarForUser(ada);
  assert.equal(afterSeries.items.some((item) => item.title === "Future walks"), false);
  const remainingWalk = afterSeries.items.find((item) => item.title === "Weekly walk");
  assert.ok(remainingWalk);
  await calendar.deleteCoupleCalendarEventForUser(ada, remainingWalk.masterId ?? remainingWalk.id, {
    editScope: "series",
  });
  const afterWalk = await calendar.getCoupleCalendarForUser(ada);
  assert.equal(afterWalk.items.some((item) => item.title === "Weekly walk"), false);

  await assert.rejects(() => calendar.getCoupleCalendarForUser(outsider), /marriage space|access/i);

  const dueAt = new Date(Date.now() - 2 * 60_000);
  const dueParts = getZonedDateParts(dueAt, "America/Denver");
  const dueTime = `${String(dueParts.hour).padStart(2, "0")}:${String(dueParts.minute).padStart(2, "0")}`;
  const due = await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Due reminder",
    dateKey: dueParts.dateKey,
    time: dueTime,
    recurrence: "none",
    reminderMinutes: [0],
    category: "general",
  });
  const firstPass = await reminders.processCoupleReminders(new Date());
  assert.equal(firstPass.reminders >= 2, true, "both partners are considered for a due reminder");
  await calendar.deleteCoupleCalendarEventForUser(ada, due.id, { editScope: "series" });
  const afterDelete = await reminders.processCoupleReminders(new Date());
  assert.equal(afterDelete.reminders, 0, "a cancelled event does not remind again");

  const hidden = benBefore.notes.find((note) => note.isScheduled);
  assert.equal(hidden, undefined);
  const dueNotes = await import("../src/lib/stores/couple-love-note-json");
  const waiting = await dueNotes.listDueScheduledLoveNotes(new Date(Date.now() + 4 * 60 * 60_000));
  const scheduledRow = waiting.find((note) => note.body.includes("must not see"));
  assert.ok(scheduledRow);
  assert.equal(await dueNotes.claimScheduledLoveNote(scheduledRow.id, new Date()), true);
  assert.equal(await dueNotes.claimScheduledLoveNote(scheduledRow.id, new Date()), false, "delivery is claimed once");
  const benAfter = await notes.getCoupleLoveNotesForUser(ben);
  assert.equal(benAfter.notes.some((note) => note.id === scheduledRow.id), true);

  console.log("couples-hub-phase2-release.test.ts passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
