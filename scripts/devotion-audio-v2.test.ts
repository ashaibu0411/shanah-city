import assert from "node:assert/strict";
import { test } from "node:test";
import { devotionNarrationSections, devotionSsml, spokenScripture } from "../src/lib/devotion-narration";
import { devotionBlobHttpOk, isDevotionAssetKey, recognizeDevotionAudio } from "../src/lib/devotion-recording-assets";

test("narration preserves authored sections and pauses between prayer points", () => {
  const sections = devotionNarrationSections({
    title: "Be still", date: "November 30, 2026", reference: "2 Corinthians 3:18",
    verse: "We are being transformed.", prayer: "",
    content: "**Devotional Message**\nRemember God’s goodness.\n\n**Prayer Points**\n1. Lead us.\n2. Comfort us.\n3. Restore us.\n4. Strengthen us.\n5. Remain with us.\n**Declaration**\nI will trust in God.\n**Further Studies**\nPsalm 23:1–4\nJohn 1:1\nRomans 8:28",
  });
  assert.deepEqual(sections.map(({ label }) => label), ["Introduction", "Main Scripture", "Devotional Message", "Prayer Points", "Declaration", "Further Studies", "Closing"]);
  assert.match(sections[1].text, /Second Corinthians, chapter 3, verse 18/);
  assert.equal(sections[4].text, "I will trust in God.");
  assert.equal(sections[5].text.split("\n").length, 3);
  assert.match(sections[5].text, /Psalm, chapter 23, verses 1 through 4/);
  const ssml = devotionSsml(sections);
  assert.equal((ssml.match(/1000ms/g) ?? []).length, 4);
  assert.equal((ssml.match(/<mark name=/g) ?? []).length, 7);
  assert.equal(spokenScripture("Meet at 5:30."), "Meet at 5:30.");
});

test("legacy devotion prayers keep their original words", () => {
  const sections = devotionNarrationSections({ title: "Peace", date: "November 30", verse: "", reference: "", content: "Choose peace.", prayer: "Grant us peace. Amen." });
  assert.equal(sections.find((section) => section.label === "Prayer")?.text, "Grant us peace. Amen.");
});

test("blob range responses accept 200 or 206", () => {
  assert.ok(devotionBlobHttpOk(200));
  assert.ok(devotionBlobHttpOk(206));
  assert.ok(!devotionBlobHttpOk(404));
  assert.ok(!devotionBlobHttpOk(undefined));
});

test("audio draft handling rejects mislabeled content and unsafe paths", () => {
  assert.equal(recognizeDevotionAudio(Buffer.from("RIFF0000WAVE"), "audio/wav"), "audio/wav");
  assert.equal(recognizeDevotionAudio(Buffer.from("<html>spoof</html>"), "audio/mpeg"), null);
  assert.ok(isDevotionAssetKey(`devotions/private/generated/${"a".repeat(64)}`));
  assert.ok(!isDevotionAssetKey("devotions/private/../../secret"));
});
