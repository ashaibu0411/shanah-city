import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import type { PublicMember } from "@/lib/auth-types";
import { getGroupDetail } from "@/lib/group-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { isWorshipGroupLeaderOrAssistant } from "@/lib/worship-access-server";
import { deleteChatBlob } from "@/lib/chat-attachment-blob";

export const NOTE_CATEGORIES = ["general", "song", "rehearsal", "service", "academy", "journal", "practice"] as const;
const NOTE_CONTEXTS = ["general", "song", "setlist", "recording", "rehearsal", "service", "lesson"] as const;
export type PersonalNote = {
  id: string;
  title: string;
  content: string;
  category: (typeof NOTE_CATEGORIES)[number];
  contextType: (typeof NOTE_CONTEXTS)[number];
  contextId: string | null;
  archivedAt: string | null;
  pinnedAt: string | null;
  favorite: boolean;
  attachmentIds: string[];
  sharedWith: string[];
  createdAt: string;
  updatedAt: string;
};

export class PersonalNoteConflictError extends Error {
  constructor(public readonly current: PersonalNote) {
    super("This note changed in another session. Your draft is preserved; review the latest version before saving again.");
  }
}

const parseIds = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const has = (value: object, key: string) => Object.prototype.hasOwnProperty.call(value, key);
const safeRow = (row: any): PersonalNote => ({
  id: row.id,
  title: row.title,
  content: row.content,
  category: row.category,
  contextType: row.contextType,
  contextId: row.contextId,
  archivedAt: row.archivedAt?.toISOString() ?? null,
  pinnedAt: row.pinnedAt?.toISOString() ?? null,
  favorite: row.favorite,
  attachmentIds: parseIds(row.attachmentIds),
  sharedWith: parseIds(row.sharedWith),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export async function requireNoteMember(user: PublicMember) {
  const group = await getGroupDetail(SHANAH_WORSHIP_GROUP_ID, user.id);
  if (!group?.isMember) return false;
  return !(await isMemberTrainingRequired(user.id, group));
}

export async function listPersonalNotes(ownerId: string, query = "") {
  const rows = await prisma.worshipPersonalNote.findMany({
    where: { ownerId },
    orderBy: [{ pinnedAt: "desc" }, { updatedAt: "desc" }],
  });
  const term = query.trim().toLocaleLowerCase();
  return rows.map(safeRow).filter((note) =>
    !term || `${note.title} ${note.content} ${note.category}`.toLocaleLowerCase().includes(term),
  );
}

export async function listSharedNotes(user: PublicMember, query = "") {
  if (!(await requireNoteMember(user))) return [];
  const leader = await isWorshipGroupLeaderOrAssistant(user.id);
  const shareMarkers = [{ sharedWith: { array_contains: [user.id] } }, { sharedWith: { array_contains: ["worship-team"] } }];
  if (leader) shareMarkers.push({ sharedWith: { array_contains: ["worship-leaders"] } });
  const rows = await prisma.worshipPersonalNote.findMany({
    where: { ownerId: { not: user.id }, OR: shareMarkers },
    orderBy: { updatedAt: "desc" },
  });
  const term = query.trim().toLocaleLowerCase();
  return rows.map((row) => ({ ...safeRow(row), ownerId: row.ownerId })).filter((note) =>
    !term || `${note.title} ${note.content} ${note.category}`.toLocaleLowerCase().includes(term),
  );
}

async function canReadSharedNote(user: PublicMember, row: { ownerId: string; sharedWith: unknown }) {
  if (row.ownerId === user.id) return true;
  if (!(await requireNoteMember(user))) return false;
  const targets = parseIds(row.sharedWith);
  if (targets.includes(user.id) || targets.includes("worship-team")) return true;
  return targets.includes("worship-leaders") && isWorshipGroupLeaderOrAssistant(user.id);
}

export async function getPersonalNote(ownerId: string, id: string) {
  const row = await prisma.worshipPersonalNote.findFirst({ where: { id, ownerId } });
  return row ? safeRow(row) : null;
}

export async function getSharedPersonalNote(user: PublicMember, id: string) {
  const row = await prisma.worshipPersonalNote.findFirst({ where: { id, ownerId: { not: user.id } } });
  return row && await canReadSharedNote(user, row) ? { ...safeRow(row), ownerId: row.ownerId } : null;
}

function expectedVersion(body: Record<string, unknown>) {
  if (!has(body, "expectedUpdatedAt")) return null;
  if (typeof body.expectedUpdatedAt !== "string") throw new Error("A valid expected note version is required.");
  const value = new Date(body.expectedUpdatedAt);
  if (Number.isNaN(value.getTime())) throw new Error("A valid expected note version is required.");
  return value;
}

function mutableContent(body: Record<string, unknown>, existing?: PersonalNote) {
  const data: Record<string, unknown> = {};
  if (has(body, "title")) data.title = typeof body.title === "string" ? body.title.slice(0, 240) : "";
  if (has(body, "content")) data.content = typeof body.content === "string" ? body.content.slice(0, 100000) : "";
  if (has(body, "category")) data.category = NOTE_CATEGORIES.includes(body.category as any) ? body.category : "general";
  if (has(body, "contextType")) data.contextType = NOTE_CONTEXTS.includes(body.contextType as any) ? body.contextType : "general";
  if (has(body, "contextId")) data.contextId = typeof body.contextId === "string" ? body.contextId.slice(0, 240) : null;
  if (has(body, "attachmentIds")) data.attachmentIds = parseIds(body.attachmentIds);
  if (!existing) {
    data.title ??= "";
    data.content ??= "";
    data.category ??= "general";
    data.contextType ??= "general";
    data.contextId ??= null;
    data.attachmentIds ??= [];
  }
  return data;
}

export async function savePersonalNote(ownerId: string, body: Record<string, unknown>) {
  const requestedId = typeof body.id === "string" ? body.id : "";
  const id = requestedId || randomUUID();
  const existingRow = requestedId ? await prisma.worshipPersonalNote.findFirst({ where: { id, ownerId } }) : null;
  if (requestedId && !existingRow) return null;
  const existing = existingRow ? safeRow(existingRow) : undefined;
  const data = mutableContent(body, existing);
  const version = expectedVersion(body);

  if (!existingRow) {
    const created = await prisma.worshipPersonalNote.create({
      data: { id, ownerId, ...data, favorite: false, pinnedAt: null, archivedAt: null, sharedWith: [] } as any,
    });
    return safeRow(created);
  }

  const patch: Record<string, unknown> = { ...data, updatedAt: new Date(Math.max(Date.now(), existingRow.updatedAt.getTime() + 1)) };
  if (has(body, "favorite")) patch.favorite = body.favorite === true;
  if (has(body, "pinned")) patch.pinnedAt = body.pinned === true ? new Date() : null;
  if (has(body, "archived")) patch.archivedAt = body.archived === true ? new Date() : null;
  const where: Record<string, unknown> = { id, ownerId };
  if (version) where.updatedAt = version;
  const result = await prisma.worshipPersonalNote.updateMany({ where: where as any, data: patch as any });
  if (!result.count) {
    const latest = await getPersonalNote(ownerId, id);
    if (latest) throw new PersonalNoteConflictError(latest);
    return null;
  }
  return getPersonalNote(ownerId, id);
}

export async function sharePersonalNote(ownerId: string, id: string, audience: "private" | "worship-team" | "worship-leaders", enabled = true) {
  const row = await prisma.worshipPersonalNote.findFirst({ where: { id, ownerId } });
  if (!row) return null;
  const current = parseIds(row.sharedWith);
  const sharedWith = audience === "private" ? [] : enabled
    ? [...new Set([...current.filter((value) => value === "worship-team" || value === "worship-leaders"), audience])]
    : current.filter((value) => value !== audience);
  const updated = await prisma.worshipPersonalNote.updateMany({ where: { id, ownerId }, data: { sharedWith, updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)) } });
  return updated.count ? getPersonalNote(ownerId, id) : null;
}

