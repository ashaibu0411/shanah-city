import { prisma } from "@/lib/db";
import type {
  StoryApprovalRow,
  StoryCommentRow,
  StoryMediaRow,
  StoryOptInRow,
  StoryProfileRow,
  StoryReactionRow,
  StoryReportRow,
  StorySpotlightRow,
} from "@/lib/stores/couple-stories-json";

type Model = {
  findMany: (args?: unknown) => Promise<Record<string, unknown>[]>;
  findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
  create: (args: unknown) => Promise<Record<string, unknown>>;
  update: (args: unknown) => Promise<Record<string, unknown>>;
  deleteMany: (args: unknown) => Promise<unknown>;
};

function model(name: string) {
  return (prisma as unknown as Record<string, Model>)[name];
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

function profile(row: Record<string, unknown>): StoryProfileRow {
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    status: String(row.status),
    version: Number(row.version),
    draftJson: String(row.draftJson),
    liveJson: String(row.liveJson ?? ""),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
    publishedAt: iso(row.publishedAt),
  };
}

export async function listStoryProfiles() {
  return (await model("coupleStoryProfile").findMany()).map(profile);
}

export async function getStoryProfileByLink(coupleLinkId: string) {
  const row = await model("coupleStoryProfile").findFirst({ where: { coupleLinkId } });
  return row ? profile(row) : null;
}

export async function getStoryProfile(id: string) {
  const row = await model("coupleStoryProfile").findFirst({ where: { id } });
  return row ? profile(row) : null;
}

export async function saveStoryProfile(row: StoryProfileRow) {
  const data = {
    status: row.status,
    version: row.version,
    draftJson: row.draftJson,
    liveJson: row.liveJson,
    updatedAt: new Date(row.updatedAt),
    publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
  };
  const existing = await model("coupleStoryProfile").findFirst({ where: { id: row.id } });
  const saved = existing
    ? await model("coupleStoryProfile").update({ where: { id: row.id }, data })
    : await model("coupleStoryProfile").create({ data: { id: row.id, coupleLinkId: row.coupleLinkId, ...data } });
  return profile(saved);
}

export async function listStoryApprovals(profileId: string, version: number) {
  const rows = await model("coupleStoryApproval").findMany({ where: { profileId, version } });
  return rows.map((row) => ({
    id: String(row.id),
    profileId: String(row.profileId),
    version: Number(row.version),
    userId: String(row.userId),
    approvedAt: iso(row.approvedAt) ?? new Date().toISOString(),
  })) satisfies StoryApprovalRow[];
}

export async function saveStoryApproval(row: StoryApprovalRow) {
  const existing = await model("coupleStoryApproval").findFirst({ where: { profileId: row.profileId, version: row.version, userId: row.userId } });
  if (existing) return { ...row, id: String(existing.id) };
  const saved = await model("coupleStoryApproval").create({
    data: { id: row.id, profileId: row.profileId, version: row.version, userId: row.userId, approvedAt: new Date(row.approvedAt) },
  });
  return { ...row, id: String(saved.id) };
}

function media(row: Record<string, unknown>): StoryMediaRow {
  return {
    id: String(row.id),
    profileId: String(row.profileId),
    ownerUserId: String(row.ownerUserId),
    album: String(row.album),
    caption: String(row.caption ?? ""),
    alt: String(row.alt ?? ""),
    takenOn: row.takenOn ? String(row.takenOn) : null,
    sortOrder: Number(row.sortOrder ?? 0),
    contentType: String(row.contentType),
    dataBase64: String(row.dataBase64),
    byteSize: Number(row.byteSize),
    peopleConsent: Boolean(row.peopleConsent),
    removed: Boolean(row.removed),
    createdAt: iso(row.createdAt) ?? new Date().toISOString(),
  };
}

export async function listStoryMedia(profileId: string) {
  const rows = await model("coupleStoryMedia").findMany({ where: { profileId, removed: false }, orderBy: { sortOrder: "asc" } });
  return rows.map(media);
}

export async function getStoryMedia(id: string) {
  const row = await model("coupleStoryMedia").findFirst({ where: { id, removed: false } });
  return row ? media(row) : null;
}

export async function saveStoryMedia(row: StoryMediaRow) {
  const saved = await model("coupleStoryMedia").create({
    data: {
      ...row,
      takenOn: row.takenOn,
      createdAt: new Date(row.createdAt),
    },
  });
  return media(saved);
}

export async function updateStoryMedia(id: string, patch: Partial<StoryMediaRow>) {
  const saved = await model("coupleStoryMedia").update({ where: { id }, data: patch });
  return media(saved);
}

export async function listStoryComments(profileId: string) {
  const rows = await model("coupleStoryComment").findMany({ where: { profileId }, orderBy: { createdAt: "asc" } });
  return rows.map((row) => ({
    id: String(row.id),
    profileId: String(row.profileId),
    userId: String(row.userId),
    body: String(row.body),
    status: String(row.status),
    createdAt: iso(row.createdAt) ?? new Date().toISOString(),
  })) satisfies StoryCommentRow[];
}

