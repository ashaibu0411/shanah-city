import type { TriviaQuestionRecord, TriviaRoundRecord } from "@/lib/couple-trivia-types";
import { prisma } from "@/lib/db";

type Model = {
  findMany: (args?: unknown) => Promise<unknown[]>;
  findUnique: (args: unknown) => Promise<unknown | null>;
  createMany: (args: unknown) => Promise<unknown>;
  upsert: (args: unknown) => Promise<unknown>;
  create: (args: unknown) => Promise<unknown>;
};

function model(name: string) {
  return (prisma as unknown as Record<string, Model>)[name];
}

type QuestionRow = {
  id: string;
  category: string;
  difficulty: string;
  question: string;
  choicesJson: string;
  correctChoiceId: string;
  scriptureRef: string;
  translation: string;
  explanation: string;
  takeaway: string;
  status: string;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
};

type RoundRow = {
  id: string;
  coupleLinkId: string;
  hostUserId: string;
  partnerUserId: string | null;
  mode: string;
  size: number;
  difficulty: string | null;
  category: string | null;
  questionIdsJson: string;
  choiceOrderJson: string;
  answersJson: string;
  cursor: number;
  score: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

function mapQuestion(row: QuestionRow): TriviaQuestionRecord {
  return {
    id: row.id,
    category: row.category as TriviaQuestionRecord["category"],
    difficulty: row.difficulty as TriviaQuestionRecord["difficulty"],
    question: row.question,
    choices: JSON.parse(row.choicesJson) as TriviaQuestionRecord["choices"],
    correctChoiceId: row.correctChoiceId,
    scriptureRef: row.scriptureRef,
    translation: row.translation,
    explanation: row.explanation,
    takeaway: row.takeaway,
    status: row.status as TriviaQuestionRecord["status"],
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRound(row: RoundRow): TriviaRoundRecord {
  return {
    id: row.id,
    coupleLinkId: row.coupleLinkId,
    hostUserId: row.hostUserId,
    partnerUserId: row.partnerUserId,
    mode: row.mode as TriviaRoundRecord["mode"],
    size: row.size,
    difficulty: row.difficulty as TriviaRoundRecord["difficulty"],
    category: row.category as TriviaRoundRecord["category"],
    questionIds: JSON.parse(row.questionIdsJson) as string[],
    choiceOrder: JSON.parse(row.choiceOrderJson) as Record<string, string[]>,
    answers: JSON.parse(row.answersJson) as Record<string, string>,
    cursor: row.cursor,
    score: row.score,
    status: row.status as TriviaRoundRecord["status"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listQuestions(filter?: {
  status?: string;
  category?: string;
  difficulty?: string;
}) {
  const rows = (await model("coupleTriviaQuestion").findMany({
    where: {
      ...(filter?.status ? { status: filter.status } : {}),
      ...(filter?.category ? { category: filter.category } : {}),
      ...(filter?.difficulty ? { difficulty: filter.difficulty } : {}),
    },
    orderBy: { id: "asc" },
  })) as QuestionRow[];
  return rows.map(mapQuestion);
}

export async function insertQuestions(rows: TriviaQuestionRecord[]) {
  if (rows.length === 0) return;
  await model("coupleTriviaQuestion").createMany({
    data: rows.map((row) => ({
      id: row.id,
      category: row.category,
      difficulty: row.difficulty,
      question: row.question,
      choicesJson: JSON.stringify(row.choices),
      correctChoiceId: row.correctChoiceId,
      scriptureRef: row.scriptureRef,
      translation: row.translation,
      explanation: row.explanation,
      takeaway: row.takeaway,
      status: row.status,
      revision: row.revision,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    })),
    skipDuplicates: true,
  });
}

export async function getQuestionsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = (await model("coupleTriviaQuestion").findMany({
    where: { id: { in: ids } },
  })) as QuestionRow[];
  const map = new Map(rows.map((row) => [row.id, mapQuestion(row)]));
  return ids.map((id) => map.get(id)).filter(Boolean) as TriviaQuestionRecord[];
}

export async function upsertQuestion(row: TriviaQuestionRecord) {
  await model("coupleTriviaQuestion").upsert({
    where: { id: row.id },
    create: {
      id: row.id,
      category: row.category,
      difficulty: row.difficulty,
      question: row.question,
      choicesJson: JSON.stringify(row.choices),
      correctChoiceId: row.correctChoiceId,
      scriptureRef: row.scriptureRef,
      translation: row.translation,
      explanation: row.explanation,
      takeaway: row.takeaway,
      status: row.status,
      revision: row.revision,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    },
    update: {
      category: row.category,
      difficulty: row.difficulty,
      question: row.question,
      choicesJson: JSON.stringify(row.choices),
      correctChoiceId: row.correctChoiceId,
      scriptureRef: row.scriptureRef,
      translation: row.translation,
      explanation: row.explanation,
      takeaway: row.takeaway,
      status: row.status,
      revision: row.revision,
      updatedAt: new Date(row.updatedAt),
    },
  });
}

export async function saveRound(round: TriviaRoundRecord) {
  await model("coupleTriviaRound").upsert({
    where: { id: round.id },
    create: {
      id: round.id,
      coupleLinkId: round.coupleLinkId,
      hostUserId: round.hostUserId,
      partnerUserId: round.partnerUserId,
      mode: round.mode,
      size: round.size,
      difficulty: round.difficulty,
      category: round.category,
      questionIdsJson: JSON.stringify(round.questionIds),
      choiceOrderJson: JSON.stringify(round.choiceOrder),
      answersJson: JSON.stringify(round.answers),
      cursor: round.cursor,
      score: round.score,
      status: round.status,
      createdAt: new Date(round.createdAt),
      updatedAt: new Date(round.updatedAt),
    },
    update: {
      partnerUserId: round.partnerUserId,
      mode: round.mode,
      size: round.size,
      difficulty: round.difficulty,
      category: round.category,
      questionIdsJson: JSON.stringify(round.questionIds),
      choiceOrderJson: JSON.stringify(round.choiceOrder),
      answersJson: JSON.stringify(round.answers),
      cursor: round.cursor,
      score: round.score,
      status: round.status,
      updatedAt: new Date(round.updatedAt),
    },
  });
}

export async function getRound(id: string) {
  const row = (await model("coupleTriviaRound").findUnique({ where: { id } })) as RoundRow | null;
  return row ? mapRound(row) : null;
}

export async function listSeen(coupleLinkId: string) {
  const rows = (await model("coupleTriviaSeen").findMany({
    where: { coupleLinkId },
  })) as { questionId: string }[];
  return new Set(rows.map((row) => row.questionId));
}

export async function markSeen(coupleLinkId: string, questionId: string) {
  await model("coupleTriviaSeen").upsert({
    where: { coupleLinkId_questionId: { coupleLinkId, questionId } },
    create: { coupleLinkId, questionId, seenAt: new Date() },
    update: { seenAt: new Date() },
  });
}