export async function deletePersonalNote(ownerId: string, id: string) {
  const note = await prisma.worshipPersonalNote.findFirst({ where: { id, ownerId } });
  if (!note) return false;
  const attachmentIds = parseIds(note.attachmentIds);
  const attachments = attachmentIds.length ? await prisma.chatAttachmentMeta.findMany({
    where: { id: { in: attachmentIds }, ownerId, groupId: null, threadId: null, deletedAt: null },
  }) : [];
  const removed = await prisma.$transaction(async (tx) => {
    const removed = await tx.worshipPersonalNote.deleteMany({ where: { id, ownerId } });
    if (!removed.count) return false;
    if (attachmentIds.length) {
      await tx.chatAttachmentMeta.updateMany({
        where: { id: { in: attachmentIds }, ownerId, groupId: null, threadId: null, deletedAt: null },
        data: { deletedAt: new Date() },
      });
    }
    return true;
  });
  if (removed) await Promise.all(attachments.map((attachment) => deleteChatBlob(attachment.filename).catch(() => undefined)));
  return removed;
}

export async function readPersonalNoteAudioForUser(user: PublicMember, noteId: string, attachmentId: string) {
  const row = await prisma.worshipPersonalNote.findFirst({ where: { id: noteId } });
  if (!row || !await canReadSharedNote(user, row) || !parseIds(row.attachmentIds).includes(attachmentId)) return null;
  const attachment = await prisma.chatAttachmentMeta.findFirst({
    where: { id: attachmentId, ownerId: row.ownerId, groupId: null, threadId: null, deletedAt: null },
  });
  if (!attachment || !attachment.contentType.startsWith("audio/")) return null;
  const { readChatAttachmentFile } = await import("@/lib/chat-server");
  const record = { ...attachment, groupId: undefined, threadId: undefined, createdAt: attachment.createdAt.toISOString() };
  return { record, file: await readChatAttachmentFile(record) };
}
