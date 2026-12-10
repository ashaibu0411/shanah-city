import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apiBiblePassageTarget, bibleUsageMonthKey, bibleUsageWarning, versesFromApiBibleHtml } from "../src/lib/bible/api-bible-passage";
import { translationAvailability } from "../src/lib/bible/bible-translations";

assert.deepEqual(apiBiblePassageTarget("John 3:16"), { passageId: "JHN.3.16", path: "verses" });
assert.deepEqual(apiBiblePassageTarget("John 3:16-18"), { passageId: "JHN.3.16-JHN.3.18", path: "passages" });
assert.deepEqual(apiBiblePassageTarget("Psalms 23"), { passageId: "PSA.23", path: "chapters" });
assert.equal(apiBiblePassageTarget("not a passage"), null);

const html = `<p><span data-number="16" class="v">16</span>Sample wording for verse sixteen.</p><p><span data-number="17" class="v">17</span>Sample wording for verse seventeen. <span class="note">A note that must not appear.</span></p>`;
const verses = versesFromApiBibleHtml(html);
assert.equal(verses.length, 2);
assert.equal(verses[0]?.verse, 16);
assert.equal(verses[0]?.text, "Sample wording for verse sixteen.");
assert.equal(verses[1]?.text.includes("note"), false);
assert.equal(verses[1]?.text.includes("seventeen"), true);

assert.equal(bibleUsageWarning(0), "none");
assert.equal(bibleUsageWarning(3749), "none");
assert.equal(bibleUsageWarning(3750), "75");
assert.equal(bibleUsageWarning(4499), "75");
assert.equal(bibleUsageWarning(4500), "90");
assert.equal(bibleUsageWarning(5000), "exhausted");
assert.equal(bibleUsageMonthKey(new Date("2026-12-10T06:30:00.000Z")), "2026-12");

assert.equal(translationAvailability("KJV", false), "inApp");
assert.equal(translationAvailability("NKJV", false), "waiting");
assert.equal(translationAvailability("NLT", false), "waiting");
assert.equal(translationAvailability("AMP", false), "waiting");
assert.equal(translationAvailability("NKJV", true), "inApp");
assert.equal(translationAvailability("NIV", true), "external");

const server = readFileSync("src/lib/bible/api-bible-server.ts", "utf8");
const reader = readFileSync("src/components/devotions/DevotionScriptureReader.tsx", "utf8");
assert.match(server, /API_BIBLE_KEY/);
assert.doesNotMatch(reader, /API_BIBLE_KEY/);
assert.match(server, /data\.bibleId !== edition\.bibleId/);
assert.match(reader, /Selected, waiting for license confirmation/);
assert.match(reader, /fumsV3\.min\.js/);
assert.doesNotMatch(readFileSync("src/app/api/bible/passage/route.ts", "utf8"), /process\.env\.API_BIBLE_KEY/);

console.log("api bible checks passed");
