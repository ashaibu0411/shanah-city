import { prisma } from "@/lib/db";
import {
  LOVE_NOTE_REACTIONS,
  type CoupleLoveNoteReaction,
  type CoupleLoveNoteRecord,
  type CoupleLoveNoteType,
  type LoveNoteReactionEmoji,
} from "@/lib/couple-love-note-types";

function parseReactions(raw: string | null | undefined): CoupleLoveNoteReaction[] {
  try {
    const parsed = JSON.parse(raw || "[]") as CoupleLoveNoteReaction[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.userId === "string" &&
        LOVE_NOTE_REACTIONS.includes(item.emoji as LoveNoteReactionEmoji),
    );
  } catch {
    return [];
  }
}

function parseIds(raw: string | null | undefined) {
  try {
    const parsed = JSON.parse(raw || "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function mapRow(row: {
  id: string;
  coupleLinkId: string;
  fromUserId: string;
  noteType: string;
  body: string;
  scriptureRef: string | null;
  readAt: Date | null;
  replyToId: string | null;
  scheduledFor: Date | null;
  deliveredAt: Date | null;
  reactionsJson: string;
  favoriteUserIds: string;
  createdAt: Date;
}): CoupleLoveNoteRecord {
  return {
    id: row.id,
    coupleLinkId: row.coupleLinkId,
    fromUserId: row.fromUserId,
    noteType: row.noteType as CoupleLoveNoteType,
    body: row.body,
    scriptureRef: row.scriptureRef ?? undefined,
    readAt: row.readAt?.toISOString(),
    replyToId: row.replyToId ?? undefined,
    scheduledFor: row.scheduledFor?.toISOString(),
    deliveredAt: row.deliveredAt?.toISOString(),
    reactions: parseReactions(row.reactionsJson),
    favoriteUserIds: parseIds(row.favoriteUserIds),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listCoupleLoveNotes(coupleLinkId: string) {
  const rows = await prisma.coupleLoveNote.findMany({
    where: { coupleLinkId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapRow);
}

export async function getCoupleLoveNoteById(id: string) {
  const row = await prisma.coupleLoveNote.findUnique({ where: { id } });
  return row ? mapRow(row) : null;
}

export async function createCoupleLoveNote(input: {
  coupleLinkId: string;
  fromUserId: string;
  noteType: CoupleLoveNoteType;
  body: string;
  scriptureRef?: string;
  replyToId?: string;
  scheduledFor?: Date | null;
  deliveredAt?: Date | null;
}) {
  const row = await prisma.coupleLoveNote.create({
    data: {
      id: `clnote-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      coupleLinkId: input.coupleLinkId,
      fromUserId: input.fromUserId,
      noteType: input.noteType,
      body: input.body.trim(),
      scriptureRef: input.scriptureRef?.trim() || null,
      replyToId: input.replyToId || null,
      scheduledFor: input.scheduledFor ?? null,
      deliveredAt: input.deliveredAt ?? null,
    },
  });
  return mapRow(row);
}

export async function markCoupleLoveNoteRead(id: string, readAt: Date) {
  const row = await prisma.coupleLoveNote.update({
    where: { id },
    data: { readAt },
  });
  return mapRow(row);
}

export async function deleteCoupleLoveNote(id: string) {
  await prisma.coupleLoveNote.delete({ where: { id } });
}

export async function updateCoupleLoveNoteExtras(
  id: string,
  input: { reactions?: CoupleLoveNoteReaction[]; favoriteUserIds?: string[]; deliveredAt?: Date | null },
) {
  const row = await prisma.coupleLoveNote.update({
    where: { id },
    data: {
      ...(input.reactions !== undefined ? { reactionsJson: JSON.stringify(input.reactions) } : {}),
      ...(input.favoriteUserIds !== undefined ? { favoriteUserIds: JSON.stringify(input.favoriteUserIds) } : {}),
      ...(input.deliveredAt !== undefined ? { deliveredAt: input.deliveredAt } : {}),
    },
  });
  return mapRow(row);
}

export async function claimScheduledLoveNote(id: string, deliveredAt: Date) {
  const result = await prisma.coupleLoveNote.updateMany({
    where: { id, deliveredAt: null },
    data: { deliveredAt },
  });
  return result.count === 1;
}

export async function releaseScheduledLoveNote(id: string) {
  await prisma.coupleLoveNote.updateMany({
    where: { id },
    data: { deliveredAt: null },
  });
}

export async function listDueScheduledLoveNotes(now: Date) {
  const rows = await prisma.coupleLoveNote.findMany({
    where: { scheduledFor: { lte: now }, deliveredAt: null },
    orderBy: { scheduledFor: "asc" },
    take: 50,
  });
  return rows.map(mapRow);
}
