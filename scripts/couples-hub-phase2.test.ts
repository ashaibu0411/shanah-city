import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  occurrenceDateKeysInWindow,
  occurrenceInstant,
  parseReminderMinutes,
  recurrenceRuleFromKind,
  reminderDedupeKey,
  reminderIsDue,
  shiftDateKey,
} from "@/lib/couple-calendar-recurrence";
import {
  calendarReminderPush,
  LOVE_NOTE_PUSH_BODY,
  LOVE_NOTE_PUSH_TITLE,
  loveNotePush,
} from "@/lib/couple-notify-payload";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const monthly = recurrenceRuleFromKind("monthly");
assert.deepEqual(
  ["2026-01-31", "2026-02-28", "2026-03-31"],
  [0, 1, 2].map((step) => shiftDateKey("2026-01-31", "month", step, 31)),
);

const yearly = recurrenceRuleFromKind("yearly");
assert.equal(shiftDateKey("2024-02-29", "year", 1, 29), "2025-02-28");
assert.equal(shiftDateKey("2024-02-29", "year", 4, 29), "2028-02-29");

const biweekly = recurrenceRuleFromKind("biweekly");
assert.deepEqual(
  occurrenceDateKeysInWindow({
    startDateKey: "2026-01-01",
    rule: biweekly,
    fromDateKey: "2026-01-01",
    untilDateKey: "2026-02-01",
  }),
  ["2026-01-01", "2026-01-15", "2026-01-29"],
);

const dailyWindow = occurrenceDateKeysInWindow({
  startDateKey: "2020-01-01",
  rule: recurrenceRuleFromKind("daily"),
  fromDateKey: "2026-03-01",
  untilDateKey: "2026-03-03",
});
assert.deepEqual(dailyWindow, ["2026-03-01", "2026-03-02", "2026-03-03"]);

const beforeSpring = occurrenceInstant("2026-03-07", new Date("2026-03-07T14:00:00.000Z"), "America/Denver", false);
const afterSpring = occurrenceInstant("2026-03-09", new Date("2026-03-07T14:00:00.000Z"), "America/Denver", false);
assert.equal(beforeSpring?.toISOString(), "2026-03-07T14:00:00.000Z");
assert.equal(afterSpring?.toISOString(), "2026-03-09T13:00:00.000Z");
assert.equal(occurrenceInstant("2026-03-08", new Date("2026-03-07T09:30:00.000Z"), "America/Denver", false), null);

assert.deepEqual(parseReminderMinutes(["1440", 15, 15, -1, 99999], null), [15, 1440]);
const start = new Date("2026-06-01T18:00:00.000Z");
const due = new Date(start.getTime() - 60 * 60_000 + 2 * 60_000);
assert.equal(reminderIsDue(start, 60, due), true);
assert.equal(reminderIsDue(start, 60, new Date(due.getTime() + 20 * 60_000)), false);
const firstKey = reminderDedupeKey("evt", start.toISOString(), 60);
const moved = reminderDedupeKey("evt", new Date(start.getTime() + 60_000).toISOString(), 60);
assert.notEqual(firstKey, moved);

const note = loveNotePush("note-1");
assert.equal(note.title, LOVE_NOTE_PUSH_TITLE);
assert.equal(note.body, LOVE_NOTE_PUSH_BODY);
assert.equal(note.url, "/couples/marriage/love-notes?note=note-1");
assert.equal(note.dedupeKey, "couple-love-note:note-1");

const reminder = calendarReminderPush("evt", start.toISOString(), "America/Denver", 60);
assert.equal(reminder.body.includes("title"), false);
assert.match(reminder.url, /^\/couples\/marriage\/calendar\?date=\d{4}-\d{2}-\d{2}$/);

const notifySource = readFileSync(join(root, "src/lib/couple-partner-notify.ts"), "utf8");
assert.equal(/console\.(info|error)\([\s\S]{0,240}payload\.(title|body)/.test(notifySource), false);
assert.match(notifySource, /providerStatus: "duplicate"/);
assert.match(notifySource, /"accepted"/);
const diagnosticsRoute = readFileSync(join(root, "src/app/api/couples/notify-diagnostics/route.ts"), "utf8");
assert.match(diagnosticsRoute, /does not confirm the phone displayed it/);

const cron = readFileSync(join(root, "vercel.json"), "utf8");
assert.match(cron, /\/api\/cron\/couples-reminders/);
const schedule = cron.match(/couples-reminders", "schedule": "([^"]+)"/);
assert.ok(schedule);
assert.equal(schedule[1].trim().split(/\s+/).length, 5);

assert.equal(monthly.unit, "month");
assert.equal(yearly.unit, "year");

console.log("couples-hub-phase2.test.ts passed");
