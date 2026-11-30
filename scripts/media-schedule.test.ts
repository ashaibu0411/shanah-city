import assert from "node:assert/strict";
import { recurringLiveSchedules } from "../src/lib/recurring-live-service-utils";
import { formatLiveStreamStartLabel, getLiveStreamCountdown } from "../src/lib/live-schedule-utils";
import { formatSermonTitle } from "../src/lib/youtube-sermons-shared";

const winter = recurringLiveSchedules(new Date("2026-11-30T00:00:00Z"));
const summer = recurringLiveSchedules(new Date("2026-07-06T00:00:00Z"));
assert(winter.some((event) => event.startsAt === "2026-12-05T02:00:00.000Z" && event.title === "Glory Encounter Service"));
assert(winter.some((event) => event.startsAt === "2026-12-06T17:00:00.000Z" && event.title === "Sunday Celebration Service"));
assert(summer.some((event) => event.startsAt === "2026-07-11T01:00:00.000Z" && event.title === "Glory Encounter Service"));
assert(summer.some((event) => event.startsAt === "2026-07-12T16:00:00.000Z" && event.title === "Sunday Celebration Service"));
assert.match(formatLiveStreamStartLabel("2026-12-05T02:00:00Z", "America/Denver") ?? "", /Fri.*7:00.*MST/i);
assert.match(formatLiveStreamStartLabel("2026-07-12T16:00:00Z", "America/Denver") ?? "", /Sun.*10:00.*MDT/i);
assert.equal(getLiveStreamCountdown("2026-12-05T02:00:00Z", Date.parse("2026-12-05T01:59:30Z")).seconds, 30);
assert.equal(formatSermonTitle("🔴 Shanah Sunday Service"), "Shanah Sunday Service");
assert.equal(formatSermonTitle("LIVE Worship"), "LIVE Worship");
console.log("Media schedule, timezone, countdown, and sermon title checks passed.");
