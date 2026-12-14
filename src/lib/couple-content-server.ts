import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import {
  builtInById,
  builtInLibrary,
  INTIMACY_CORNER_ENABLED,
  isPlayable,
  normalizePrompt,
  type ContentStatus,
  type LibraryRecord,
} from "@/lib/couple-content-library";
import { GAME_FORMATS, type GameChoice, type GameContentItem } from "@/lib/couple-game-catalog";
import { devotionReviewReady } from "@/lib/couple-shared-life-server";
import { useDatabase } from "@/lib/use-database";
import * as contentDb from "@/lib/stores/couple-hub-content-db";
import * as contentJson from "@/lib/stores/couple-hub-content-json";
import type { StoredContent } from "@/lib/stores/couple-hub-content-json";

const store = () => (useDatabase() ? contentDb : contentJson);

const KINDS = ["question", "card", "activity", "date-idea", "challenge", "devotional", "intimacy"] as const;
const STATUSES = ["draft", "reviewed", "published", "archived", "restricted"] as const;

export type EditorContent = {
  id: string;
  sourceKey: string;
  kind: string;
  category: string;
  formatId: string | null;
  title: string;
  prompt: string;
  body: Record<string, unknown>;
  audience: string;
  status: string;
  publishAt: string | null;
  revision: number;
  origin: "library" | "editor";
  updatedAt: string;
};

function parseBody(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function recordFromStored(row: StoredContent): LibraryRecord {
  const body = parseBody(row.bodyJson);
  if (row.publishAt) body.publishAt = row.publishAt;
  const choices = Array.isArray(body.choices) ? (body.choices as GameChoice[]) : undefined;
  const squares = Array.isArray(body.squares)
    ? (body.squares as { id: string; label: string }[])
    : undefined;
  return {
    id: row.sourceKey,
    formatId: row.formatId ?? "daily",
    category: row.category as LibraryRecord["category"],
    prompt: row.prompt,
    kind: row.kind as LibraryRecord["kind"],
    audience: row.audience === "intimacy" ? "intimacy" : "couple",
    status: row.status as ContentStatus,
    title: row.title,
    body,
    choices,
    squares,
  };
}

function editorFromStored(row: StoredContent): EditorContent {
  return {
    id: row.id,
    sourceKey: row.sourceKey,
    kind: row.kind,
    category: row.category,
    formatId: row.formatId,
    title: row.title,
    prompt: row.prompt,
    body: parseBody(row.bodyJson),
    audience: row.audience,
    status: row.status,
    publishAt: row.publishAt,
    revision: row.revision,
    origin: "editor",
    updatedAt: row.updatedAt,
  };
}

function editorFromLibrary(record: LibraryRecord): EditorContent {
  return {
    id: record.id,
    sourceKey: record.id,
    kind: record.kind,
    category: record.category,
    formatId: record.formatId,
    title: record.title,
    prompt: record.prompt,
    body: record.body,
    audience: record.audience,
    status: record.status,
    publishAt: typeof record.body.publishAt === "string" ? record.body.publishAt : null,
    revision: 1,
    origin: "library",
    updatedAt: "",
  };
}

export async function assertContentEditor(user: PublicMember | null) {
  if (!user || !(await canManageAsAdmin(user))) {
    throw new Error("Only content editors can manage the Couples library.");
  }
  return user;
}

function intimacyLocked(input: { category?: string; audience?: string; kind?: string; status?: string }) {
  if (INTIMACY_CORNER_ENABLED) return false;
  const intimate = input.category === "intimacy" || input.audience === "intimacy" || input.kind === "intimacy";
  return intimate && (input.status === "published" || input.status === "reviewed");
}

export async function listContentForEditor(filter: { q?: string; status?: string; category?: string; kind?: string }) {
  const stored = await store().listContent();
  const overridden = new Set(stored.map((row) => row.sourceKey));
  const merged = [
    ...stored.map(editorFromStored),
    ...builtInLibrary().filter((record) => !overridden.has(record.id)).map(editorFromLibrary),
  ];
  const q = filter.q?.trim().toLowerCase() ?? "";
  const items = merged.filter((item) => {
    if (filter.status && item.status !== filter.status) return false;
    if (filter.category && item.category !== filter.category) return false;
    if (filter.kind && item.kind !== filter.kind) return false;
    if (!q) return true;
    return `${item.title} ${item.prompt} ${item.category} ${item.formatId ?? ""}`.toLowerCase().includes(q);
  });
  const narrowed = Boolean(q || filter.status || filter.category || filter.kind);
  return narrowed ? items : items.slice(0, 40);
}

export async function contentCounts() {
  const stored = await store().listContent();
  const overridden = new Set(stored.map((row) => row.sourceKey));
  const merged = [
    ...stored.map(editorFromStored),
    ...builtInLibrary().filter((record) => !overridden.has(record.id)).map(editorFromLibrary),
  ];
  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const item of merged) {
    byCategory[item.category] = (byCategory[item.category] ?? 0) + 1;
    byStatus[item.status] = (byStatus[item.status] ?? 0) + 1;
  }
  return { total: merged.length, byCategory, byStatus };
}

