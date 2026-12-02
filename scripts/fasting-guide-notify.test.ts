import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fastingGuideDay,
  fastingGuideNotifySlotDue,
  FASTING_GUIDE_END,
  FASTING_GUIDE_START,
} from "../src/lib/fasting-guide-2026";
import { fastingGuidePushPayload } from "../src/lib/fasting-guide-notify-payload";
import {
  emptyPushDeliveryResult,
  fastingDeviceDeliveryComplete,
} from "../src/lib/push-delivery-utils";

test("fasting window is Nov 30 through Dec 13 Denver", () => {
  assert.equal(fastingGuideDay(new Date("2026-11-29T15:00:00Z")), null);
  assert.equal(fastingGuideDay(new Date("2026-11-30T15:00:00Z")), 1);
  assert.equal(fastingGuideDay(new Date(`${FASTING_GUIDE_END}T15:00:00Z`)), 14);
  assert.equal(fastingGuideDay(new Date("2026-12-14T15:00:00Z")), null);
});

test("notify slots use Denver 7am, 7:55am, 5:55pm, 7:55pm, and 11:55pm", () => {
  const morning = new Date("2026-12-01T14:05:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(morning), { day: 2, kind: "morning_guide" });
  const morningPrayer = new Date("2026-12-01T14:55:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(morningPrayer), { day: 2, kind: "prayer_morning" });
  const morningPrayerRetry = new Date("2026-12-01T15:05:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(morningPrayerRetry), { day: 2, kind: "prayer_morning" });
  const six = new Date("2026-12-01T00:58:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(six), { day: 1, kind: "prayer_6pm" });
  const sixRetry = new Date("2026-12-02T01:05:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(sixRetry), { day: 2, kind: "prayer_6pm" });
  const eight = new Date("2026-12-01T02:58:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(eight), { day: 1, kind: "prayer_8pm" });
  const eightWindowStart = new Date("2026-12-02T02:55:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(eightWindowStart), { day: 2, kind: "prayer_8pm" });
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T03:11:00Z")), null);

  const midnightCloseDay1 = new Date("2026-12-01T06:57:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(midnightCloseDay1), { day: 1, kind: "prayer_midnight" });
  const midnightCloseDay14 = new Date("2026-12-14T06:57:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(midnightCloseDay14), { day: 14, kind: "prayer_midnight" });
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-15T06:57:00Z")), null);
  assert.equal(fastingGuideNotifySlotDue(new Date("2026-12-02T07:05:00Z")), null);
});

test("push payloads deep-link the guide or the prayer-line anchor", () => {
  assert.match(fastingGuidePushPayload(3, "morning_guide").url, /\/fasting-prayer-2027\/day\/3$/);
  assert.equal(fastingGuidePushPayload(3, "prayer_morning").title, "Morning Prayer");
  assert.match(fastingGuidePushPayload(3, "prayer_6pm").url, /#prayer-line$/);
  assert.match(fastingGuidePushPayload(3, "prayer_6pm").body, /Prayer Line/);
  assert.match(fastingGuidePushPayload(3, "prayer_midnight").url, /#prayer-line$/);
  assert.notEqual(
    fastingGuidePushPayload(3, "prayer_6pm").title,
    fastingGuidePushPayload(3, "prayer_8pm").title,
  );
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