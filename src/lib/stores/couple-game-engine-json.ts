import { promises as fs } from "fs";
import path from "path";
import type { GameAnswerRecord, GameSessionRecord, GameSessionStatus } from "@/lib/couple-game-engine";

type FileShape = {
  sessions: GameSessionRecord[];
  answers: GameAnswerRecord[];
  seen: { id: string; coupleLinkId: string; contentId: string; sessionId: string }[];
  favorites: { id: string; coupleLinkId: string; userId: string; formatId: string }[];
  moods: { coupleLinkId: string; userId: string; mood: string }[];
};

const FILE = path.join(process.cwd(), "data", "couple-game-engine.json");
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>) {
  const run = writeQueue.then(work, work);
  writeQueue = run.then(() => undefined, () => undefined);
  return run;
}

async function readFileShape(): Promise<FileShape> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as FileShape;
    return {
      sessions: parsed.sessions ?? [],
      answers: parsed.answers ?? [],
      seen: parsed.seen ?? [],
      favorites: parsed.favorites ?? [],
      moods: parsed.moods ?? [],
    };
  } catch {
    return { sessions: [], answers: [], seen: [], favorites: [], moods: [] };
  }
}

async function writeFileShape(data: FileShape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2));
}

function id(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listEngineSessions(coupleLinkId: string) {
  const data = await readFileShape();
  return data.sessions.filter((session) => session.coupleLinkId === coupleLinkId);
}

export async function getEngineSession(sessionId: string) {
  const data = await readFileShape();
  return data.sessions.find((session) => session.id === sessionId) ?? null;
}

export async function createEngineSession(input: Omit<GameSessionRecord, "id" | "createdAt" | "updatedAt">) {
  return enqueue(async () => {
  const data = await readFileShape();
  const now = new Date().toISOString();
  const session: GameSessionRecord = { ...input, id: id("cgame"), createdAt: now, updatedAt: now };
  data.sessions.push(session);
  await writeFileShape(data);
  return session;
  });
}

export async function updateEngineSession(
  sessionId: string,
  patch: Partial<Pick<GameSessionRecord, "status" | "cursor" | "publicPick" | "contentIds">>,
) {
  return enqueue(async () => {
  const data = await readFileShape();
  const index = data.sessions.findIndex((session) => session.id === sessionId);
  if (index === -1) throw new Error("Game not found.");
  data.sessions[index] = {
    ...data.sessions[index],
    ...patch,
    status: (patch.status ?? data.sessions[index].status) as GameSessionStatus,
    updatedAt: new Date().toISOString(),
  };
  await writeFileShape(data);
  return data.sessions[index];
  });
}

export async function listEngineAnswers(sessionId: string) {
  const data = await readFileShape();
  return data.answers.filter((answer) => answer.sessionId === sessionId);
}

export async function upsertEngineAnswer(input: Omit<GameAnswerRecord, "id" | "createdAt"> & { id?: string }) {
  return enqueue(async () => {
  const data = await readFileShape();
  const index = data.answers.findIndex(
    (answer) => answer.sessionId === input.sessionId && answer.contentId === input.contentId && answer.userId === input.userId,
  );
  if (index === -1) {
    const created: GameAnswerRecord = {
      ...input,
      id: id("cans"),
      createdAt: new Date().toISOString(),
    };
    data.answers.push(created);
    await writeFileShape(data);
    return created;
  }
  data.answers[index] = { ...data.answers[index], ...input, id: data.answers[index].id };
  await writeFileShape(data);
  return data.answers[index];
  });
}

export async function listSeenContent(coupleLinkId: string) {
  const data = await readFileShape();
  return data.seen.filter((row) => row.coupleLinkId === coupleLinkId).map((row) => row.contentId);
}

export async function markContentSeen(input: { coupleLinkId: string; contentId: string; sessionId: string }) {
  return enqueue(async () => {
  const data = await readFileShape();
  if (data.seen.some((row) => row.coupleLinkId === input.coupleLinkId && row.contentId === input.contentId)) return;
  data.seen.push({ id: id("cseen"), ...input });
  await writeFileShape(data);
  });
}

export async function listFavoriteFormats(coupleLinkId: string, userId: string) {
  const data = await readFileShape();
  return data.favorites
    .filter((row) => row.coupleLinkId === coupleLinkId && row.userId === userId)
    .map((row) => row.formatId);
}

export async function toggleFavoriteFormat(input: { coupleLinkId: string; userId: string; formatId: string }) {
  return enqueue(async () => {
  const data = await readFileShape();
  const index = data.favorites.findIndex(
    (row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId && row.formatId === input.formatId,
  );
  if (index >= 0) data.favorites.splice(index, 1);
  else data.favorites.push({ id: id("cfav"), ...input });
  await writeFileShape(data);
  return data.favorites
    .filter((row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId)
    .map((row) => row.formatId);
  });
}

export async function getGameMood(coupleLinkId: string, userId: string) {
  const data = await readFileShape();
  return data.moods.find((row) => row.coupleLinkId === coupleLinkId && row.userId === userId)?.mood ?? null;
}

export async function setGameMood(coupleLinkId: string, userId: string, mood: string) {
  return enqueue(async () => {
  const data = await readFileShape();
  const index = data.moods.findIndex((row) => row.coupleLinkId === coupleLinkId && row.userId === userId);
  if (index >= 0) data.moods[index] = { coupleLinkId, userId, mood };
  else data.moods.push({ coupleLinkId, userId, mood });
  await writeFileShape(data);
  return mood;
  });
}
