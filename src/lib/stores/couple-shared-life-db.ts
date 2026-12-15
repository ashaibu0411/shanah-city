import { prisma } from "@/lib/db";
import type {
  AnniversaryReminderRow,
  DateExtraRow,
  DevotionReviewRow,
  FavoriteRow,
  GoalShareRow,
  GratitudeRow,
  LoveLanguageRow,
  MemoryMediaRow,
  MemoryRow,
} from "@/lib/stores/couple-shared-life-json";

type Model = {
  findMany: (args?: unknown) => Promise<Record<string, unknown>[]>;
  findUnique: (args: unknown) => Promise<Record<string, unknown> | null>;
  findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
  create: (args: unknown) => Promise<Record<string, unknown>>;
  update: (args: unknown) => Promise<Record<string, unknown>>;
  upsert: (args: unknown) => Promise<Record<string, unknown>>;
  deleteMany: (args: unknown) => Promise<unknown>;
  delete: (args: unknown) => Promise<unknown>;
};

function model(name: string) {
  return (prisma as unknown as Record<string, Model>)[name];
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : new Date().toISOString();
}

function mapMemory(row: Record<string, unknown>): MemoryRow {
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    createdBy: String(row.createdBy),
    updatedBy: row.updatedBy ? String(row.updatedBy) : null,
    kind: String(row.kind),
    title: String(row.title),
    caption: String(row.caption ?? ""),
    dateKey: row.dateKey ? String(row.dateKey) : null,
    location: row.location ? String(row.location) : null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export async function listMemories(coupleLinkId: string) {
  const rows = await model("coupleMemory").findMany({ where: { coupleLinkId }, orderBy: { dateKey: "desc" } });
  return rows.map(mapMemory);
}

export async function createMemory(input: Omit<MemoryRow, "id" | "createdAt" | "updatedAt" | "updatedBy">) {
  const row = await model("coupleMemory").create({
    data: { id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...input, updatedBy: null },
  });
  return mapMemory(row);
}

export async function updateMemory(id: string, coupleLinkId: string, patch: Partial<MemoryRow>, updatedBy: string) {
  const current = await model("coupleMemory").findFirst({ where: { id, coupleLinkId } });
  if (!current) return null;
  const row = await model("coupleMemory").update({
    where: { id },
    data: { ...patch, id: undefined, coupleLinkId: undefined, updatedBy },
  });
  return mapMemory(row);
}

export async function deleteMemory(id: string, coupleLinkId: string) {
  await model("coupleMemoryMedia").deleteMany({ where: { memoryId: id, coupleLinkId } });
  await model("coupleMemoryFavorite").deleteMany({ where: { memoryId: id, coupleLinkId } });
  await model("coupleAnniversaryReminder").deleteMany({ where: { memoryId: id, coupleLinkId } });
  await model("coupleMemory").deleteMany({ where: { id, coupleLinkId } });
}

export async function saveMedia(input: Omit<MemoryMediaRow, "id">) {
  const row = await model("coupleMemoryMedia").create({
    data: { id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...input },
  });
  return {
    id: String(row.id),
    memoryId: String(row.memoryId),
    coupleLinkId: String(row.coupleLinkId),
    contentType: String(row.contentType),
    dataBase64: String(row.dataBase64),
  };
}

export async function listMedia(memoryId: string) {
  const rows = await model("coupleMemoryMedia").findMany({ where: { memoryId }, select: { id: true, memoryId: true, coupleLinkId: true, contentType: true } });
  return rows.map((row) => ({
    id: String(row.id),
    memoryId: String(row.memoryId),
    coupleLinkId: String(row.coupleLinkId),
    contentType: String(row.contentType),
  }));
}

export async function readMedia(id: string, coupleLinkId: string) {
  const row = await model("coupleMemoryMedia").findFirst({ where: { id, coupleLinkId } });
  if (!row) return null;
  return {
    id: String(row.id),
    memoryId: String(row.memoryId),
    coupleLinkId: String(row.coupleLinkId),
    contentType: String(row.contentType),
    dataBase64: String(row.dataBase64),
  };
}

export async function listFavorites(coupleLinkId: string, userId: string) {
  const rows = await model("coupleMemoryFavorite").findMany({ where: { coupleLinkId, userId } });
  return rows.map((row) => ({
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    memoryId: String(row.memoryId),
    createdAt: iso(row.createdAt),
  }));
}

export async function toggleFavorite(input: Omit<FavoriteRow, "createdAt">) {
  const existing = await model("coupleMemoryFavorite").findUnique({
    where: { coupleLinkId_userId_memoryId: input },
  });
  if (existing) {
    await model("coupleMemoryFavorite").delete({ where: { coupleLinkId_userId_memoryId: input } });
    return false;
  }
  await model("coupleMemoryFavorite").create({ data: input });
  return true;
}

export async function getReminder(coupleLinkId: string, userId: string, memoryId: string) {
  const row = await model("coupleAnniversaryReminder").findUnique({
    where: { coupleLinkId_userId_memoryId: { coupleLinkId, userId, memoryId } },
  });
  if (!row) return null;
  return {
    coupleLinkId,
    userId,
    memoryId,
    enabled: Boolean(row.enabled),
    updatedAt: iso(row.updatedAt),
  };
}

export async function listEnabledReminders() {
  const rows = await model("coupleAnniversaryReminder").findMany({ where: { enabled: true } });
  return rows.map((row) => ({
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    memoryId: String(row.memoryId),
    enabled: true,
    updatedAt: iso(row.updatedAt),
  }));
}

export async function setReminder(input: AnniversaryReminderRow) {
  const row = await model("coupleAnniversaryReminder").upsert({
    where: { coupleLinkId_userId_memoryId: { coupleLinkId: input.coupleLinkId, userId: input.userId, memoryId: input.memoryId } },
    create: input,
    update: { enabled: input.enabled },
  });
  return { ...input, updatedAt: iso(row.updatedAt) };
}

export async function listGratitude(coupleLinkId: string) {
  const rows = await model("coupleGratitudeEntry").findMany({ where: { coupleLinkId }, orderBy: { createdAt: "desc" } });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    body: String(row.body),
    dateKey: String(row.dateKey),
    privacy: String(row.privacy),
    createdAt: iso(row.createdAt),
  }));
}

