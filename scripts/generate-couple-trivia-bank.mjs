/**
 * Builds the Marriage Bible Trivia seed bank (300 distinct authored items).
 * Each question carries its own four choices — never a shared distractor pool at play time.
 */
import fs from "node:fs";
import path from "node:path";
import { q } from "./trivia-bank/_util.mjs";
import { buildDistractorPool, distractorTaker } from "./trivia-bank/make-distractors.mjs";
import { BIBLICAL_FACTS } from "./trivia-bank/facts-biblical.mjs";
import { COVENANT_FACTS, LOVE_FACTS, COMMUNICATION_FACTS } from "./trivia-bank/facts-rest.mjs";
import { FORGIVENESS_FACTS, FAITH_PRAYER_FACTS } from "./trivia-bank/facts-rest2.mjs";
import { FAMILY_FACTS, WISDOM_FACTS, FAITHFULNESS_FACTS, UNITY_FACTS } from "./trivia-bank/facts-rest3.mjs";
import { BATCH1_PUBLISHED } from "./trivia-bank/batch1-published.mjs";
import { BATCH2_REVIEW } from "./trivia-bank/batch2-review.mjs";

const publishedFixes = [
  q({
    id: "trivia-love-001",
    category: "love",
    difficulty: "beginner",
    question: "According to Ephesians 5:25, whose example should husbands follow in loving their wives?",
    a: "Christ’s sacrificial love for the church",
    b: "Solomon’s royal household arrangements",
    c: "Jacob’s hard work for Rachel alone",
    d: "David’s political marriages for alliances",
    correct: "a",
    scriptureRef: "Ephesians 5:25",
    explanation: "Paul tells husbands to love their wives as Christ loved the church and gave himself up for her.",
    takeaway: "Marriage love is measured by costly care, not by control or convenience.",
    status: "published",
  }),
  q({
    id: "trivia-covenant-001",
    category: "covenant",
    difficulty: "beginner",
    question: "According to Hebrews 13:4, how should marriage be treated?",
    a: "Held in honor by all",
    b: "Kept private so no one asks hard questions",
    c: "Delayed until finances feel perfect",
    d: "Measured mainly by social status",
    correct: "a",
    scriptureRef: "Hebrews 13:4",
    explanation: "The writer says marriage should be held in honor by everyone, with faithfulness protected.",
    takeaway: "Honor marriage in speech, boundaries, and daily faithfulness.",
    status: "published",
  }),
  q({
    id: "trivia-covenant-002",
    category: "covenant",
    difficulty: "intermediate",
    question: "In Malachi 2:14–15, what does the Lord call the marriage relationship?",
    a: "A covenant",
    b: "A temporary contract",
    c: "A private preference",
    d: "A family business arrangement",
    correct: "a",
    scriptureRef: "Malachi 2:14–15",
    explanation: "God rebukes faithlessness and names the wife as a covenant partner, seeking godly offspring.",
    takeaway: "Treat promises to your spouse as sacred, not optional.",
    status: "published",
  }),
  q({
    id: "trivia-love-002",
    category: "love",
    difficulty: "beginner",
    question: "In 1 Corinthians 13:4–5, which description fits love?",
    a: "Patient and kind, not envious or boastful",
    b: "Quick to win every argument",
    c: "Silent so conflict never surfaces",
    d: "Generous only when feelings are strong",
    correct: "a",
    scriptureRef: "1 Corinthians 13:4–5",
    explanation: "Paul lists what love is and is not: patient, kind, and free of envy, boasting, rudeness, and scorekeeping.",
    takeaway: "Practice patience and kindness in ordinary moments, not only on date nights.",
    status: "published",
  }),
  q({
    id: "trivia-love-003",
    category: "love",
    difficulty: "beginner",
    question: "What does Romans 12:10 urge believers to do in showing honor?",
    a: "Outdo one another in showing honor",
    b: "Wait until the other person honors first",
    c: "Honor only public achievements",
    d: "Keep praise private so pride does not grow",
    correct: "a",
    scriptureRef: "Romans 12:10",
    explanation: "Paul calls for brotherly love that eagerly honors others.",
    takeaway: "Look for ways to honor your spouse before asking to be honored.",
    status: "published",
  }),
  q({
    id: "trivia-forgiveness-001",
    category: "forgiveness",
    difficulty: "beginner",
    question: "According to 1 Peter 4:8, what does love do?",
    a: "Covers a multitude of sins",
    b: "Ignores every boundary for peace",
    c: "Requires a public apology every time",
    d: "Keeps a written list of offenses",
    correct: "a",
    scriptureRef: "1 Peter 4:8",
    explanation: "Peter says above all keep loving one another earnestly, because love covers a multitude of sins.",
    takeaway: "Choose covering grace without pretending harm never happened.",
    status: "published",
  }),
  q({
    id: "trivia-biblical-couples-001",
    category: "biblical-couples",
    difficulty: "beginner",
    question: "What does Proverbs 31:10–11 celebrate about a wife of noble character?",
    a: "Her worth is far above jewels; her husband trusts her",
    b: "She never needs rest or help",
    c: "She manages the home without shared prayer",
    d: "She wins respect only through wealth",
    correct: "a",
    scriptureRef: "Proverbs 31:10–11",
    explanation: "The poem praises her character and the confidence her husband places in her.",
    takeaway: "Build trust through integrity, not performance alone.",
    status: "published",
  }),
  q({
    id: "trivia-forgiveness-002",
    category: "forgiveness",
    difficulty: "beginner",
    question: "What counsel does Colossians 3:13 give about forgiveness?",
    a: "Bear with one another and forgive as the Lord forgave you",
    b: "Forgive only after the other person changes first",
    c: "Keep silent and never name the wound",
    d: "Forgive publicly but remain bitter privately",
    correct: "a",
    scriptureRef: "Colossians 3:13",
    explanation: "Paul ties forgiveness to the Lord’s forgiveness of us.",
    takeaway: "Let God’s forgiveness set the pace for how you release your spouse.",
    status: "published",
  }),
];

