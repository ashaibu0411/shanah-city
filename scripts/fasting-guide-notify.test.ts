import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  fastingGuideDay,
  fastingGuideNotifySlotDue,
  FASTING_GUIDE_END,
  FASTING_GUIDE_PRAYER_TIMES_MST,
  FASTING_GUIDE_START,
  isCancelledFastingPrayerKind,
} from "../src/lib/fasting-guide-2026";
import { shiftYourEveningMeeting } from "../src/lib/meeting-catalog";
import { listScheduleAssignmentDates } from "../src/lib/prayer-schedule-types";
import { isPrayerReminderDue } from "../src/lib/prayer-schedule";
import { fastingGuidePushPayload } from "../src/lib/fasting-guide-notify-payload";
import {
  emptyPushDeliveryResult,
  fastingDeviceDeliveryComplete,
  fastingDeviceReceiptKey,
} from "../src/lib/push-delivery-utils";

test("the 7:00 AM booklet cron is removed and 5:30 PM Denver is scheduled", () => {
  const cron = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    crons: { path: string; schedule: string }[];
  };
  const fasting = cron.crons
    .filter((item) => item.path === "/api/cron/fasting-guide")
    .map((item) => item.schedule);
  const obsolete = [
    "0,5,10 14 30 11 *",
    "0,5,10 14 1-13 12 *",
    "55 14 30 11 *",
    "55 14 1-13 12 *",
    "0,5,10 15 30 11 *",
    "0,5,10 15 1-13 12 *",
    "55 0 1-14 12 *",
    "0,5,10 1 1-14 12 *",
    "55 2 1-14 12 *",
    "0,5,10 3 1-14 12 *",
    "55,56,57,58,59 6 1-14 12 *",
  ];
  for (const schedule of obsolete) assert.equal(fasting.includes(schedule), false, schedule);
  for (const schedule of [
    "58,59 0 1-14 12 *",
    "0,1 1 1-14 12 *",
    "58,59 2 1-14 12 *",
    "0,1 3 1-14 12 *",
  ]) {
    assert.equal(fasting.includes(schedule), false, schedule);
  }
  for (const schedule of [
    "30,35,40 0 1-14 12 *",
    "58,59 14 1-13 12 *",
    "0,1 15 1-13 12 *",
    "58,59 6 1-14 12 *",
  ]) {
    assert.equal(fasting.includes(schedule), true, schedule);
  }
  const morning = cron.crons.find((item) => item.path === "/api/cron/morning-prayer");
  assert.equal(morning?.schedule, "52,57,2,7,12,17 13,14,15 * * 1-5");
  const devotions = cron.crons.filter((item) => item.path === "/api/cron/publish-devotions").map((item) => item.schedule);
  assert.deepEqual(devotions, ["25,35,45,55 13 * * *", "5,15,25,35,45,55 14 * * *", "5,15 15 * * *"]);
});

test("fasting window is Nov 30 through Dec 13 Denver", () => {
  assert.equal(fastingGuideDay(new Date("2026-11-29T15:00:00Z")), null);
  assert.equal(fastingGuideDay(new Date("2026-11-30T15:00:00Z")), 1);
  assert.equal(fastingGuideDay(new Date(`${FASTING_GUIDE_END}T15:00:00Z`)), 14);
  assert.equal(fastingGuideDay(new Date("2026-12-14T15:00:00Z")), null);
});