function duplicateOf(prompt: string, exceptSource: string, stored: StoredContent[]) {
  const key = normalizePrompt(prompt);
  const libraryHit = builtInLibrary().find((record) => record.id !== exceptSource && normalizePrompt(record.prompt) === key);
  if (libraryHit) return libraryHit.id;
  const storedHit = stored.find((row) => row.sourceKey !== exceptSource && normalizePrompt(row.prompt) === key);
  return storedHit?.sourceKey ?? null;
}

export async function createEditorContent(editorId: string, input: Record<string, unknown>) {
  const prompt = String(input.prompt ?? "").trim();
  const kind = String(input.kind ?? "card");
  const category = String(input.category ?? "fun");
  const status = String(input.status ?? "draft");
  if (!prompt) throw new Error("Write a prompt.");
  if (!KINDS.includes(kind as (typeof KINDS)[number])) throw new Error("Choose a content type.");
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) throw new Error("Choose a status.");
  const audience = category === "intimacy" || kind === "intimacy" ? "intimacy" : "couple";
  if (intimacyLocked({ category, audience, kind, status })) {
    throw new Error("Intimacy Corner stays unpublished until it is approved.");
  }
  if (kind === "devotional" && (status === "published" || (status === "reviewed" && input.publishAt))) {
    throw new Error("Save the devotional as a draft, then complete scripture, writing, prayer, and pastoral review before publishing.");
  }
  const stored = await store().listContent();
  const duplicate = duplicateOf(prompt, "", stored);
  if (duplicate && input.allowDuplicate !== true) {
    return { created: false as const, duplicate, message: "That prompt already exists." };
  }
  const id = `hubc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const row = await store().createContent({
    id,
    sourceKey: id,
    kind,
    category,
    formatId: input.formatId ? String(input.formatId) : kind === "devotional" ? "devotional" : null,
    title: String(input.title ?? "").slice(0, 160),
    prompt: prompt.slice(0, 2000),
    bodyJson: JSON.stringify(input.body ?? {}),
    audience,
    status: audience === "intimacy" && status === "published" ? "restricted" : status,
    publishAt: input.publishAt ? String(input.publishAt) : null,
    createdBy: editorId,
    updatedBy: editorId,
  });
  return { created: true as const, item: editorFromStored(row) };
}

async function materializeLibraryItem(sourceKey: string, editorId: string) {
  const existing = await store().getContent(sourceKey);
  if (existing) return existing;
  const record = builtInById(sourceKey);
  if (!record) return null;
  return store().createContent({
    id: sourceKey,
    sourceKey,
    kind: record.kind,
    category: record.category,
    formatId: record.formatId,
    title: record.title,
    prompt: record.prompt,
    bodyJson: JSON.stringify({ ...record.body, choices: record.choices, squares: record.squares }),
    audience: record.audience,
    status: record.status,
    publishAt: null,
    createdBy: editorId,
    updatedBy: editorId,
  });
}

export async function updateEditorContent(editorId: string, sourceKey: string, input: Record<string, unknown>) {
  const current = (await store().getContent(sourceKey)) ?? (await materializeLibraryItem(sourceKey, editorId));
  if (!current) throw new Error("That item is not in the library.");
  const nextStatus = input.status !== undefined ? String(input.status) : current.status;
  const nextCategory = input.category !== undefined ? String(input.category) : current.category;
  const nextKind = input.kind !== undefined ? String(input.kind) : current.kind;
  const nextAudience = nextCategory === "intimacy" || nextKind === "intimacy" ? "intimacy" : current.audience;
  if (intimacyLocked({ category: nextCategory, audience: nextAudience, kind: nextKind, status: nextStatus })) {
    throw new Error("Intimacy Corner stays unpublished until it is approved.");
  }
  const nextPublishAt = input.publishAt !== undefined ? (input.publishAt ? String(input.publishAt) : null) : current.publishAt;
  const publishingDevotion =
    nextKind === "devotional" &&
    (nextStatus === "published" || (nextStatus === "reviewed" && Boolean(nextPublishAt)));
  if (publishingDevotion && !(await devotionReviewReady(current.sourceKey))) {
    throw new Error("A marriage devotional needs scripture, writing, prayer, and pastoral review before it can be published.");
  }
  const nextPrompt = input.prompt !== undefined ? String(input.prompt).trim() : current.prompt;
  if (!nextPrompt) throw new Error("Write a prompt.");
  const stored = await store().listContent();
  const duplicate = duplicateOf(nextPrompt, current.sourceKey, stored);
  if (duplicate && input.allowDuplicate !== true && normalizePrompt(nextPrompt) !== normalizePrompt(current.prompt)) {
    return { updated: false as const, duplicate, message: "That prompt already exists." };
  }
  const revision = {
    id: store().newRevisionId(),
    contentId: current.id,
    revision: current.revision,
    prompt: current.prompt,
    status: current.status,
    bodyJson: current.bodyJson,
    editedBy: editorId,
    createdAt: new Date().toISOString(),
  };
  const row = await store().updateContent(
    current.id,
    {
      kind: nextKind,
      category: nextCategory,
      formatId: input.formatId !== undefined ? (input.formatId ? String(input.formatId) : null) : current.formatId,
      title: input.title !== undefined ? String(input.title).slice(0, 160) : current.title,
      prompt: nextPrompt.slice(0, 2000),
      bodyJson: input.body !== undefined ? JSON.stringify(input.body) : current.bodyJson,
      audience: nextAudience,
      status: nextStatus,
      publishAt: nextPublishAt,
      revision: current.revision + 1,
      updatedBy: editorId,
    },
    revision,
  );
  if (!row) throw new Error("That item is not in the library.");
  return { updated: true as const, item: editorFromStored(row) };
}

export async function bulkImportContent(editorId: string, rows: unknown) {
  if (!Array.isArray(rows)) throw new Error("Import a list of items.");
  const limited = rows.slice(0, 200);
  let created = 0;
  let skipped = 0;
  const duplicates: string[] = [];
  for (const row of limited) {
    if (!row || typeof row !== "object") {
      skipped += 1;
      continue;
    }
    const result = await createEditorContent(editorId, { ...(row as Record<string, unknown>), status: "draft" });
    if (result.created) created += 1;
    else {
      skipped += 1;
      if (result.duplicate) duplicates.push(result.duplicate);
    }
  }
  return { created, skipped, duplicates };
}

export async function contentRevisions(sourceKey: string) {
  const row = await store().getContent(sourceKey);
  if (!row) return [];
  return store().listRevisions(row.id);
}

export function previewContent(item: EditorContent) {
  return {
    title: item.title,
    prompt: item.prompt,
    kind: item.kind,
    category: item.category,
    formatId: item.formatId,
    status: item.status,
    choices: item.body.choices ?? null,
    squares: item.body.squares ?? null,
    scripture: item.body.scripture ?? null,
  };
}

export async function playablePool(formatId: string, now = new Date()) {
  const rows = await store().listContent();
  const overrides = new Map(rows.map((row) => [row.sourceKey, recordFromStored(row)]));
  const merged = new Map<string, LibraryRecord>();
  for (const item of builtInLibrary().filter((record) => record.formatId === formatId)) {
    const override = overrides.get(item.id);
    const chosen = override ? { ...override, id: item.id } : item;
    if (isPlayable(chosen, now)) merged.set(item.id, chosen);
  }
  for (const [key, override] of overrides) {
    if (merged.has(key) || override.formatId !== formatId) continue;
    if (isPlayable({ ...override, id: key }, now)) merged.set(key, { ...override, id: key });
  }
  return [...merged.values()];
}

export async function contentLookup(sessionIds: string[], now = new Date()) {
  const rows = await store().listContent();
  const overrides = new Map(rows.map((row) => [row.sourceKey, recordFromStored(row)]));
  return (id: string): GameContentItem | null => {
    const stored = overrides.get(id);
    const record = stored ? { ...stored, id } : builtInById(id);
    if (!record) return null;
    if (!INTIMACY_CORNER_ENABLED && (record.audience === "intimacy" || record.category === "intimacy" || record.status === "restricted")) {
      return null;
    }
    if (record.status === "archived" || record.status === "draft") {
      return sessionIds.includes(id) ? record : null;
    }
    if (!isPlayable(record, now) && !sessionIds.includes(id)) return null;
    return record;
  };
}

export async function publishedDevotionals(now = new Date()) {
  const pool = await playablePool("devotional", now);
  return pool.filter((record) => record.kind === "devotional");
}

export function editorFormats() {
  return GAME_FORMATS.map((format) => ({
    id: format.id,
    title: format.title,
    category: format.category,
    live: format.live,
  }));
}