export async function saveStoryComment(row: StoryCommentRow) {
  const saved = await model("coupleStoryComment").create({ data: { ...row, createdAt: new Date(row.createdAt) } });
  return { ...row, id: String(saved.id) };
}

export async function updateStoryComment(id: string, status: string) {
  const saved = await model("coupleStoryComment").update({ where: { id }, data: { status } });
  return {
    id: String(saved.id),
    profileId: String(saved.profileId),
    userId: String(saved.userId),
    body: String(saved.body),
    status: String(saved.status),
    createdAt: iso(saved.createdAt) ?? new Date().toISOString(),
  };
}

export async function listStoryReactions(profileId: string) {
  const rows = await model("coupleStoryReaction").findMany({ where: { profileId } });
  return rows.map((row) => ({
    id: String(row.id),
    profileId,
    userId: String(row.userId),
    kind: String(row.kind),
    createdAt: iso(row.createdAt) ?? new Date().toISOString(),
  })) satisfies StoryReactionRow[];
}

export async function toggleStoryReaction(row: StoryReactionRow) {
  const existing = await model("coupleStoryReaction").findFirst({ where: { profileId: row.profileId, userId: row.userId, kind: row.kind } });
  if (existing) {
    await model("coupleStoryReaction").deleteMany({ where: { id: String(existing.id) } });
    return false;
  }
  await model("coupleStoryReaction").create({ data: { ...row, createdAt: new Date(row.createdAt) } });
  return true;
}

export async function listStoryReports() {
  const rows = await model("coupleStoryReport").findMany({ where: { status: "open" } });
  return rows.map((row) => ({
    id: String(row.id),
    targetType: String(row.targetType),
    targetId: String(row.targetId),
    userId: String(row.userId),
    reason: String(row.reason),
    status: String(row.status),
    createdAt: iso(row.createdAt) ?? new Date().toISOString(),
  })) satisfies StoryReportRow[];
}

export async function saveStoryReport(row: StoryReportRow) {
  await model("coupleStoryReport").create({ data: { ...row, createdAt: new Date(row.createdAt) } });
  return row;
}

export async function updateStoryReport(id: string, status: string) {
  const saved = await model("coupleStoryReport").update({ where: { id }, data: { status } });
  return { id, targetType: String(saved.targetType), targetId: String(saved.targetId), userId: String(saved.userId), reason: String(saved.reason), status, createdAt: iso(saved.createdAt) ?? new Date().toISOString() };
}

function spotlight(row: Record<string, unknown>): StorySpotlightRow {
  return {
    id: String(row.id),
    profileId: String(row.profileId),
    status: String(row.status),
    intro: String(row.intro ?? ""),
    testimony: String(row.testimony ?? ""),
    wisdom: String(row.wisdom ?? ""),
    publishAt: iso(row.publishAt),
    acceptedJson: String(row.acceptedJson ?? "[]"),
    createdAt: iso(row.createdAt) ?? new Date().toISOString(),
  };
}

export async function listStorySpotlights() {
  return (await model("coupleStorySpotlight").findMany()).map(spotlight);
}

export async function saveStorySpotlight(row: StorySpotlightRow) {
  const data = {
    status: row.status,
    intro: row.intro,
    testimony: row.testimony,
    wisdom: row.wisdom,
    publishAt: row.publishAt ? new Date(row.publishAt) : null,
    acceptedJson: row.acceptedJson,
  };
  const existing = await model("coupleStorySpotlight").findFirst({ where: { id: row.id } });
  const saved = existing
    ? await model("coupleStorySpotlight").update({ where: { id: row.id }, data })
    : await model("coupleStorySpotlight").create({ data: { id: row.id, profileId: row.profileId, createdAt: new Date(row.createdAt), ...data } });
  return spotlight(saved);
}

export async function listStoryOptIns(coupleLinkId: string) {
  const rows = await model("coupleStoryAnniversaryOptIn").findMany({ where: { coupleLinkId } });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId,
    userId: String(row.userId),
    shareMonthDay: Boolean(row.shareMonthDay),
    shareYear: Boolean(row.shareYear),
    shareDuration: Boolean(row.shareDuration),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
  })) satisfies StoryOptInRow[];
}

export async function saveStoryOptIn(row: StoryOptInRow) {
  const data = {
    shareMonthDay: row.shareMonthDay,
    shareYear: row.shareYear,
    shareDuration: row.shareDuration,
    updatedAt: new Date(row.updatedAt),
  };
  const existing = await model("coupleStoryAnniversaryOptIn").findFirst({ where: { coupleLinkId: row.coupleLinkId, userId: row.userId } });
  const saved = existing
    ? await model("coupleStoryAnniversaryOptIn").update({ where: { id: String(existing.id) }, data })
    : await model("coupleStoryAnniversaryOptIn").create({ data: { id: row.id, coupleLinkId: row.coupleLinkId, userId: row.userId, ...data } });
  return {
    id: String(saved.id),
    coupleLinkId: row.coupleLinkId,
    userId: row.userId,
    shareMonthDay: Boolean(saved.shareMonthDay),
    shareYear: Boolean(saved.shareYear),
    shareDuration: Boolean(saved.shareDuration),
    updatedAt: iso(saved.updatedAt) ?? row.updatedAt,
  };
}
