import { prisma } from "@/lib/db";
import type { GameAnswerRecord, GameSessionRecord, GameSessionStatus } from "@/lib/couple-game-engine";

function sessionId() {
  return `cgame-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function mapSession(row: {
  id: string;
  coupleLinkId: string;
  formatId: string;
  status: string;
  hostUserId: string;
  contentIds: string;
  cursor: number;
  publicPick: string | null;
  createdAt: Date;
  updatedAt: Date;
}): GameSessionRecord {
  const contentIds = JSON.parse(row.contentIds) as string[];
  return {
    id: row.id,
    coupleLinkId: row.coupleLinkId,
    formatId: row.formatId,
    status: row.status as GameSessionStatus,
    hostUserId: row.hostUserId,
    contentIds: Array.isArray(contentIds) ? contentIds : [],
    cursor: row.cursor,
    publicPick: row.publicPick ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAnswer(row: {
  id: string;
  sessionId: string;
  contentId: string;
  userId: string;
  text: string;
  choiceId: string | null;
  squares: string;
  revealConsent: boolean;
  createdAt: Date;
}): GameAnswerRecord {
  const squares = JSON.parse(row.squares) as string[];
  return {
    id: row.id,
    sessionId: row.sessionId,
    contentId: row.contentId,
    userId: row.userId,
    text: row.text,
    choiceId: row.choiceId ?? undefined,
    squares: Array.isArray(squares) ? squares : [],
    revealConsent: row.revealConsent,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listEngineSessions(coupleLinkId: string) {
  const rows = await prisma.coupleGameSession.findMany({ where: { coupleLinkId }, orderBy: { updatedAt: "desc" } });
  return rows.map(mapSession);
}

export async function getEngineSession(sessionId: string) {
  const row = await prisma.coupleGameSession.findUnique({ where: { id: sessionId } });
  return row ? mapSession(row) : null;
}

export async function createEngineSession(input: Omit<GameSessionRecord, "id" | "createdAt" | "updatedAt">) {
  const row = await prisma.coupleGameSession.create({
    data: {
      id: sessionId(),
      coupleLinkId: input.coupleLinkId,
      formatId: input.formatId,
      status: input.status,
      hostUserId: input.hostUserId,
      contentIds: JSON.stringify(input.contentIds),
      cursor: input.cursor,
      publicPick: input.publicPick ?? null,
    },
  });
  return mapSession(row);
}

export async function updateEngineSession(
  sessionId: string,
  patch: Partial<Pick<GameSessionRecord, "status" | "cursor" | "publicPick" | "contentIds">>,
) {
  const row = await prisma.coupleGameSession.update({
    where: { id: sessionId },
    data: {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.cursor !== undefined ? { cursor: patch.cursor } : {}),
      ...(patch.publicPick !== undefined ? { publicPick: patch.publicPick } : {}),
      ...(patch.contentIds !== undefined ? { contentIds: JSON.stringify(patch.contentIds) } : {}),
    },
  });
  return mapSession(row);
}

export async function listEngineAnswers(sessionId: string) {
  const rows = await prisma.coupleGameAnswer.findMany({ where: { sessionId } });
  return rows.map(mapAnswer);
}

export async function upsertEngineAnswer(input: Omit<GameAnswerRecord, "id" | "createdAt">) {
  const row = await prisma.coupleGameAnswer.upsert({
    where: {
      sessionId_contentId_userId: {
        sessionId: input.sessionId,
        contentId: input.contentId,
        userId: input.userId,
      },
    },
    create: {
      id: `cans-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sessionId: input.sessionId,
      contentId: input.contentId,
      userId: input.userId,
      text: input.text,
      choiceId: input.choiceId ?? null,
      squares: JSON.stringify(input.squares),
      revealConsent: input.revealConsent,
    },
    update: {
      text: input.text,
      choiceId: input.choiceId ?? null,
      squares: JSON.stringify(input.squares),
      revealConsent: input.revealConsent,
    },
  });
  return mapAnswer(row);
}

export async function listSeenContent(coupleLinkId: string) {
  const rows = await prisma.coupleGameSeen.findMany({ where: { coupleLinkId }, select: { contentId: true } });
  return rows.map((row) => row.contentId);
}

export async function markContentSeen(input: { coupleLinkId: string; contentId: string; sessionId: string }) {
  await prisma.coupleGameSeen.create({
    data: {
      id: `cseen-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...input,
    },
  }).catch(() => undefined);
}

export async function listFavoriteFormats(coupleLinkId: string, userId: string) {
  const rows = await prisma.coupleGameFavorite.findMany({ where: { coupleLinkId, userId } });
  return rows.map((row) => row.formatId);
}

export async function toggleFavoriteFormat(input: { coupleLinkId: string; userId: string; formatId: string }) {
  const existing = await prisma.coupleGameFavorite.findUnique({
    where: {
      coupleLinkId_userId_formatId: input,
    },
  });
  if (existing) await prisma.coupleGameFavorite.delete({ where: { id: existing.id } });
  else {
    await prisma.coupleGameFavorite.create({
      data: { id: `cfav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...input },
    });
  }
  return listFavoriteFormats(input.coupleLinkId, input.userId);
}

export async function getGameMood(coupleLinkId: string, userId: string) {
  const row = await prisma.coupleGameMood.findUnique({ where: { coupleLinkId_userId: { coupleLinkId, userId } } });
  return row?.mood ?? null;
}

export async function setGameMood(coupleLinkId: string, userId: string, mood: string) {
  const row = await prisma.coupleGameMood.upsert({
    where: { coupleLinkId_userId: { coupleLinkId, userId } },
    create: { coupleLinkId, userId, mood },
    update: { mood },
  });
  return row.mood;
}
