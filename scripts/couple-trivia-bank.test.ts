import assert from "node:assert/strict";
import { TRIVIA_BANK } from "../src/lib/couple-trivia-bank";
import { TRIVIA_CATEGORIES, TRIVIA_DIFFICULTIES } from "../src/lib/couple-trivia-types";
import { assertUniqueLibrary, GAME_CONTENT, GAME_FORMATS } from "../src/lib/couple-game-catalog";

const TARGETS: Record<string, number> = {
  "biblical-couples": 40,
  covenant: 30,
  love: 30,
  communication: 30,
  forgiveness: 30,
  "faith-prayer": 30,
  family: 30,
  wisdom: 30,
  faithfulness: 25,
  unity: 25,
};

function run() {
  assert.ok(TRIVIA_BANK.length >= 300, `Expected >=300 questions, got ${TRIVIA_BANK.length}`);

  const questions = new Set<string>();
  const ids = new Set<string>();
  const byCategory: Record<string, number> = {};
  const byDifficulty: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const distractors = new Map<string, number>();

  for (const item of TRIVIA_BANK) {
    assert.ok(!ids.has(item.id), `Duplicate id ${item.id}`);
    ids.add(item.id);
    const qKey = item.question.trim().toLowerCase();
    assert.ok(!questions.has(qKey), `Duplicate question stem: ${item.question}`);
    questions.add(qKey);
    assert.equal(item.choices.length, 4, `${item.id} must have 4 choices`);
    const labels = item.choices.map((choice) => choice.label.trim().toLowerCase());
    assert.equal(new Set(labels).size, 4, `${item.id} choices must be distinct`);
    assert.ok(
      item.choices.some((choice) => choice.id === item.correctChoiceId),
      `${item.id} correctChoiceId missing`,
    );
    assert.ok(TRIVIA_CATEGORIES.includes(item.category as (typeof TRIVIA_CATEGORIES)[number]));
    assert.ok(TRIVIA_DIFFICULTIES.includes(item.difficulty as (typeof TRIVIA_DIFFICULTIES)[number]));
    byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
    byDifficulty[item.difficulty] = (byDifficulty[item.difficulty] ?? 0) + 1;
    byStatus[item.status ?? "review"] = (byStatus[item.status ?? "review"] ?? 0) + 1;
    for (const choice of item.choices) {
      if (choice.id === item.correctChoiceId) continue;
      distractors.set(choice.label, (distractors.get(choice.label) ?? 0) + 1);
    }
  }

  for (const [category, target] of Object.entries(TARGETS)) {
    assert.equal(byCategory[category], target, `${category} expected ${target}`);
  }

  assert.equal(byStatus.published ?? 0, 30, "Batch 1 remains exactly 30 published questions");
  const batch2 = TRIVIA_BANK.filter((row) =>
    /^trivia-biblical-couples-0(1[1-9]|2\d|3\d|40)$/.test(row.id),
  );
  assert.equal(batch2.length, 30, "Batch 2 must cover biblical-couples 011–040");
  for (const item of batch2) {
    assert.equal(item.status ?? "review", "review", `${item.id} must stay in review until pastoral publish`);
    for (const choice of item.choices) {
      assert.ok(!/\(set \d/.test(choice.label), `Batch 2 ${item.id} has template distractor`);
    }
  }
  for (const item of TRIVIA_BANK.filter((row) => (row.status ?? "review") === "published")) {
    for (const choice of item.choices) {
      assert.ok(!/\(set \d/.test(choice.label), `Published ${item.id} has template distractor`);
    }
  }
  // Batch 2 must not reuse Batch 1 question stems.
  const publishedQuestions = new Set(
    TRIVIA_BANK.filter((row) => (row.status ?? "review") === "published").map((row) =>
      row.question.trim().toLowerCase(),
    ),
  );
  for (const item of batch2) {
    assert.ok(
      !publishedQuestions.has(item.question.trim().toLowerCase()),
      `Batch 2 duplicates Batch 1 stem: ${item.id}`,
    );
  }
  const maxReuse = Math.max(0, ...distractors.values());
  assert.ok(maxReuse <= 3, `Distractor reused too often (${maxReuse})`);

  assertUniqueLibrary();
  assert.ok(GAME_FORMATS.length >= 18);
  assert.ok(GAME_CONTENT.length >= 60);

  console.log(
    JSON.stringify(
      {
        ok: true,
        total: TRIVIA_BANK.length,
        uniqueQuestions: questions.size,
        byCategory,
        byDifficulty,
        byStatus,
        maxDistractorReuse: maxReuse,
        gameFormats: GAME_FORMATS.length,
        gameContent: GAME_CONTENT.length,
      },
      null,
      2,
    ),
  );
}

run();