export async function createGratitude(input: Omit<GratitudeRow, "id" | "createdAt">) {
  const row = await model("coupleGratitudeEntry").create({
    data: { id: `grat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...input },
  });
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    body: String(row.body),
    dateKey: String(row.dateKey),
    privacy: String(row.privacy),
    createdAt: iso(row.createdAt),
  };
}

export async function updateGratitude(id: string, coupleLinkId: string, userId: string, patch: { body: string; privacy: string }) {
  const existing = await model("coupleGratitudeEntry").findFirst({ where: { id, coupleLinkId, userId } });
  if (!existing) return null;
  const becameShared = String(existing.privacy) !== "shared" && patch.privacy === "shared";
  const row = await model("coupleGratitudeEntry").update({ where: { id }, data: { body: patch.body, privacy: patch.privacy } });
  return {
    becameShared,
    row: {
      id: String(row.id),
      coupleLinkId: String(row.coupleLinkId),
      userId: String(row.userId),
      body: String(row.body),
      dateKey: String(row.dateKey),
      privacy: String(row.privacy),
      createdAt: iso(row.createdAt),
    },
  };
}

export async function deleteGratitude(id: string, coupleLinkId: string, userId: string) {
  await model("coupleGratitudeEntry").deleteMany({ where: { id, coupleLinkId, userId } });
}

export async function getLoveLanguage(coupleLinkId: string, userId: string) {
  const row = await model("coupleLoveLanguageProfile").findUnique({
    where: { coupleLinkId_userId: { coupleLinkId, userId } },
  });
  if (!row) return null;
  return {
    coupleLinkId,
    userId,
    words: String(row.words ?? ""),
    shareWithSpouse: Boolean(row.shareWithSpouse),
    updatedAt: iso(row.updatedAt),
  };
}

export async function saveLoveLanguage(input: LoveLanguageRow) {
  const row = await model("coupleLoveLanguageProfile").upsert({
    where: { coupleLinkId_userId: { coupleLinkId: input.coupleLinkId, userId: input.userId } },
    create: input,
    update: { words: input.words, shareWithSpouse: input.shareWithSpouse },
  });
  return { ...input, updatedAt: iso(row.updatedAt) };
}

export async function listReminderGoalShares() {
  const rows = await model("coupleGoalShare").findMany({ where: { reminder: true, visibility: "shared" } });
  return rows.map(mapGoal);
}

export async function getGoalShare(goalId: string) {
  const row = await model("coupleGoalShare").findUnique({ where: { goalId } });
  return row ? mapGoal(row) : null;
}

export async function listGoalShares(goalIds: string[]) {
  if (goalIds.length === 0) return [];
  const rows = await model("coupleGoalShare").findMany({ where: { goalId: { in: goalIds } } });
  return rows.map(mapGoal);
}

function mapGoal(row: Record<string, unknown>): GoalShareRow {
  return {
    goalId: String(row.goalId),
    visibility: String(row.visibility),
    requestedBy: row.requestedBy ? String(row.requestedBy) : null,
    consentedBy: row.consentedBy ? String(row.consentedBy) : null,
    notes: String(row.notes ?? ""),
    reminder: Boolean(row.reminder),
    completedAt: row.completedAt ? iso(row.completedAt) : null,
    updatedAt: iso(row.updatedAt),
  };
}

export async function saveGoalShare(input: GoalShareRow) {
  const row = await model("coupleGoalShare").upsert({
    where: { goalId: input.goalId },
    create: { ...input, completedAt: input.completedAt ? new Date(input.completedAt) : null },
    update: {
      visibility: input.visibility,
      requestedBy: input.requestedBy,
      consentedBy: input.consentedBy,
      notes: input.notes,
      reminder: input.reminder,
      completedAt: input.completedAt ? new Date(input.completedAt) : null,
    },
  });
  return mapGoal(row);
}

export async function getDateExtra(planId: string) {
  const row = await model("coupleDatePlanExtra").findUnique({ where: { planId } });
  if (!row) return null;
  return {
    planId,
    notes: String(row.notes ?? ""),
    favorite: Boolean(row.favorite),
    memoryId: row.memoryId ? String(row.memoryId) : null,
    contentId: row.contentId ? String(row.contentId) : null,
  };
}

export async function saveDateExtra(input: DateExtraRow) {
  const row = await model("coupleDatePlanExtra").upsert({
    where: { planId: input.planId },
    create: input,
    update: input,
  });
  return {
    planId: String(row.planId),
    notes: String(row.notes ?? ""),
    favorite: Boolean(row.favorite),
    memoryId: row.memoryId ? String(row.memoryId) : null,
    contentId: row.contentId ? String(row.contentId) : null,
  };
}

export async function getDevotionReview(contentId: string) {
  const row = await model("coupleDevotionReview").findUnique({ where: { contentId } });
  if (!row) return null;
  return mapReview(row);
}

export async function saveDevotionReview(input: DevotionReviewRow) {
  const row = await model("coupleDevotionReview").upsert({
    where: { contentId: input.contentId },
    create: input,
    update: input,
  });
  return mapReview(row);
}

function mapReview(row: Record<string, unknown>): DevotionReviewRow {
  return {
    contentId: String(row.contentId),
    scriptureOk: Boolean(row.scriptureOk),
    writingOk: Boolean(row.writingOk),
    prayerOk: Boolean(row.prayerOk),
    pastoralOk: Boolean(row.pastoralOk),
    notes: String(row.notes ?? ""),
    reviewerId: row.reviewerId ? String(row.reviewerId) : null,
    updatedAt: iso(row.updatedAt),
  };
}
