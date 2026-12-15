import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { TRIVIA_BANK } from "../src/lib/couple-trivia-bank";
import * as triviaJson from "../src/lib/stores/couple-trivia-json";
import type { TriviaQuestionRecord, TriviaRoundRecord } from "../src/lib/couple-trivia-types";

const FILE = path.join(process.cwd(), "data", "couple-trivia.json");

function seedRecord(seed = TRIVIA_BANK[0]!): TriviaQuestionRecord {
  const now = new Date().toISOString();
  return {
    id: seed.id,
    category: seed.category,
    difficulty: seed.difficulty,
    question: seed.question,
    choices: seed.choices,
    correctChoiceId: seed.correctChoiceId,
    scriptureRef: seed.scriptureRef,
    translation: seed.translation ?? "ESV",
    explanation: seed.explanation,
    takeaway: seed.takeaway,
    status: "published",
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
}

async function run() {
  await fs.rm(FILE, { force: true });
  const questions = TRIVIA_BANK.slice(0, 12).map((item) => seedRecord(item));
  await triviaJson.insertQuestions(questions);

  const listed = await triviaJson.listQuestions({ status: "published" });
  assert.equal(listed.length, 12);

  const roundId = "trivia-round-test-1";
  const questionIds = questions.slice(0, 5).map((row) => row.id);
  const choiceOrder: Record<string, string[]> = {};
  for (const row of questions.slice(0, 5)) {
    choiceOrder[row.id] = [...row.choices.map((choice) => choice.id)].reverse();
  }
  const now = new Date().toISOString();
  const round: TriviaRoundRecord = {
    id: roundId,
    coupleLinkId: "link-test",
    hostUserId: "user-a",
    partnerUserId: null,
    mode: "alone",
    size: 5,
    difficulty: null,
    category: null,
    questionIds,
    choiceOrder,
    answers: {},
    cursor: 0,
    score: 0,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };
  await triviaJson.saveRound(round);
  const loaded = await triviaJson.getRound(roundId);
  assert.ok(loaded);
  assert.deepEqual(loaded!.questionIds, questionIds);
  assert.deepEqual(loaded!.choiceOrder[questionIds[0]!], choiceOrder[questionIds[0]!]);

  const first = questions[0]!;
  loaded!.answers[first.id] = first.correctChoiceId;
  loaded!.score = 1;
  loaded!.updatedAt = new Date().toISOString();
  await triviaJson.saveRound(loaded!);
  await triviaJson.markSeen("link-test", first.id);
  const seen = await triviaJson.listSeen("link-test");
  assert.ok(seen.has(first.id));

  const again = await triviaJson.getRound(roundId);
  assert.equal(again!.answers[first.id], first.correctChoiceId);
  assert.equal(again!.score, 1);
  assert.deepEqual(again!.choiceOrder[questionIds[0]!], choiceOrder[questionIds[0]!]);

  // Refresh persistence: order unchanged
  assert.deepEqual(again!.questionIds, questionIds);

  console.log(JSON.stringify({ ok: true, persistedOrder: true, serverScoreField: again!.score }, null, 2));
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
