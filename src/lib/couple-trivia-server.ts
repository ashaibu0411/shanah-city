import { createHash, randomUUID } from "crypto";
import { TRIVIA_BANK } from "@/lib/couple-trivia-bank";
import type {
  TriviaCategory,
  TriviaDifficulty,
  TriviaPlayCard,
  TriviaQuestionRecord,
  TriviaQuestionSeed,
  TriviaReportReason,
  TriviaReportRecord,
  TriviaRoundMode,
  TriviaRoundRecord,
  TriviaRoundResults,
  TriviaRoundSize,
} from "@/lib/couple-trivia-types";
import { TRIVIA_REPORT_REASONS, TRIVIA_ROUND_SIZES } from "@/lib/couple-trivia-types";
import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getActiveCoupleLinkForUserId } from "@/lib/couple-link-server";
import { useDatabase } from "@/lib/use-database";
import * as triviaDb from "@/lib/stores/couple-trivia-db";
import * as triviaJson from "@/lib/stores/couple-trivia-json";

const store = () => (useDatabase() ? triviaDb : triviaJson);

function shuffle<T>(items: readonly T[], seed: string): T[] {
  const deck = [...items];
  let h = createHash("sha256").update(seed).digest();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    h = createHash("sha256").update(h).digest();
    const j = h.readUInt32BE(0) % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function normalizeSeed(item: TriviaQuestionSeed): TriviaQuestionRecord {
  const now = new Date().toISOString();
  return {
    id: item.id,
    category: item.category,
    difficulty: item.difficulty,
    question: item.question,
    choices: item.choices,
    correctChoiceId: item.correctChoiceId,
    scriptureRef: item.scriptureRef,
    translation: item.translation ?? "ESV paraphrase noted where used",
    explanation: item.explanation,
    takeaway: item.takeaway,
    status: item.status ?? "review",
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export async function ensureTriviaBankSeeded() {
  const existing = await store().listQuestions();
  const byId = new Map(existing.map((row) => [row.id, row]));
  const missing = TRIVIA_BANK.filter((item) => !byId.has(item.id)).map(normalizeSeed);
  if (missing.length > 0) await store().insertQuestions(missing);

  // Sync bank seed rows that editors have not revised (revision === 1).
  // Never overwrite pastoral edits (revision > 1). Senior Pastor authorized bulk publish for progressive live review.
  let synced = 0;
  for (const seed of TRIVIA_BANK) {
    const row = normalizeSeed(seed);
    const current = byId.get(row.id);
    if (!current) continue;
    if (current.revision > 1) continue;
    const same =
      current.status === row.status &&
      current.question === row.question &&
      current.correctChoiceId === row.correctChoiceId &&
      JSON.stringify(current.choices) === JSON.stringify(row.choices);
    if (same) continue;
    await store().upsertQuestion({
      ...row,
      status: current.status === "archived" ? "archived" : row.status,
      revision: 1,
      createdAt: current.createdAt,
    });
    synced += 1;
  }

  return {
    inserted: missing.length,
    synced,
    total: existing.length + missing.length,
  };
}

export async function listTriviaQuestions(filter?: {
  status?: string;
  category?: string;
  difficulty?: string;
}) {
  await ensureTriviaBankSeeded();
  return store().listQuestions(filter);
}

export async function triviaCoverage() {
  const rows = await listTriviaQuestions();
  const byCategory: Record<string, number> = {};
  const byDifficulty: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const row of rows) {
    byCategory[row.category] = (byCategory[row.category] ?? 0) + 1;
    byDifficulty[row.difficulty] = (byDifficulty[row.difficulty] ?? 0) + 1;
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
  }
  return { total: rows.length, byCategory, byDifficulty, byStatus };
}

function publishedPool(rows: TriviaQuestionRecord[], category?: TriviaCategory | null, difficulty?: TriviaDifficulty | null) {
  return rows.filter((row) => {
    if (row.status !== "published") return false;
    if (category && row.category !== category) return false;
    if (difficulty && row.difficulty !== difficulty) return false;
    return true;
  });
}

async function pickQuestionIds(input: {
  coupleLinkId: string;
  size: number;
  category?: TriviaCategory | null;
  difficulty?: TriviaDifficulty | null;
  roundId: string;
}) {
  const rows = await listTriviaQuestions();
  // Play uses published items only. Review/draft stay in the admin queue until pastoral publish.
  const pool = publishedPool(rows, input.category, input.difficulty);
  const seen = await store().listSeen(input.coupleLinkId);
  const unseen = pool.filter((row) => !seen.has(row.id));
  const orderedUnseen = shuffle(unseen, `${input.roundId}:unseen`);
  const orderedSeen = shuffle(
    pool.filter((row) => seen.has(row.id)),
    `${input.roundId}:seen`,
  );
  const deck = [...orderedUnseen, ...orderedSeen];
  if (deck.length === 0) throw new Error("No trivia questions are available yet.");
  const selected = deck.slice(0, Math.min(input.size, deck.length)).map((row) => row.id);
  while (selected.length < input.size) {
    selected.push(deck[selected.length % deck.length]!.id);
  }
  // Deduplicate within a round
  const unique: string[] = [];
  for (const id of selected) {
    if (!unique.includes(id)) unique.push(id);
    if (unique.length >= input.size) break;
  }
  while (unique.length < input.size && deck.length > unique.length) {
    for (const row of deck) {
      if (!unique.includes(row.id)) unique.push(row.id);
      if (unique.length >= input.size) break;
    }
    break;
  }
  return unique;
}

export async function startTriviaRound(user: PublicMember, input: {
  size?: number;
  mode?: TriviaRoundMode;
  category?: TriviaCategory | null;
  difficulty?: TriviaDifficulty | null;
  partnerUserId?: string | null;
}) {
  const link = await getActiveCoupleLinkForUserId(user.id);
  if (!link) throw new Error("Link your spouse account to play Marriage Bible Trivia.");
  const size = (TRIVIA_ROUND_SIZES.includes(input.size as TriviaRoundSize)
    ? input.size
    : 10) as number;
  const roundId = `trivia-round-${randomUUID()}`;
  const questionIds = await pickQuestionIds({
    coupleLinkId: link.id,
    size,
    category: input.category ?? null,
    difficulty: input.difficulty ?? null,
    roundId,
  });
  const questions = await store().getQuestionsByIds(questionIds);
  const byId = new Map(questions.map((row) => [row.id, row]));
  const choiceOrder: Record<string, string[]> = {};
  for (const id of questionIds) {
    const row = byId.get(id);
    if (!row) continue;
    choiceOrder[id] = shuffle(
      row.choices.map((choice) => choice.id),
      `${roundId}:${id}:choices`,
    );
  }
  const now = new Date().toISOString();
  const round: TriviaRoundRecord = {
    id: roundId,
    coupleLinkId: link.id,
    hostUserId: user.id,
    partnerUserId: input.partnerUserId ?? null,
    mode: input.mode ?? "alone",
    size: questionIds.length,
    difficulty: input.difficulty ?? null,
    category: input.category ?? null,
    questionIds,
    choiceOrder,
    answers: {},
    cursor: 0,
    score: 0,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };
  await store().saveRound(round);
  return round;
}

function orderedChoices(question: TriviaQuestionRecord, order: string[] | undefined) {
  const map = new Map(question.choices.map((choice) => [choice.id, choice]));
  const ids = order?.length ? order : question.choices.map((choice) => choice.id);
  return ids.map((id) => map.get(id)).filter(Boolean) as TriviaQuestionRecord["choices"];
}

export async function playCardForRound(round: TriviaRoundRecord, reveal = false): Promise<TriviaPlayCard | null> {
  const questionId = round.questionIds[round.cursor];
  if (!questionId) return null;
  const [question] = await store().getQuestionsByIds([questionId]);
  if (!question) return null;
  const selected = round.answers[questionId];
  const answered = Boolean(selected);
  const card: TriviaPlayCard = {
    roundId: round.id,
    questionId,
    index: round.cursor,
    total: round.questionIds.length,
    score: round.score,
    category: question.category,
    difficulty: question.difficulty,
    question: question.question,
    choices: orderedChoices(question, round.choiceOrder[questionId]),
    answered,
    selectedChoiceId: selected,
  };
  if (answered || reveal) {
    card.correctChoiceId = question.correctChoiceId;
    card.wasCorrect = selected === question.correctChoiceId;
    card.scriptureRef = question.scriptureRef;
    card.translation = question.translation;
    card.explanation = question.explanation;
    card.takeaway = question.takeaway;
  }
  return card;
}

export async function getTriviaRoundForUser(user: PublicMember, roundId: string) {
  const round = await store().getRound(roundId);
  if (!round) return null;
  if (round.hostUserId !== user.id && round.partnerUserId !== user.id) return null;
  return round;
}

export async function answerTrivia(user: PublicMember, roundId: string, choiceId: string) {
  const round = await getTriviaRoundForUser(user, roundId);
  if (!round || round.status !== "active") throw new Error("This trivia round is not active.");
  const questionId = round.questionIds[round.cursor];
  if (!questionId) throw new Error("No question is available.");
  if (round.answers[questionId]) throw new Error("This question was already answered.");
  const [question] = await store().getQuestionsByIds([questionId]);
  if (!question) throw new Error("Question not found.");
  const valid = question.choices.some((choice) => choice.id === choiceId);
  if (!valid) throw new Error("That answer choice is not valid for this question.");
  const nextAnswers = { ...round.answers, [questionId]: choiceId };
  const score = round.score + (choiceId === question.correctChoiceId ? 1 : 0);
  const updated: TriviaRoundRecord = {
    ...round,
    answers: nextAnswers,
    score,
    updatedAt: new Date().toISOString(),
  };
  await store().saveRound(updated);
  await store().markSeen(round.coupleLinkId, questionId);
  return playCardForRound(updated, true);
}

export async function advanceTrivia(user: PublicMember, roundId: string) {
  const round = await getTriviaRoundForUser(user, roundId);
  if (!round) throw new Error("Round not found.");
  const questionId = round.questionIds[round.cursor];
  if (!questionId || !round.answers[questionId]) {
    throw new Error("Answer the current question before continuing.");
  }
  const nextCursor = round.cursor + 1;
  const completed = nextCursor >= round.questionIds.length;
  const updated: TriviaRoundRecord = {
    ...round,
    cursor: completed ? round.cursor : nextCursor,
    status: completed ? "completed" : "active",
    updatedAt: new Date().toISOString(),
  };
  await store().saveRound(updated);
  if (completed) return { done: true as const, results: await resultsForRound(updated) };
  return { done: false as const, card: await playCardForRound(updated) };
}

export async function resultsForRound(round: TriviaRoundRecord): Promise<TriviaRoundResults> {
  const questions = await store().getQuestionsByIds(round.questionIds);
  const byId = new Map(questions.map((row) => [row.id, row]));
  const incorrect: TriviaRoundResults["incorrect"] = [];
  for (const id of round.questionIds) {
    const question = byId.get(id);
    if (!question) continue;
    const selected = round.answers[id];
    if (!selected || selected === question.correctChoiceId) continue;
    incorrect.push({
      questionId: id,
      question: question.question,
      selectedLabel: question.choices.find((choice) => choice.id === selected)?.label ?? selected,
      correctLabel: question.choices.find((choice) => choice.id === question.correctChoiceId)?.label ?? "",
      scriptureRef: question.scriptureRef,
      explanation: question.explanation,
      takeaway: question.takeaway,
    });
  }
  return {
    roundId: round.id,
    score: round.score,
    total: round.questionIds.length,
    incorrect,
  };
}

export async function updateTriviaQuestion(
  editorId: string,
  id: string,
  patch: Partial<TriviaQuestionRecord>,
) {
  const [existing] = await store().getQuestionsByIds([id]);
  const now = new Date().toISOString();
  if (!existing) {
    if (!patch.question || !patch.choices || !patch.correctChoiceId || !patch.category || !patch.difficulty) {
      throw new Error("Question not found.");
    }
    const created: TriviaQuestionRecord = {
      id,
      category: patch.category,
      difficulty: patch.difficulty,
      question: patch.question,
      choices: patch.choices,
      correctChoiceId: patch.correctChoiceId,
      scriptureRef: patch.scriptureRef ?? "",
      translation: patch.translation ?? "ESV paraphrase noted where used",
      explanation: patch.explanation ?? "",
      takeaway: patch.takeaway ?? "",
      status: patch.status ?? "draft",
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };
    await store().upsertQuestion(created);
    return created;
  }
  await store().saveRevision({
    id: randomUUID(),
    questionId: existing.id,
    revision: existing.revision,
    snapshot: existing,
    editedBy: editorId,
    createdAt: now,
  });
  const next: TriviaQuestionRecord = {
    ...existing,
    ...patch,
    id: existing.id,
    revision: existing.revision + 1,
    updatedAt: now,
  };
  await store().upsertQuestion(next);
  return next;
}

export async function listTriviaRevisions(questionId: string) {
  return store().listRevisions(questionId);
}

export async function reportTriviaQuestion(
  user: PublicMember,
  input: {
    questionId: string;
    roundId?: string | null;
    reason: string;
    details?: string;
  },
) {
  const reason = String(input.reason ?? "") as TriviaReportReason;
  if (!TRIVIA_REPORT_REASONS.includes(reason)) {
    throw new Error("Choose a valid report reason.");
  }
  const [question] = await store().getQuestionsByIds([input.questionId]);
  if (!question) throw new Error("Question not found.");
  if (input.roundId) {
    const round = await getTriviaRoundForUser(user, input.roundId);
    if (!round) throw new Error("Round not found.");
    if (!round.questionIds.includes(input.questionId)) {
      throw new Error("That question is not part of this round.");
    }
  }
  const link = await getActiveCoupleLinkForUserId(user.id);
  const now = new Date().toISOString();
  const report: TriviaReportRecord = {
    id: randomUUID(),
    questionId: input.questionId,
    roundId: input.roundId ?? null,
    reporterUserId: user.id,
    coupleLinkId: link?.id ?? null,
    reason,
    details: String(input.details ?? "").trim().slice(0, 2000),
    status: "open",
    resolutionNote: "",
    resolvedBy: null,
    createdAt: now,
    updatedAt: now,
  };
  await store().saveReport(report);
  return report;
}

export async function listTriviaReports(status?: string) {
  return store().listReports(status);
}

export async function resolveTriviaReport(
  editorId: string,
  reportId: string,
  input: { status: "resolved" | "dismissed"; resolutionNote?: string },
) {
  const existing = await store().getReport(reportId);
  if (!existing) throw new Error("Report not found.");
  const next: TriviaReportRecord = {
    ...existing,
    status: input.status,
    resolutionNote: String(input.resolutionNote ?? "").trim().slice(0, 2000),
    resolvedBy: editorId,
    updatedAt: new Date().toISOString(),
  };
  await store().saveReport(next);
  return next;
}

export async function triviaEditorAccess(user: PublicMember | null) {
  if (!user) return false;
  return canManageAsAdmin(user);
}
