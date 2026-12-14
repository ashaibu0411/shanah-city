import { prisma } from "@/lib/db";
import type {
  DailyAssignment,
  DailyCompletion,
  DailyFavorite,
  DailyReminder,
  DevotionRead,
  IntimacyConsentRow,
  StoredContent,
  StoredRevision,
} from "@/lib/stores/couple-hub-content-json";

type Row = Record<string, unknown>;

function model(name: string) {
  return (prisma as unknown as Record<string, {
    findMany: (args?: unknown) => Promise<Row[]>;
    findUnique: (args: unknown) => Promise<Row | null>;
    findFirst: (args: unknown) => Promise<Row | null>;
    create: (args: unknown) => Promise<Row>;
    update: (args: unknown) => Promise<Row>;
    upsert: (args: unknown) => Promise<Row>;
  }>)[name];
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : new Date().toISOString();
}

function mapContent(row: Row): StoredContent {
  return {
    id: String(row.id),
    sourceKey: String(row.sourceKey),
    kind: String(row.kind),
    category: String(row.category),
    formatId: row.formatId ? String(row.formatId) : null,
    title: String(row.title ?? ""),
    prompt: String(row.prompt ?? ""),
    bodyJson: String(row.bodyJson ?? "{}"),
    audience: String(row.audience ?? "couple"),
    status: String(row.status ?? "draft"),
    publishAt: row.publishAt ? iso(row.publishAt) : null,
    revision: Number(row.revision ?? 1),
    createdBy: row.createdBy ? String(row.createdBy) : null,
    updatedBy: row.updatedBy ? String(row.updatedBy) : null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export async function listContent() {
  const rows = await model("coupleHubContent").findMany({ orderBy: { updatedAt: "desc" } });
  return rows.map(mapContent);
}

export async function getContent(id: string) {
  const row =
    (await model("coupleHubContent").findUnique({ where: { id } })) ??
    (await model("coupleHubContent").findUnique({ where: { sourceKey: id } }));
  return row ? mapContent(row) : null;
}

export async function createContent(input: Omit<StoredContent, "id" | "revision" | "createdAt" | "updatedAt"> & { id?: string }) {
  const id = input.id ?? `hubc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const row = await model("coupleHubContent").create({
    data: {
      id,
      sourceKey: input.sourceKey || id,
      kind: input.kind,
      category: input.category,
      formatId: input.formatId,
      title: input.title,
      prompt: input.prompt,
      bodyJson: input.bodyJson,
      audience: input.audience,
      status: input.status,
      publishAt: input.publishAt ? new Date(input.publishAt) : null,
      revision: 1,
      createdBy: input.createdBy,
      updatedBy: input.updatedBy,
    },
  });
  return mapContent(row);
}

export async function updateContent(id: string, patch: Partial<StoredContent>, revision: StoredRevision) {
  const current = await getContent(id);
  if (!current) return null;
  await model("coupleHubContentRevision").create({
    data: {
      id: revision.id,
      contentId: current.id,
      revision: revision.revision,
      prompt: revision.prompt,
      status: revision.status,
      bodyJson: revision.bodyJson,
      editedBy: revision.editedBy,
    },
  });
  const row = await model("coupleHubContent").update({
    where: { id: current.id },
    data: {
      kind: patch.kind,
      category: patch.category,
      formatId: patch.formatId,
      title: patch.title,
      prompt: patch.prompt,
      bodyJson: patch.bodyJson,
      audience: patch.audience,
      status: patch.status,
      publishAt: patch.publishAt === undefined ? undefined : patch.publishAt ? new Date(patch.publishAt) : null,
      revision: patch.revision,
      updatedBy: patch.updatedBy,
    },
  });
  return mapContent(row);
}

export async function listRevisions(contentId: string) {
  const rows = await model("coupleHubContentRevision").findMany({
    where: { contentId },
    orderBy: { revision: "desc" },
  });
  return rows.map((row) => ({
    id: String(row.id),
    contentId: String(row.contentId),
    revision: Number(row.revision),
    prompt: String(row.prompt),
    status: String(row.status),
    bodyJson: String(row.bodyJson ?? "{}"),
    editedBy: row.editedBy ? String(row.editedBy) : null,
    createdAt: iso(row.createdAt),
  }));
}

export async function addRevision(revision: StoredRevision) {
  const row = await model("coupleHubContentRevision").create({ data: revision });
  return {
    ...revision,
    createdAt: iso(row.createdAt),
  };
}

export async function getAssignment(coupleLinkId: string, dateKey: string) {
  const row = await model("coupleDailyAssignment").findFirst({ where: { coupleLinkId, dateKey } });
  if (!row) return null;
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    dateKey: String(row.dateKey),
    contentId: String(row.contentId),
    createdAt: iso(row.createdAt),
  } satisfies DailyAssignment;
}

export async function listAssignments(coupleLinkId: string) {
  const rows = await model("coupleDailyAssignment").findMany({ where: { coupleLinkId } });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    dateKey: String(row.dateKey),
    contentId: String(row.contentId),
    createdAt: iso(row.createdAt),
  }));
}

export async function createAssignment(input: Omit<DailyAssignment, "id" | "createdAt">) {
  const existing = await getAssignment(input.coupleLinkId, input.dateKey);
  if (existing) return existing;
  const row = await model("coupleDailyAssignment").create({
    data: {
      id: `dayas-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      coupleLinkId: input.coupleLinkId,
      dateKey: input.dateKey,
      contentId: input.contentId,
    },
  });
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    dateKey: String(row.dateKey),
    contentId: String(row.contentId),
    createdAt: iso(row.createdAt),
  };
}

