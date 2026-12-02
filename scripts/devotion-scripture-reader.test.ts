import assert from "node:assert/strict";
import { resolveDevotionTranslation } from "../src/lib/bible/devotion-scripture";
import { detectTranslationFromText, findScriptureReferencesInText } from "../src/lib/bible/scripture-references";
import { getBibleTranslation } from "../src/lib/bible/bible-translations";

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
assert.equal(getBibleTranslation("NIV").inApp, false);

console.log("devotion scripture reader tests OK");