test("daily booklet is 5:30 PM Denver, and 7:00 AM no longer opens the guide", () => {
  const evening = new Date("2026-12-03T00:30:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(evening), { day: 3, kind: "morning_guide" });
  const retry = new Date("2026-12-03T00:40:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(retry), { day: 3, kind: "morning_guide" });
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-03T00:45:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T14:00:00Z")), null);
  const lastDay = new Date("2026-12-14T00:32:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(lastDay), { day: 14, kind: "morning_guide" });
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-15T00:32:00Z")), null);
});

test("prayer reminders open two minutes before each session and the old five-minute times do not", () => {
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-01T14:55:00Z")), null);
  assert.deepEqual(fastingGuideNotifySlotDue(new Date("2026-12-01T14:58:00Z")), { day: 2, kind: "prayer_morning" });
  assert.deepEqual(fastingGuideNotifySlotDue(new Date("2026-12-01T15:01:00Z")), { day: 2, kind: "prayer_morning" });
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-01T15:02:00Z")), null);

  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-01T00:58:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T00:55:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T00:58:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T01:01:00Z")), null);

  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T02:55:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T02:58:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T03:02:00Z")), null);

  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T06:55:00Z")), null);
  assert.deepEqual(fastingGuideNotifySlotDue(new Date("2026-12-02T06:58:00Z")), { day: 2, kind: "prayer_midnight" });
  assert.deepEqual(fastingGuideNotifySlotDue(new Date("2026-12-14T06:58:00Z")), { day: 14, kind: "prayer_midnight" });
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-14T07:00:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-15T06:58:00Z")), null);
});

test("push payloads use the fasting wording and open the guide or prayer line", () => {
  const guide = fastingGuidePushPayload(3, "morning_guide");
  assert.equal(guide.title, "Today's Fasting & Prayer Guide");
  assert.equal(guide.body, "Prepare your heart and review today's scriptures and prayer points.");
  assert.equal(guide.url, "/fasting-prayer-2027/day/3");

  const morning = fastingGuidePushPayload(3, "prayer_morning");
  assert.equal(morning.title, "Morning Prayer Begins in 2 Minutes");
  assert.equal(morning.body, "Join us as we seek God together during our fasting and prayer.");
  assert.equal(morning.url, "/fasting-prayer-2027/day/3#prayer-line");

  const evening = fastingGuidePushPayload(3, "prayer_6pm");
  assert.equal(evening.title, "Prayer Begins in 2 Minutes");
  assert.equal(evening.body, "Get ready to join the Shanah City prayer line.");
  assert.equal(evening.url, fastingGuidePushPayload(3, "prayer_8pm").url);

  const midnight = fastingGuidePushPayload(14, "prayer_midnight");
  assert.equal(midnight.title, "Midnight Prayer Begins in 2 Minutes");
  assert.equal(midnight.body, "Join us as we close the day in prayer.");
  assert.equal(midnight.url, "/fasting-prayer-2027/day/14#prayer-line");
});

test("Fasting cancellations are independent of the weekly evening meeting", () => {
  assert.equal(isCancelledFastingPrayerKind("prayer_6pm"), true);
  assert.equal(isCancelledFastingPrayerKind("prayer_8pm"), true);
  assert.equal(isCancelledFastingPrayerKind("prayer_midnight"), false);
  assert.deepEqual([...FASTING_GUIDE_PRAYER_TIMES_MST], ["8:00 AM", "12:00 AM — Midnight"]);
  assert.equal(shiftYourEveningMeeting().published, true);
  assert.equal(shiftYourEveningMeeting().notifyEnabled, true);
  assert.equal(isPrayerReminderDue("shift-your-evening", new Date("2026-12-16T02:57:00Z")), false);
  assert.deepEqual(listScheduleAssignmentDates("evening", "2026-12-15", 1), [
    "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-22",
  ]);
  assert.equal(isPrayerReminderDue("shift-your-morning", new Date("2026-12-14T14:55:00Z")), true);
});

test("device receipts stay unique per device and per session", () => {
  const phone = fastingDeviceReceiptKey("3:prayer_6pm", "device-a");
  const tablet = fastingDeviceReceiptKey("3:prayer_6pm", "device-b");
  const later = fastingDeviceReceiptKey("3:prayer_8pm", "device-a");
  assert.notEqual(phone, tablet);
  assert.notEqual(phone, later);
  assert.equal(phone, fastingDeviceReceiptKey("3:prayer_6pm", "device-a"));
  assert.equal(phone.startsWith("fasting-device:"), true);
});

test("inbox success does not close a fasting slot without a native accept", () => {
  const inboxOnly = emptyPushDeliveryResult(true);
  inboxOnly.eligibleUsers = 1;
  inboxOnly.nativeEligibleUsers = 1;
  inboxOnly.inboxRecorded = 1;
  inboxOnly.deliveredUsers = 1;
  assert.equal(fastingDeviceDeliveryComplete(inboxOnly), false);

  const nativeAccepted = emptyPushDeliveryResult(true);
  nativeAccepted.eligibleUsers = 1;
  nativeAccepted.nativeEligibleUsers = 1;
  nativeAccepted.inboxRecorded = 1;
  nativeAccepted.deliveredUsers = 1;
  nativeAccepted.nativeSent = 1;
  nativeAccepted.sent = 1;
  assert.equal(fastingDeviceDeliveryComplete(nativeAccepted), true);
});