import { prisma } from "@/lib/db";
import type {
  StudioCardRow,
  StudioDraftRow,
  StudioFavoriteRow,
  StudioMediaRow,
  StudioTemplateRow,
} from "@/lib/stores/couple-love-studio-json";

type Model = {
  findMany: (args?: unknown) => Promise<Record<string, unknown>[]>;
  findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
  create: (args: unknown) => Promise<Record<string, unknown>>;
  update: (args: unknown) => Promise<Record<string, unknown>>;
  delete: (args: unknown) => Promise<unknown>;
  deleteMany: (args: unknown) => Promise<unknown>;
};

function model(name: string) {
  return (prisma as unknown as Record<string, Model>)[name];
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : new Date().toISOString();
}

function template(row: Record<string, unknown>): StudioTemplateRow {
  return {
    id: String(row.id),
    slug: String(row.slug),
    category: String(row.category),
    title: String(row.title),
    layout: String(row.layout),
    motif: String(row.motif),
    paper: String(row.paper),
    ink: String(row.ink),
    accent: String(row.accent),
    greeting: String(row.greeting),
    message: String(row.message),
    scriptureRef: row.scriptureRef ? String(row.scriptureRef) : null,
    scriptureText: row.scriptureText ? String(row.scriptureText) : null,
    closing: String(row.closing),
    status: String(row.status),
    sortOrder: Number(row.sortOrder),
    updatedAt: iso(row.updatedAt),
  };
}

export async function listStudioTemplates() {
  return (await model("coupleLoveStudioTemplate").findMany({ orderBy: { sortOrder: "asc" } })).map(template);
}

export async function saveStudioTemplate(row: StudioTemplateRow) {
  const data = {
    slug: row.slug,
    category: row.category,
    title: row.title,
    layout: row.layout,
    motif: row.motif,
    paper: row.paper,
    ink: row.ink,
    accent: row.accent,
    greeting: row.greeting,
    message: row.message,
    scriptureRef: row.scriptureRef,
    scriptureText: row.scriptureText,
    closing: row.closing,
    status: row.status,
    sortOrder: row.sortOrder,
    updatedAt: new Date(),
  };
  const existing = await model("coupleLoveStudioTemplate").findFirst({ where: { id: row.id } });
  const saved = existing
    ? await model("coupleLoveStudioTemplate").update({ where: { id: row.id }, data })
    : await model("coupleLoveStudioTemplate").create({ data: { id: row.id, ...data } });
  return template(saved);
}

export async function listStudioCards(coupleLinkId: string) {
  const rows = await model("coupleLoveStudioCard").findMany({ where: { coupleLinkId } });
  return rows.map(card);
}

export async function getStudioCardByNoteId(noteId: string) {
  const row = await model("coupleLoveStudioCard").findFirst({ where: { noteId } });
  return row ? card(row) : null;
}

function card(row: Record<string, unknown>): StudioCardRow {
  return {
    id: String(row.id),
    noteId: String(row.noteId),
    coupleLinkId: String(row.coupleLinkId),
    templateSlug: String(row.templateSlug),
    designJson: String(row.designJson),
    createdAt: iso(row.createdAt),
  };
}

export async function saveStudioCard(row: StudioCardRow) {
  const saved = await model("coupleLoveStudioCard").create({
    data: {
      id: row.id,
      noteId: row.noteId,
      coupleLinkId: row.coupleLinkId,
      templateSlug: row.templateSlug,
      designJson: row.designJson,
      createdAt: new Date(),
    },
  });
  return card(saved);
}

export async function listStudioDrafts(userId: string, coupleLinkId: string) {
  const rows = await model("coupleLoveStudioDraft").findMany({ where: { userId, coupleLinkId } });
  return rows.map(draft);
}

function draft(row: Record<string, unknown>): StudioDraftRow {
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    templateSlug: String(row.templateSlug),
    designJson: String(row.designJson),
    updatedAt: iso(row.updatedAt),
  };
}

export async function saveStudioDraft(row: StudioDraftRow) {
  const existing = await model("coupleLoveStudioDraft").findFirst({ where: { id: row.id } });
  const data = {
    coupleLinkId: row.coupleLinkId,
    userId: row.userId,
    templateSlug: row.templateSlug,
    designJson: row.designJson,
    updatedAt: new Date(),
  };
  const saved = existing
    ? await model("coupleLoveStudioDraft").update({ where: { id: row.id }, data })
    : await model("coupleLoveStudioDraft").create({ data: { id: row.id, ...data } });
  return draft(saved);
}

export async function deleteStudioDraft(id: string, userId: string) {
  const existing = await model("coupleLoveStudioDraft").findFirst({ where: { id, userId } });
  if (existing) await model("coupleLoveStudioDraft").delete({ where: { id } });
}

export async function saveStudioMedia(row: StudioMediaRow) {
  const saved = await model("coupleLoveStudioMedia").create({
    data: {
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      ownerUserId: row.ownerUserId,
      noteId: row.noteId,
      kind: row.kind,
      contentType: row.contentType,
      dataBase64: row.dataBase64,
      byteSize: row.byteSize,
      durationMs: row.durationMs,
      createdAt: new Date(),
    },
  });
  return media(saved);
}

function media(row: Record<string, unknown>): StudioMediaRow {
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    ownerUserId: String(row.ownerUserId),
    noteId: row.noteId ? String(row.noteId) : null,
    kind: String(row.kind),
    contentType: String(row.contentType),
    dataBase64: String(row.dataBase64),
    byteSize: Number(row.byteSize),
    durationMs: row.durationMs == null ? null : Number(row.durationMs),
    createdAt: iso(row.createdAt),
  };
}

export async function getStudioMedia(id: string) {
  const row = await model("coupleLoveStudioMedia").findFirst({ where: { id } });
  return row ? media(row) : null;
}

export async function attachStudioMedia(id: string, noteId: string) {
  const saved = await model("coupleLoveStudioMedia").update({ where: { id }, data: { noteId } });
  return media(saved);
}

export async function deleteStudioMedia(id: string, ownerUserId: string) {
  const existing = await model("coupleLoveStudioMedia").findFirst({ where: { id, ownerUserId, noteId: null } });
  if (existing) await model("coupleLoveStudioMedia").delete({ where: { id } });
}

export async function listStudioFavorites(userId: string) {
  const rows = await model("coupleLoveStudioFavorite").findMany({ where: { userId } });
  return rows.map(favorite);
}

function favorite(row: Record<string, unknown>): StudioFavoriteRow {
  return { id: String(row.id), userId: String(row.userId), templateSlug: String(row.templateSlug), createdAt: iso(row.createdAt) };
}

export async function toggleStudioFavorite(row: StudioFavoriteRow) {
  const existing = await model("coupleLoveStudioFavorite").findFirst({ where: { userId: row.userId, templateSlug: row.templateSlug } });
  if (existing) await model("coupleLoveStudioFavorite").delete({ where: { id: existing.id } });
  else {
    await model("coupleLoveStudioFavorite").create({
      data: { id: row.id, userId: row.userId, templateSlug: row.templateSlug, createdAt: new Date() },
    });
  }
  return listStudioFavorites(row.userId);
}
