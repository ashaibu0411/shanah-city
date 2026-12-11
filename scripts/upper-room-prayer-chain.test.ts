import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ORIGINAL_UPPER_ROOM_SESSIONS, originalPrayerPoints } from "../src/lib/upper-room/content";
import { fastingGuideSlotYieldsToUpperRoom } from "../src/lib/fasting-guide-2026";
import { recurringLiveSchedules } from "../src/lib/recurring-live-service-utils";
import {
  applyUpperRoomAction,
  denverClockLabel,
  denverDateTime,
  EMPTY_UPPER_ROOM_CONTROL,
  formatCountdown,
  resolveUpperRoom,
  upperRoomWindows,
} from "../src/lib/upper-room/schedule";

const points = originalPrayerPoints();
assert.equal(points.length, 57);
assert.equal(new Set(points).size, 57);
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS.length, 6);
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS.every((session) => session.original), true);
assert.equal(points[0], "Father, we have come to seek Your face. Let our hearts find satisfaction in Your presence.");
assert.equal(points[56], "Let our enlargement produce transformed lives and lasting kingdom impact.");
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS[0].title, "HOUR 1: LORD, VISIT US! – THE ALTAR OF WORSHIP AND HIS PRESENCE");
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS[2].focus, "Crying out for divine blessing, enlargement, increased influence, opportunities, resources, and kingdom impact.");
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS[4].focus.includes("divine favour"), true);
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS[4].points[2].includes("favour"), true);
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS[4].points[8].includes("centre"), true);
assert.equal(ORIGINAL_UPPER_ROOM_SESSIONS[5].points[5].includes("fulfil"), true);
assert.deepEqual(ORIGINAL_UPPER_ROOM_SESSIONS.map((session) => session.points.length), [7, 8, 11, 10, 12, 9]);
assert.deepEqual(ORIGINAL_UPPER_ROOM_SESSIONS[0].scriptures, ["Exodus 33:12–18", "Habakkuk 3:1–2", "Acts 4:24–31", "Psalm 27:4", "Psalm 63:1–8", "John 4:23–24"]);

const before = resolveUpperRoom(denverDateTime(2026, 12, 11, 17, 30));
assert.equal(before.phase, "before");
assert.equal(before.live, null);
assert.equal(formatCountdown(before.start, denverDateTime(2026, 12, 11, 17, 30)), "30m 00s");
assert.equal(denverClockLabel(before.windows[0].prayerStart), "6:00 PM");
assert.equal(denverClockLabel(before.windows[0].worshipStart), "6:40 PM");
assert.equal(denverClockLabel(before.windows[5].end), "12:00 AM");
assert.equal(denverClockLabel(before.windows[6].worshipStart), "12:40 AM");
assert.equal(denverClockLabel(before.windows[6].end), "1:00 AM");
assert.equal(before.windows[5].end, before.windows[6].prayerStart);

const prayer = resolveUpperRoom(denverDateTime(2026, 12, 11, 18, 10));
assert.equal(prayer.phase, "live");
assert.equal(prayer.live?.hour, 1);
assert.equal(prayer.live?.segment, "prayer");
assert.equal(prayer.live?.theme, "THE ALTAR OF WORSHIP AND HIS PRESENCE");

const worship = resolveUpperRoom(denverDateTime(2026, 12, 11, 18, 40));
assert.equal(worship.live?.segment, "worship");
assert.equal(worship.live?.hour, 1);

const midnight = resolveUpperRoom(denverDateTime(2026, 12, 11, 23, 50));
assert.equal(midnight.live?.hour, 6);
assert.equal(midnight.live?.segment, "worship");

const afterMidnight = resolveUpperRoom(denverDateTime(2026, 12, 12, 0, 10));
assert.equal(afterMidnight.live?.hour, 7);
assert.equal(afterMidnight.live?.segment, "prayer");
assert.equal(afterMidnight.sessions[6].original, false);
assert.equal(afterMidnight.sessions[6].title.includes("CORPORATE THANKSGIVING"), true);

const sealed = resolveUpperRoom(denverDateTime(2026, 12, 12, 1, 0));
assert.equal(sealed.phase, "archived");
assert.equal(sealed.live, null);

const extended = applyUpperRoomAction(denverDateTime(2026, 12, 12, 0, 50), EMPTY_UPPER_ROOM_CONTROL, { type: "end", at: denverDateTime(2026, 12, 12, 1, 30).toISOString() });
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 12, 1, 10), extended).phase, "live");
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 12, 1, 30), extended).phase, "archived");

const manual = applyUpperRoomAction(denverDateTime(2026, 12, 11, 20, 0), EMPTY_UPPER_ROOM_CONTROL, { type: "archive" });
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 11, 20, 5), manual).phase, "archived");
const resumed = applyUpperRoomAction(denverDateTime(2026, 12, 11, 20, 6), manual, { type: "resume" });
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 11, 20, 6), resumed).phase, "live");

const advanced = applyUpperRoomAction(denverDateTime(2026, 12, 11, 18, 10), EMPTY_UPPER_ROOM_CONTROL, { type: "advance" });
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 11, 18, 12), advanced).live?.segment, "worship");

const shifted = applyUpperRoomAction(denverDateTime(2026, 12, 11, 12, 0), EMPTY_UPPER_ROOM_CONTROL, { type: "shift", minutes: 10 });
assert.equal(denverClockLabel(resolveUpperRoom(denverDateTime(2026, 12, 11, 12, 0), shifted).windows[0].prayerStart), "6:10 PM");

const edited = applyUpperRoomAction(denverDateTime(2026, 12, 11, 12, 0), EMPTY_UPPER_ROOM_CONTROL, {
  type: "closing",
  title: "HOUR 7: A PASTOR EDIT",
  focus: "A closing focus.",
  scriptures: ["Psalm 100:4"],
  points: ["We thank You."],
});
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 11, 12, 0), edited).sessions[6].title, "HOUR 7: A PASTOR EDIT");
assert.equal(resolveUpperRoom(denverDateTime(2026, 12, 11, 12, 0), edited).sessions[0].points[0], points[0]);
assert.equal(upperRoomWindows().length, 7);

assert.equal(fastingGuideSlotYieldsToUpperRoom({ day: 12, kind: "prayer_6pm" }), true);
assert.equal(fastingGuideSlotYieldsToUpperRoom({ day: 12, kind: "prayer_8pm" }), true);
assert.equal(fastingGuideSlotYieldsToUpperRoom({ day: 12, kind: "prayer_midnight" }), true);
assert.equal(fastingGuideSlotYieldsToUpperRoom({ day: 12, kind: "morning_guide" }), false);
assert.equal(fastingGuideSlotYieldsToUpperRoom({ day: 11, kind: "prayer_6pm" }), false);

const friday = recurringLiveSchedules(denverDateTime(2026, 12, 11, 16, 0));
assert.equal(friday.some((event) => event.title === "Glory Encounter Service" && event.startsAt.startsWith("2026-12-12T02")), false);
assert.equal(friday.some((event) => event.title === "Sunday Celebration Service"), true);

const dayPage = readFileSync(new URL("../src/app/fasting-prayer-2027/day/[day]/page.tsx", import.meta.url), "utf8");
assert.match(dayPage, /FASTING_PRAYER_CONTENT/);
assert.match(dayPage, /Open prayer guide/);
assert.match(dayPage, /day === 12/);

console.log("upper room prayer chain checks passed");