export async function listCompletions(coupleLinkId: string, dateKey?: string) {
  const rows = await model("coupleDailyCompletion").findMany({
    where: dateKey ? { coupleLinkId, dateKey } : { coupleLinkId },
  });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    dateKey: String(row.dateKey),
    userId: String(row.userId),
    completedAt: iso(row.completedAt),
  }));
}

export async function completeDaily(input: Omit<DailyCompletion, "id" | "completedAt">) {
  const existing = (await listCompletions(input.coupleLinkId, input.dateKey)).find((row) => row.userId === input.userId);
  if (existing) return existing;
  const row = await model("coupleDailyCompletion").create({
    data: {
      id: `daydone-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...input,
    },
  });
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    dateKey: String(row.dateKey),
    userId: String(row.userId),
    completedAt: iso(row.completedAt),
  };
}

export async function listFavorites(coupleLinkId: string, userId: string) {
  const rows = await model("coupleDailyFavorite").findMany({ where: { coupleLinkId, userId } });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    contentId: String(row.contentId),
    createdAt: iso(row.createdAt),
  }));
}

export async function toggleFavorite(input: Omit<DailyFavorite, "id" | "createdAt">) {
  const rows = await listFavorites(input.coupleLinkId, input.userId);
  const existing = rows.find((row) => row.contentId === input.contentId);
  if (existing) {
    await (prisma as unknown as { coupleDailyFavorite: { delete: (args: unknown) => Promise<unknown> } }).coupleDailyFavorite.delete({
      where: { id: existing.id },
    });
    return { favorite: false };
  }
  await model("coupleDailyFavorite").create({
    data: {
      id: `dayfav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...input,
    },
  });
  return { favorite: true };
}

export async function getReminder(coupleLinkId: string, userId: string) {
  const row = await model("coupleDailyReminder").findUnique({ where: { coupleLinkId_userId: { coupleLinkId, userId } } });
  if (!row) return null;
  return {
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    enabled: Boolean(row.enabled),
    updatedAt: iso(row.updatedAt),
  };
}

export async function listEnabledReminders() {
  const rows = await model("coupleDailyReminder").findMany({ where: { enabled: true } });
  return rows.map((row) => ({
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    enabled: true,
    updatedAt: iso(row.updatedAt),
  }));
}

export async function setReminder(input: DailyReminder) {
  const row = await model("coupleDailyReminder").upsert({
    where: { coupleLinkId_userId: { coupleLinkId: input.coupleLinkId, userId: input.userId } },
    create: { coupleLinkId: input.coupleLinkId, userId: input.userId, enabled: input.enabled },
    update: { enabled: input.enabled },
  });
  return {
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    enabled: Boolean(row.enabled),
    updatedAt: iso(row.updatedAt),
  };
}

export async function getConsent(coupleLinkId: string, userId: string) {
  const row = await model("coupleIntimacyConsent").findUnique({
    where: { coupleLinkId_userId: { coupleLinkId, userId } },
  });
  if (!row) return null;
  return {
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    adultConfirmed: Boolean(row.adultConfirmed),
    status: String(row.status),
    updatedAt: iso(row.updatedAt),
  } satisfies IntimacyConsentRow;
}

export async function setConsent(input: IntimacyConsentRow) {
  const row = await model("coupleIntimacyConsent").upsert({
    where: { coupleLinkId_userId: { coupleLinkId: input.coupleLinkId, userId: input.userId } },
    create: input,
    update: { adultConfirmed: input.adultConfirmed, status: input.status },
  });
  return {
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    adultConfirmed: Boolean(row.adultConfirmed),
    status: String(row.status),
    updatedAt: iso(row.updatedAt),
  };
}

export async function listDevotionReads(coupleLinkId: string) {
  const rows = await model("coupleMarriageDevotionRead").findMany({ where: { coupleLinkId } });
  return rows.map((row) => ({
    coupleLinkId: String(row.coupleLinkId),
    contentId: String(row.contentId),
    userId: String(row.userId),
    readAt: iso(row.readAt),
  }));
}

export async function markDevotionRead(input: DevotionRead) {
  const row = await model("coupleMarriageDevotionRead").upsert({
    where: {
      coupleLinkId_contentId_userId: {
        coupleLinkId: input.coupleLinkId,
        contentId: input.contentId,
        userId: input.userId,
      },
    },
    create: input,
    update: {},
  });
  return {
    coupleLinkId: String(row.coupleLinkId),
    contentId: String(row.contentId),
    userId: String(row.userId),
    readAt: iso(row.readAt),
  };
}

export function newRevisionId() {
  return `hubr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
