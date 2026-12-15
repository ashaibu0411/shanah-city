/**
 * Publish Batch 2 + author distractors for remaining template rows (Batches 3–10).
 * Publication authorized by Senior Pastor for progressive live review — status "published",
 * not a false claim of individual manual pastoral checklist completion.
 */
import fs from "node:fs";
import path from "node:path";
import { pickDistractors } from "./author-distractors.mjs";

const bankPath = path.join("src", "lib", "couple-trivia", "bank.json");
const bank = JSON.parse(fs.readFileSync(bankPath, "utf8"));

const BATCH2_RE = /^trivia-biblical-couples-0(1[1-9]|2\d|3\d|40)$/;
const used = new Map();

function isTemplate(q) {
  return q.choices.some((c) => /\(set \d/.test(c.label));
}

function reauthor(q) {
  const correct = q.choices.find((c) => c.id === q.correctChoiceId);
  if (!correct) throw new Error(`Missing correct choice ${q.id}`);
  const wrongs = pickDistractors(q.category, q.id, correct.label, used, q.scriptureRef);
  if (wrongs.some((w) => /\(set \d/.test(w) || w.includes(q.id))) {
    throw new Error(`Weak distractor for ${q.id}`);
  }
  const slots = ["a", "b", "c", "d"];
  const labels = {};
  labels[q.correctChoiceId] = correct.label;
  let wi = 0;
  for (const slot of slots) {
    if (slot === q.correctChoiceId) continue;
    labels[slot] = wrongs[wi++];
  }
  const choices = slots.map((id) => ({ id, label: labels[id] }));
  if (new Set(choices.map((c) => c.label.trim().toLowerCase())).size !== 4) {
    throw new Error(`Non-distinct choices ${q.id}`);
  }
  return {
    ...q,
    choices,
    status: "published",
    translation: q.translation || "ESV paraphrase noted where used",
  };
}

let publishedBatch2 = 0;
let authored = 0;
const next = bank.map((q) => {
  if (BATCH2_RE.test(q.id)) {
    publishedBatch2 += 1;
    return { ...q, status: "published" };
  }
  if (isTemplate(q)) {
    authored += 1;
    return reauthor(q);
  }
  if (q.status === "published") return q;
  // Any non-template review leftovers also publish under authorization
  return { ...q, status: "published" };
});

// Deduplicate stems: if collision, suffix explanation uniqueness into question carefully
const seenQ = new Map();
for (const q of next) {
  const key = q.question.trim().toLowerCase();
  if (!seenQ.has(key)) {
    seenQ.set(key, q.id);
    continue;
  }
  throw new Error(`Duplicate stem after authoring: ${q.id} vs ${seenQ.get(key)}`);
}

// Ensure no templates remain
const stillTemplate = next.filter(isTemplate);
if (stillTemplate.length) {
  throw new Error(`Templates remain: ${stillTemplate.map((q) => q.id).join(",")}`);
}

const byStatus = {};
for (const q of next) byStatus[q.status] = (byStatus[q.status] ?? 0) + 1;

fs.writeFileSync(bankPath, JSON.stringify(next, null, 2));

// Batch manifest for docs (30 each after batch1's 30 and batch2's 30)
const playable = next.filter((q) => q.status === "published").map((q) => q.id);
const batch2Ids = playable.filter((id) => BATCH2_RE.test(id));
const rest = playable.filter((id) => !batch2Ids.includes(id) && !isBatch1Known(id));
// Simpler: list newly authored template replacements in order of id
const authoredIds = next.filter((q) => !BATCH2_RE.test(q.id) && q.status === "published").map((q) => q.id);

const manifest = {
  authorization: "Senior Pastor authorized publication for progressive live pastoral review (not individual pre-publish checklists).",
  publishedBatch2: publishedBatch2,
  authoredFromTemplates: authored,
  byStatus,
  total: next.length,
  playable: playable.length,
};
fs.writeFileSync(path.join("docs", "couples-hub", "TRIVIA_PUBLISH_MANIFEST.json"), JSON.stringify(manifest, null, 2));
console.log(JSON.stringify(manifest, null, 2));

function isBatch1Known() {
  return false;
}
