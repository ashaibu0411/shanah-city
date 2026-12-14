import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import {
  calendarDateKey,
  calendarPush,
  loveNotePush,
  LOVE_NOTE_PUSH_BODY,
  LOVE_NOTE_PUSH_TITLE,
} from "@/lib/couple-notify-payload";
import { devotionReadingPlainText, parseDevotionReading } from "@/lib/devotion-reading";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const SAMPLE = [
  "God's love holds this marriage.",
  "",
  "**Prayer Points**",
  "1. Thank God for the grace that keeps you together",
  "  when the day has been long.",
  "2. Ask for patience with one another.",
  "",
  "**Daily Declaration**",
  "We choose *kindness* and **honor** in this house.",
  "",
  "**Further Studies**",
  "- Ephesians 5:25",
  "- Colossians 3:14",
  "",
  "<script>alert(1)</script>",
].join("\n");

const blocks = parseDevotionReading(SAMPLE);
const headings = blocks.filter((block) => block.type === "heading");
const prayer = headings.find((block) => block.type === "heading" && block.section === "prayer");
const declaration = headings.find((block) => block.type === "heading" && block.section === "declaration");
const studies = headings.find((block) => block.type === "heading" && block.section === "studies");
const ordered = blocks.find((block) => block.type === "ordered");
const plain = devotionReadingPlainText(SAMPLE);

assert.equal(prayer && prayer.type === "heading" ? prayer.text : "", "Prayer Points");
assert.equal(declaration && declaration.type === "heading" ? declaration.text : "", "Daily Declaration");
assert.equal(studies && studies.type === "heading" ? studies.text : "", "Further Studies");
assert.equal(ordered?.type, "ordered");
if (ordered?.type === "ordered") {
  assert.equal(ordered.items.length, 2);
  assert.match(ordered.items[0].map((inline) => inline.text).join(""), /when the day has been long/);
  assert.doesNotMatch(ordered.items[0].map((inline) => inline.text).join(""), /Ask for patience/);
}
assert.match(plain, /God's love holds this marriage/);
assert.match(plain, /We choose kindness and honor in this house/);
assert.match(plain, /<script>alert\(1\)<\/script>/);
assert.doesNotMatch(plain, /\*\*/);

const italic = blocks.find(
  (block) =>
    block.type === "paragraph" &&
    block.inlines.some((inline) => inline.type === "italic" && inline.text === "kindness"),
);
const bold = blocks.find(
  (block) =>
    block.type === "paragraph" &&
    block.inlines.some((inline) => inline.type === "bold" && inline.text === "honor"),
);
assert.ok(italic, "italic wording stays in the paragraph");
assert.ok(bold, "bold wording stays in the paragraph");

const readingCss = readFileSync(join(root, "src/app/reading-layout.css"), "utf8");
assert.match(readingCss, /\.devotion-reading ol[\s\S]*list-style:\s*decimal/);
assert.match(readingCss, /\.devotion-reading ul[\s\S]*list-style:\s*disc/);

const reader = readFileSync(join(root, "src/components/devotions/DevotionReading.tsx"), "utf8");
assert.doesNotMatch(reader, /dangerouslySetInnerHTML/);
const couples = readFileSync(join(root, "src/components/couples/CouplesMarriageDevotionals.tsx"), "utf8");
assert.match(couples, /DevotionReading text=\{readingDevotional\.teaching\}/);
const church = readFileSync(join(root, "src/components/devotions/DevotionBody.tsx"), "utf8");
assert.match(church, /DevotionReading text=\{devotion\.content\}/);
assert.match(church, /DevotionReading text=\{devotion\.prayer\}/);

const privateLine = "Meet me by the oak tree at nine.";
const note = loveNotePush("note_123");
assert.equal(note.title, LOVE_NOTE_PUSH_TITLE);
assert.equal(note.title, "You have a new love note ❤️");
assert.equal(note.body, LOVE_NOTE_PUSH_BODY);
assert.equal(note.body, "Your partner has sent you something special. Tap to open.");
assert.equal(note.url, "/couples/marriage/love-notes?note=note_123");
assert.equal(note.dedupeKey, "couple-love-note:note_123");
assert.doesNotMatch(note.body, new RegExp(privateLine));
assert.throws(() => loveNotePush("note 1"));

const link = { userAId: "partner-a", userBId: "partner-b" };
assert.equal(partnerIdFromLink(link, "partner-a"), "partner-b");
assert.equal(partnerIdFromLink(link, "partner-b"), "partner-a");
assert.equal(partnerIdFromLink(link, "someone-else"), null);

const event = {
  id: "event-1",
  title: "Anniversary dinner",
  startAt: "2026-03-08T16:00:00.000Z",
  timezone: "America/Denver",
  notes: privateLine,
};
const created = calendarPush("created", event);
const updated = calendarPush("updated", event);
const cancelled = calendarPush("cancelled", event);
for (const payload of [created, updated, cancelled]) {
  assert.equal(payload.title, "Shared calendar");
  assert.doesNotMatch(payload.body, /Anniversary dinner/);
  assert.doesNotMatch(payload.body, new RegExp(privateLine));
  assert.equal(payload.url, "/couples/marriage/calendar?date=2026-03-08");
}
assert.notEqual(updated.dedupeKey, calendarPush("updated", { ...event, startAt: "2026-04-08T16:00:00.000Z" }).dedupeKey);
assert.equal(updated.dedupeKey, calendarPush("updated", event).dedupeKey);
assert.equal(calendarDateKey("2026-02-01T06:30:00.000Z", "America/Denver"), "2026-01-31");

const loveServer = readFileSync(join(root, "src/lib/couple-love-note-server.ts"), "utf8");
assert.match(loveServer, /loveNotePush\(record\.id\)/);
assert.match(loveServer, /notifyLinkedPartner/);
assert.doesNotMatch(loveServer, /Your spouse sent you a private note/);
assert.doesNotMatch(loveServer, /title:\s*"Love note"/);

const calendarServer = readFileSync(join(root, "src/lib/couple-calendar-server.ts"), "utf8");
assert.match(calendarServer, /notifyCalendarPartner\(link, user\.id, "created", record\)/);
assert.match(calendarServer, /notifyCalendarPartner\(link, user\.id, "updated", updated\)/);
assert.match(calendarServer, /notifyCalendarPartner\(link, user\.id, "cancelled", (event|master)\)/);

const serviceWorker = readFileSync(join(root, "public/sw.js"), "utf8");
assert.match(serviceWorker, /notificationclick/);
assert.match(serviceWorker, /notification\.data\?\.url/);

const loveNotesUi = readFileSync(join(root, "src/components/couples/CouplesLoveNotes.tsx"), "utf8");
assert.match(loveNotesUi, /URLSearchParams\(window\.location\.search\)\.get\("note"\)/);
assert.match(loveNotesUi, /notes\.find\(\(item\) => item\.id === noteId\)/);

console.log("couples hub phase 1 checks passed");
