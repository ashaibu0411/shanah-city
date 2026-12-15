import { promises as fs } from "fs";
import path from "path";
import type {
  TriviaQuestionRecord,
  TriviaReportRecord,
  TriviaRevisionRecord,
  TriviaRoundRecord,
} from "@/lib/couple-trivia-types";

type FileShape = {
  questions: TriviaQuestionRecord[];
  rounds: TriviaRoundRecord[];
  seen: { coupleLinkId: string; questionId: string; seenAt: string }[];
  reports: TriviaReportRecord[];
  revisions: TriviaRevisionRecord[];
};

const FILE = path.join(process.cwd(), "data", "couple-trivia.json");
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>) {
  const run = writeQueue.then(work, work);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readShape(): Promise<FileShape> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as FileShape;
    return {
      questions: parsed.questions ?? [],
      rounds: parsed.rounds ?? [],
      seen: parsed.seen ?? [],
      reports: parsed.reports ?? [],
      revisions: parsed.revisions ?? [],
    };
  } catch {
    return { questions: [], rounds: [], seen: [], reports: [], revisions: [] };
  }
}

async function writeShape(data: FileShape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2));
}

export async function listQuestions(filter?: {
  status?: string;
  category?: string;
  difficulty?: string;
}) {
  const data = await readShape();
  return data.questions.filter((row) => {
    if (filter?.status && row.status !== filter.status) return false;
    if (filter?.category && row.category !== filter.category) return false;
    if (filter?.difficulty && row.difficulty !== filter.difficulty) return false;
    return true;
  });
}

export async function insertQuestions(rows: TriviaQuestionRecord[]) {
  if (rows.length === 0) return;
  return enqueue(async () => {
    const data = await readShape();
    const have = new Set(data.questions.map((row) => row.id));
    for (const row of rows) {
      if (!have.has(row.id)) data.questions.push(row);
    }
    await writeShape(data);
  });
}

export async function getQuestionsByIds(ids: string[]) {
  const data = await readShape();
  const map = new Map(data.questions.map((row) => [row.id, row]));
  return ids.map((id) => map.get(id)).filter(Boolean) as TriviaQuestionRecord[];
}

export async function upsertQuestion(row: TriviaQuestionRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.questions.findIndex((item) => item.id === row.id);
    if (index === -1) data.questions.push(row);
    else data.questions[index] = row;
    await writeShape(data);
  });
}

export async function saveRound(round: TriviaRoundRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.rounds.findIndex((item) => item.id === round.id);
    if (index === -1) data.rounds.push(round);
    else data.rounds[index] = round;
    await writeShape(data);
  });
}

export async function getRound(id: string) {
  const data = await readShape();
  return data.rounds.find((row) => row.id === id) ?? null;
}

export async function listSeen(coupleLinkId: string) {
  const data = await readShape();
  return new Set(
    data.seen.filter((row) => row.coupleLinkId === coupleLinkId).map((row) => row.questionId),
  );
}

export async function markSeen(coupleLinkId: string, questionId: string) {
  return enqueue(async () => {
    const data = await readShape();
    if (data.seen.some((row) => row.coupleLinkId === coupleLinkId && row.questionId === questionId)) {
      return;
    }
    data.seen.push({ coupleLinkId, questionId, seenAt: new Date().toISOString() });
    await writeShape(data);
  });
}

export async function saveReport(report: TriviaReportRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.reports.findIndex((row) => row.id === report.id);
    if (index === -1) data.reports.push(report);
    else data.reports[index] = report;
    await writeShape(data);
  });
}

export async function listReports(status?: string) {
  const data = await readShape();
  return data.reports
    .filter((row) => (status ? row.status === status : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getReport(id: string) {
  const data = await readShape();
  return data.reports.find((row) => row.id === id) ?? null;
}

export async function saveRevision(revision: TriviaRevisionRecord) {
  return enqueue(async () => {
    const data = await readShape();
    data.revisions.push(revision);
    await writeShape(data);
  });
}

export async function listRevisions(questionId: string) {
  const data = await readShape();
  return data.revisions
    .filter((row) => row.questionId === questionId)
    .sort((a, b) => b.revision - a.revision);
}
