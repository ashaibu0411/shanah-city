import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apiBiblePassageTarget, bibleUsagePeriod, bibleUsageWarning, matchApiBibleEdition, readApiBibleKey, sanitizedProviderDetail, versesFromApiBibleHtml } from "../src/lib/bible/api-bible-passage";
import { translationAvailability } from "../src/lib/bible/bible-translations";

assert.deepEqual(apiBiblePassageTarget("John 3:16"), { passageId: "JHN.3.16", path: "verses" });
assert.deepEqual(apiBiblePassageTarget("John 3:16-18"), { passageId: "JHN.3.16-JHN.3.18", path: "passages" });
assert.deepEqual(apiBiblePassageTarget("Psalms 23"), { passageId: "PSA.23", path: "chapters" });
assert.equal(apiBiblePassageTarget("not a passage"), null);
assert.equal(matchApiBibleEdition("NKJV", [{ id: "63097d2a0a2f7db3-01", abbreviation: "engNKJV", abbreviationLocal: "NKJV" }]), "63097d2a0a2f7db3-01");
assert.equal(matchApiBibleEdition("AMP", [
  { id: "amp-classic", abbreviation: "AMPC", abbreviationLocal: "AMPC" },
  { id: "amp-current", abbreviation: "engAMP", abbreviationLocal: "AMP" },
]), "amp-current");
assert.equal(matchApiBibleEdition("NKJV", [
  { id: "one", abbreviationLocal: "NKJV" },
  { id: "two", abbreviation: "NKJV" },
]), null);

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
const beforeBillingDay = bibleUsagePeriod(new Date("2026-12-10T00:30:00.000Z"), 15);
assert.equal(beforeBillingDay.key, "2026-11-15");
assert.equal(beforeBillingDay.provisional, false);
assert.equal(beforeBillingDay.resetsAt, "2026-12-15T00:00:00.000Z");
const onBillingDay = bibleUsagePeriod(new Date("2026-12-15T00:00:00.000Z"), 15);
assert.equal(onBillingDay.key, "2026-12-15");
assert.equal(onBillingDay.resetsAt, "2027-01-15T00:00:00.000Z");
const provisional = bibleUsagePeriod(new Date("2026-12-10T06:30:00.000Z"), null);
assert.equal(provisional.provisional, true);
assert.equal(provisional.key, "utc-2026-12");
assert.equal(provisional.resetsAt, "2027-01-01T00:00:00.000Z");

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
assert.match(server, /matchApiBibleEdition/);
assert.match(server, /API\.Bible list failed/);
assert.match(server, /sanitizedProviderDetail/);
assert.doesNotMatch(server, /\$\{listed\.key\.key\}|\$\{shape\.key\}/);
const quoted = readApiBibleKey("  \"abc def\"  ");
assert.equal(quoted.key, "abcdef");
assert.equal(quoted.wrappedInQuotes, true);
assert.equal(quoted.hadOuterWhitespace, true);
assert.equal(quoted.hadInternalWhitespace, true);
assert.equal(quoted.charset, "token");
assert.equal(sanitizedProviderDetail({ statusCode: 403, error: "Forbidden", message: "The API key is not authorized to retrieve this information." }, "secret-value"), "statusCode=403 error=Forbidden message=The API key is not authorized to retrieve this information.");
assert.equal(sanitizedProviderDetail({ message: "token abcdefghijklmnopqrstuvwxyz123456" }), "message=redacted");
assert.match(reader, /Selected, waiting for license confirmation/);
assert.match(reader, /fumsV3\.min\.js/);
assert.doesNotMatch(readFileSync("src/app/api/bible/passage/route.ts", "utf8"), /process\.env\.API_BIBLE_KEY/);
for (const file of [
  "src/components/give/GiveOnlineSection.tsx",
  "src/app/covenant/page.tsx",
  "src/app/church-site/giving/page.tsx",
  "src/app/community/covenant/page.tsx",
]) {
  const source = readFileSync(file, "utf8");
  assert.doesNotMatch(source, /api-bible|API_BIBLE|fetchBiblePassage/);
}
assert.doesNotMatch(server, /openai|anthropic|generateText/);

console.log("api bible checks passed");
