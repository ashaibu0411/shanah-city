import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SHIFT_YOUR_EVENING_ID, canonicalMeetings } from "../src/lib/meeting-catalog";
import { isPrayerReminderDue } from "../src/lib/prayer-schedule";
import { getZonedDateParts } from "../src/lib/denver-time";
import { getScheduledPushEligibility, fastingDeviceReceiptKey } from "../src/lib/push-delivery-utils";
import type { NotificationPrefs } from "../src/lib/auth-types";

const id = SHIFT_YOUR_EVENING_ID;
const rows = canonicalMeetings().filter(entry => entry.id === id);
assert.equal(rows.length, 1);
assert.ok(rows[0].published && rows[0].notifyEnabled);
const crons = JSON.parse(readFileSync("vercel.json", "utf8")).crons as { path: string; schedule: string }[];
const evening = crons.filter(row => row.path === "/api/cron/evening-prayer");
assert.deepEqual(evening.map(row => row.schedule), ["58,59 1,2 * * 3-5"]);
const pushes = new Set<string>();
// Walk the actual primary and retry ticks on both sides of each DST change.
for (const monday of ["2026-12-14", "2027-03-08", "2027-03-15", "2027-11-01", "2027-11-08"]) {
  const accepted: number[] = [];
  for (let day = 1; day <= 7; day++) {
    const utcMidnight = Date.parse(monday + "T00:00Z") + day * 86_400_000;
    for (const hour of [1, 2]) {
      for (const minute of [57, 58, 59, 60]) {
        const tick = new Date(utcMidnight + (hour * 60 + minute) * 60_000);
        const local = getZonedDateParts(tick);
        const due = isPrayerReminderDue(id, tick);
        assert.equal(due, [2, 3, 4].includes(local.weekday) && local.hour === 19 && local.minute >= 58);
        if (!due) continue;
        assert.ok([3, 4, 5].includes(tick.getUTCDay()));
        const key = fastingDeviceReceiptKey(id + ":" + local.dateKey, "simulated-device");
        if (pushes.has(key)) continue;
        pushes.add(key);
        assert.equal(local.minute, 58);
        accepted.push(local.weekday);
      }
    }
  }
  assert.deepEqual(accepted, [2, 3, 4]);
}
const prefs = { pushEnabled: true, devotions: false, worship: true, announcements: false } as NotificationPrefs;
assert.ok(getScheduledPushEligibility(prefs).prayer);
assert.ok(!getScheduledPushEligibility({ ...prefs, pushEnabled: false }).prayer);
assert.ok(!getScheduledPushEligibility({ ...prefs, worship: false }).prayer);
console.log("15 simulated on-time deliveries, 0 duplicates. MST, MDT and weekly rollover passed.");
