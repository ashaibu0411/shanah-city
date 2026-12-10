import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogDevotionScriptureReferences, resolveDevotionTranslation } from "../src/lib/bible/devotion-scripture";
import { CANONICAL_BIBLE_BOOKS, detectTranslationFromText, findScriptureReferencesInText, splitScriptureReferences } from "../src/lib/bible/scripture-references";
import { bibleGatewayPassageUrl, getBibleTranslation, passageMatchesRequestedTranslation } from "../src/lib/bible/bible-translations";

assert.equal(findScriptureReferencesInText("Read John 3:16 and Romans 8:28 today.").length, 2);
assert.equal(findScriptureReferencesInText("Further: 1 Cor 13:4-7; Psalms 23:1").length, 2);
assert.equal(findScriptureReferencesInText("See https://example.com/x John 3:16").length, 1);

const semicolonRefs = findScriptureReferencesInText("John 3:16; Romans 8:28");
assert.equal(semicolonRefs.length, 2);

assert.equal(detectTranslationFromText("Main text (NIV)"), "NIV");
assert.equal(detectTranslationFromText("King James Version"), "KJV");

const defaultTranslation = resolveDevotionTranslation({
  scriptureTranslation: undefined,
  reference: "",
  verse: "",
  content: "**Main Scripture**\nJohn 3:16",
  prayer: "",
});
assert.equal(defaultTranslation, "KJV");

const explicit = resolveDevotionTranslation({
  scriptureTranslation: "ESV",
  reference: "John 3:16 (NIV)",
  verse: "",
  content: "",
  prayer: "",
});
assert.equal(explicit, "ESV");

assert.equal(getBibleTranslation("KJV").inApp, true);
assert.equal(getBibleTranslation("WEB").inApp, true);
assert.equal(getBibleTranslation("ASV").inApp, true);
assert.equal(getBibleTranslation("NIV").inApp, false);
assert.equal(getBibleTranslation("NKJV").inApp, false);
assert.equal(getBibleTranslation("NASB").inApp, false);
assert.equal(getBibleTranslation("ESV").inApp, false);
assert.equal(getBibleTranslation("NLT").inApp, false);
assert.equal(getBibleTranslation("AMP").inApp, false);
assert.equal(passageMatchesRequestedTranslation("kjv", "kjv"), true);
assert.equal(passageMatchesRequestedTranslation("niv", "kjv"), false);
assert.equal(passageMatchesRequestedTranslation("kjv", ""), false);

const DECEMBER_1_FURTHER_STUDIES = "Luke 1:34–38; Numbers 23:19; Romans 4:20–21.";
const decemberRefs = findScriptureReferencesInText(DECEMBER_1_FURTHER_STUDIES);
assert.deepEqual(
  decemberRefs.map((ref) => ref.passageQuery),
  ["Luke 1:34-38", "Numbers 23:19", "Romans 4:20-21"],
);
const decemberParts = splitScriptureReferences(DECEMBER_1_FURTHER_STUDIES);
assert.deepEqual(
  decemberParts.filter((part) => part.type === "ref").map((part) => part.value),
  ["Luke 1:34–38", "Numbers 23:19", "Romans 4:20–21"],
);
assert.equal(decemberParts.map((part) => part.value).join(""), DECEMBER_1_FURTHER_STUDIES);
assert.equal(decemberParts.at(-1)?.type, "text");
assert.equal(decemberParts.at(-1)?.value, ".");

for (const sample of [
  "Romans 4:20-21.",
  "Romans 4:20–21.",
  "Romans 4:20—21.",
]) {
  assert.equal(findScriptureReferencesInText(sample)[0]?.passageQuery, "Romans 4:20-21");
}

assert.deepEqual(
  findScriptureReferencesInText("Luke 1:34-38, Numbers 23:19, Romans 4:20-21.").map((ref) => ref.passageQuery),
  ["Luke 1:34-38", "Numbers 23:19", "Romans 4:20-21"],
);
assert.deepEqual(
  findScriptureReferencesInText("Luke 1:34-38\nNumbers 23:19\nRomans 4:20-21.").map((ref) => ref.passageQuery),
  ["Luke 1:34-38", "Numbers 23:19", "Romans 4:20-21"],
);
assert.equal(findScriptureReferencesInText("See Romans 4:20-21.pdf").length, 0);
assert.equal(findScriptureReferencesInText("Psalm 23 and John 3.").map((ref) => ref.passageQuery).join("|"), "Psalms 23|John 3");
assert.equal(findScriptureReferencesInText("Read 1 John 1:9 and 2 Cor. 5:17 today.")[0]?.passageQuery, "1 John 1:9");
assert.equal(findScriptureReferencesInText("Read 1 John 1:9 and 2 Cor. 5:17 today.")[1]?.passageQuery, "2 Corinthians 5:17");

assert.equal(CANONICAL_BIBLE_BOOKS.length, 66);
assert.equal(new Set(CANONICAL_BIBLE_BOOKS).size, 66);
for (const book of CANONICAL_BIBLE_BOOKS) {
  const found = findScriptureReferencesInText(`Read ${book} 1:1.`);
  assert.equal(found.length, 1, book);
  assert.equal(found[0]?.book, book, book);
  assert.equal(found[0]?.passageQuery, `${book} 1:1`, book);
}

const abbreviations = [
  ["Gen 1:1", "Genesis 1:1"],
  ["Ex 20:2", "Exodus 20:2"],
  ["Lev. 19:2", "Leviticus 19:2"],
  ["Num 23:19", "Numbers 23:19"],
  ["Deut 6:4", "Deuteronomy 6:4"],
  ["Josh 1:8", "Joshua 1:8"],
  ["Ps 23:1", "Psalms 23:1"],
  ["Rom. 8:28", "Romans 8:28"],
  ["Mk 10:27", "Mark 10:27"],
  ["Lk 1:45", "Luke 1:45"],
  ["Jn 3:16", "John 3:16"],
  ["1 Sam 3:10", "1 Samuel 3:10"],
  ["1 Cor 13:4", "1 Corinthians 13:4"],
  ["1 Thess 5:16", "1 Thessalonians 5:16"],
  ["Philem 1:4", "Philemon 1:4"],
] as const;
for (const [input, query] of abbreviations) {
  assert.equal(findScriptureReferencesInText(input)[0]?.passageQuery, query, input);
}

const decemberDevotion = catalogDevotionScriptureReferences({
  reference: "",
  verse: "",
  content: "**Luke 1:45 (KJV)**\nFurther Studies: Luke 1:34–38; Numbers 23:19; Romans 4:20–21.",
  prayer: "Pray from Romans 4:20-21.",
});
assert.deepEqual(
  decemberDevotion.map((ref) => ref.passageQuery),
  ["Luke 1:45", "Luke 1:34-38", "Numbers 23:19", "Romans 4:20-21"],
);
assert.equal(
  bibleGatewayPassageUrl("Romans 4:20-21", "NIV"),
  "https://www.biblegateway.com/passage/?search=Romans+4%3A20-21&version=NIV",
);
const reader = readFileSync("src/components/devotions/DevotionScriptureReader.tsx", "utf8");
assert.doesNotMatch(reader, /opens in Bible Gateway/);
assert.match(reader, /writePreferredBibleTranslation/);
assert.match(reader, /Open \{meta\.label\} on Bible Gateway/);
assert.doesNotMatch(readFileSync("src/components/about/AboutScriptureCite.tsx", "utf8"), /biblegateway\.com/);

console.log("devotion scripture reader tests OK");