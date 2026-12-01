import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fastingGuideDay,
  fastingGuideNotifySlotDue,
  FASTING_GUIDE_END,
  FASTING_GUIDE_START,
} from "../src/lib/fasting-guide-2026";
import { fastingGuidePushPayload } from "../src/lib/fasting-guide-notify-payload";

test("fasting window is Nov 30 through Dec 13 Denver", () => {
  assert.equal(fastingGuideDay(new Date("2026-11-29T15:00:00Z")), null);
  assert.equal(fastingGuideDay(new Date("2026-11-30T15:00:00Z")), 1);
  assert.equal(fastingGuideDay(new Date(`${FASTING_GUIDE_END}T15:00:00Z`)), 14);
  assert.equal(fastingGuideDay(new Date("2026-12-14T15:00:00Z")), null);
});

test("notify slots use Denver 7am, 5:55pm, 7:55pm, and 11:55pm", () => {
  const morning = new Date("2026-12-01T14:05:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(morning), { day: 2, kind: "morning_guide" });
  const six = new Date("2026-12-01T00:58:00Z");
  assert.deepEqual(fastingGuideNotifySlotDue(six), { day: 1, kind: "prayer_6pm" });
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

test("push payloads deep-link guide or prayer anchor", () => {
  assert.match(fastingGuidePushPayload(3, "morning_guide").url, /\/fasting-prayer-2027\/day\/3$/);
  assert.match(fastingGuidePushPayload(3, "prayer_6pm").url, /#prayer-times$/);
  assert.match(fastingGuidePushPayload(3, "prayer_midnight").url, /\/fasting-prayer-2027\/day\/3$/);
});