const take3 = distractorTaker(buildDistractorPool());

function expand(category, facts, { startAt = 1, skip = new Set() } = {}) {
  const out = [];
  let n = startAt;
  for (const row of facts) {
    while (skip.has(`trivia-${category}-${String(n).padStart(3, "0")}`)) n += 1;
    const id = `trivia-${category}-${String(n).padStart(3, "0")}`;
    n += 1;
    const [difficulty, question, correctLabel, scriptureRef, explanation, takeaway] = row;
    const wrong = take3();
    const slots = ["a", "b", "c", "d"];
    const correct = slots[(n + category.length) % 4];
    const labels = { a: "", b: "", c: "", d: "" };
    labels[correct] = correctLabel;
    let wi = 0;
    for (const slot of slots) {
      if (slot === correct) continue;
      labels[slot] = wrong[wi++];
    }
    out.push(
      q({
        id,
        category,
        difficulty,
        question,
        a: labels.a,
        b: labels.b,
        c: labels.c,
        d: labels.d,
        correct,
        scriptureRef,
        explanation,
        takeaway,
        status: "review",
      }),
    );
  }
  return out;
}

const skipBiblical = new Set(["trivia-biblical-couples-001"]);
const skipCovenant = new Set(["trivia-covenant-001", "trivia-covenant-002"]);
const skipLove = new Set(["trivia-love-001", "trivia-love-002", "trivia-love-003"]);
const skipForgiveness = new Set(["trivia-forgiveness-001", "trivia-forgiveness-002"]);

const draftBank = [
  ...publishedFixes,
  ...expand("biblical-couples", BIBLICAL_FACTS, { startAt: 1, skip: skipBiblical }),
  ...expand("covenant", COVENANT_FACTS, { startAt: 1, skip: skipCovenant }),
  ...expand("love", LOVE_FACTS, { startAt: 1, skip: skipLove }),
  ...expand("communication", COMMUNICATION_FACTS, { startAt: 1 }),
  ...expand("forgiveness", FORGIVENESS_FACTS, { startAt: 1, skip: skipForgiveness }),
  ...expand("faith-prayer", FAITH_PRAYER_FACTS, { startAt: 1 }),
  ...expand("family", FAMILY_FACTS, { startAt: 1 }),
  ...expand("wisdom", WISDOM_FACTS, { startAt: 1 }),
  ...expand("faithfulness", FAITHFULNESS_FACTS, { startAt: 1 }),
  ...expand("unity", UNITY_FACTS, { startAt: 1 }),
];

/** Overlay Batch 1 published + Batch 2 review authored rows (stable ids). */
const overlays = new Map([
  ...BATCH1_PUBLISHED.map((item) => [item.id, item]),
  ...BATCH2_REVIEW.map((item) => [item.id, item]),
]);
const bank = draftBank.map((item) => overlays.get(item.id) ?? item);
for (const item of [...BATCH1_PUBLISHED, ...BATCH2_REVIEW]) {
  if (!bank.some((row) => row.id === item.id)) bank.push(item);
}

const questions = new Set();
const distractors = new Map();
for (const item of bank) {
  const key = item.question.trim().toLowerCase();
  if (questions.has(key)) throw new Error(`Duplicate question: ${item.question}`);
  questions.add(key);
  for (const choice of item.choices) {
    if (choice.id === item.correctChoiceId) continue;
    distractors.set(choice.label, (distractors.get(choice.label) ?? 0) + 1);
  }
}

const outDir = path.join("src", "lib", "couple-trivia");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "bank.json");
fs.writeFileSync(outPath, JSON.stringify(bank, null, 2));

const counts = {};
const diffCounts = {};
const statusCounts = {};
for (const item of bank) {
  counts[item.category] = (counts[item.category] ?? 0) + 1;
  diffCounts[item.difficulty] = (diffCounts[item.difficulty] ?? 0) + 1;
  statusCounts[item.status] = (statusCounts[item.status] ?? 0) + 1;
}

const maxReuse = Math.max(0, ...distractors.values());
console.log(
  JSON.stringify(
    {
      total: bank.length,
      uniqueQuestions: questions.size,
      counts,
      diffCounts,
      statusCounts,
      maxDistractorReuse: maxReuse,
      outPath,
    },
    null,
    2,
  ),
);
