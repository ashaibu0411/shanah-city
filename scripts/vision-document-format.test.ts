import assert from "node:assert/strict";
import { VISION_2027_DRAFTS } from "../src/lib/vision-2027-drafts";
import { isVisionHeading, visionListLine, visionReadingBlocks, VISION_MONTH_LABEL } from "../src/lib/vision-document-format";

const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
const flatten = (text: string) => visionReadingBlocks(text).flatMap(block => block.kind === "months" ? block.items : [block.text]).join(" ");
const couples = VISION_2027_DRAFTS.find(d => d.ministryKey === "power-couples")!;
const gatherings = couples.content.split("\n").find(line => line.startsWith("Organize three gatherings"))!;
const blocks = visionReadingBlocks(gatherings);
assert.equal(blocks[0].kind, "paragraph");
const months = blocks.find(block => block.kind === "months");
assert.ok(months && months.kind === "months");
assert.deepEqual(months.items.map(item => item.match(VISION_MONTH_LABEL)?.[1]), ["May", "August", "November"]);
assert.ok(blocks.length >= 3 && blocks.at(-1)?.kind === "paragraph", "separate dates and follow-up guidance");
assert.equal(normalize(flatten(gatherings)), normalize(gatherings));
assert.ok(isVisionHeading("04 · FEBRUARY COUPLES WEEKEND RETREAT — SIGNATURE EVENT"));
assert.equal(visionListLine("• Keep all content").text, "Keep all content");
assert.equal(visionReadingBlocks("May: Prayer and fellowship. Review dates.").some(b => b.kind === "months"), false, "explicit calendar entries retain their original suggestion target");
for (const draft of VISION_2027_DRAFTS) {
  for (const line of draft.content.split("\n").map(line => line.trim()).filter(Boolean)) {
    if (isVisionHeading(line)) continue;
    const body = visionListLine(line)?.text ?? line;
    assert.equal(normalize(flatten(body)), normalize(body), "lossless formatting: " + draft.ministryKey + ": " + body.slice(0, 70));
  }
}
console.log("Vision document formatting: all " + VISION_2027_DRAFTS.length + " drafts preserve words, order and punctuation; inline Couples months are separated.");
