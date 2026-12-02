import { prisma } from "@/lib/db";
import { deliverMiracleWallSubmissionNotifications } from "@/lib/miracle-wall-notify-server";
import {
  miracleWallDisplayName,
  parseMiracleWallModerationStatus,
  parseMiracleWallVisibility,
  type MiracleWallAdminRecord,
  type MiracleWallMineRecord,
  type MiracleWallModerationStatus,
  type MiracleWallPublicRecord,
  type MiracleWallVisibility,
} from "@/lib/miracle-wall-types";

function requestId() {
  return `mwall-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function reactionId() {
  return `mwpr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toPublicRecord(
  row: {
    id: string;
    body: string;
    visibility: string;
    submitterName: string | null;
    prayingCount: number;
    isAnswered: boolean;
    answeredAt: Date | null;
    testimony: string | null;
    createdAt: Date;
  },
  viewerIsPraying: boolean,
): MiracleWallPublicRecord {
  const visibility = parseMiracleWallVisibility(row.visibility) ?? "anonymous";
  return {
    id: row.id,
    body: row.body,
    visibility,
    displayName: miracleWallDisplayName({ visibility, submitterName: row.submitterName }),
    prayingCount: row.prayingCount,
    isAnswered: row.isAnswered,
    answeredAt: row.answeredAt?.toISOString() ?? null,
    testimony: row.testimony,
    createdAt: row.createdAt.toISOString(),
    viewerIsPraying,
  };
}

function toMineRecord(row: {
  id: string;
  body: string;
  visibility: string;
  moderationStatus: string;
  prayingCount: number;
  isAnswered: boolean;
  answeredAt: Date | null;
  answeredNote: string | null;
  testimony: string | null;
  createdAt: Date;
  updatedAt: Date;
}): MiracleWallMineRecord {
  return {
    id: row.id,
    body: row.body,
    visibility: parseMiracleWallVisibility(row.visibility) ?? "anonymous",
    moderationStatus:
      parseMiracleWallModerationStatus(row.moderationStatus) ?? "pending",
    prayingCount: row.prayingCount,
    isAnswered: row.isAnswered,
    answeredAt: row.answeredAt?.toISOString() ?? null,
    answeredNote: row.answeredNote,
    testimony: row.testimony,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAdminRecord(row: {
  id: string;
  body: string;
  visibility: string;
  moderationStatus: string;
  submitterUserId: string | null;
  submitterName: string | null;
  submitterEmail: string | null;
  prayingCount: number;
  isAnswered: boolean;
  answeredAt: Date | null;
  answeredNote: string | null;
  testimony: string | null;
  moderatedAt: Date | null;
  moderatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}): MiracleWallAdminRecord {
  return {
    ...toMineRecord(row),
    submitterUserId: row.submitterUserId,
    submitterName: row.submitterName,
    submitterEmail: row.submitterEmail,
    moderatedAt: row.moderatedAt?.toISOString() ?? null,
    moderatedByName: row.moderatedByName,
  };
}

export async function listPublicMiracleWallRequests(viewerUserId?: string | null) {
  const rows = await prisma.miracleWallRequest.findMany({
    where: {
      moderationStatus: "approved",
      visibility: { in: ["public", "anonymous"] },
    },
    orderBy: [{ isAnswered: "asc" }, { createdAt: "desc" }],
    take: 200,
  });

  let prayingSet = new Set<string>();
  if (viewerUserId && rows.length > 0) {
    const reactions = await prisma.miracleWallPrayingReaction.findMany({
      where: {
        userId: viewerUserId,
        requestId: { in: rows.map((r) => r.id) },
      },
      select: { requestId: true },
    });
    prayingSet = new Set(reactions.map((r) => r.requestId));
  }

  return rows.map((row) => toPublicRecord(row, prayingSet.has(row.id)));
}

export async function listAnsweredTestimonies() {
  const rows = await prisma.miracleWallRequest.findMany({
    where: {
      moderationStatus: "approved",
      isAnswered: true,
      testimony: { not: null },
      visibility: { in: ["public", "anonymous"] },
    },
    orderBy: { answeredAt: "desc" },
    take: 50,
  });
  return rows.map((row) => toPublicRecord(row, false));
}

export async function submitMiracleWallRequest(input: {
  body: string;
  visibility: MiracleWallVisibility;
  submitterUserId?: string | null;
  submitterName?: string | null;
  submitterEmail?: string | null;
  campusId?: string;
  kind?: "prayer" | "testimony";
}) {
  const body = input.body.trim();
  if (!body) throw new Error("Write your prayer request.");
  if (body.length > 4000) throw new Error("Keep your request under 4,000 characters.");

  const id = requestId();
  const now = new Date();
  const record = await prisma.miracleWallRequest.create({
    data: {
      id,
      body,
      visibility: input.visibility,
      testimony: input.kind === "testimony" ? body : null,
      isAnswered: input.kind === "testimony",
      answeredAt: input.kind === "testimony" ? now : null,
      moderationStatus: "pending",
      submitterUserId: input.submitterUserId ?? null,
      submitterName: input.submitterName?.trim() || null,
      submitterEmail: input.submitterEmail?.trim() || null,
      campusId: input.campusId?.trim() || "main",
      updatedAt: now,
    },
  });

  const notify = await deliverMiracleWallSubmissionNotifications(id);
  if (notify) {
    await prisma.miracleWallRequest.update({
      where: { id },
      data: {
        notifyAdminStatus: notify.adminEmailStatus,
        notifyAckStatus: notify.ackEmailStatus,
      },
    });
  }

  return toMineRecord(record);
}

export async function listMyMiracleWallRequests(userId: string) {
  const rows = await prisma.miracleWallRequest.findMany({
    where: { submitterUserId: userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return rows.map(toMineRecord);
}

export async function toggleMiracleWallPraying(requestId: string, userId: string) {
  const request = await prisma.miracleWallRequest.findUnique({ where: { id: requestId } });
  if (!request || request.moderationStatus !== "approved") {
    throw new Error("This prayer is not available.");
  }
  if (request.visibility === "confidential") {
    throw new Error("This prayer is confidential.");
  }

  const existing = await prisma.miracleWallPrayingReaction.findUnique({
    where: { requestId_userId: { requestId, userId } },
  });

  if (existing) {
    await prisma.$transaction([
      prisma.miracleWallPrayingReaction.delete({ where: { id: existing.id } }),
      prisma.miracleWallRequest.update({
        where: { id: requestId },
        data: { prayingCount: { decrement: 1 }, updatedAt: new Date() },
      }),
    ]);
    return { praying: false, prayingCount: Math.max(0, request.prayingCount - 1) };
  }

  await prisma.$transaction([
    prisma.miracleWallPrayingReaction.create({
      data: { id: reactionId(), requestId, userId },
    }),
    prisma.miracleWallRequest.update({
      where: { id: requestId },
      data: { prayingCount: { increment: 1 }, updatedAt: new Date() },
    }),
  ]);
  return { praying: true, prayingCount: request.prayingCount + 1 };
}

export async function listAdminMiracleWallRequests(filters?: {
  moderationStatus?: MiracleWallModerationStatus;
  q?: string;
}) {
  const where: {
    moderationStatus?: string;
    OR?: { body: { contains: string; mode: "insensitive" } }[];
  } = {};
  if (filters?.moderationStatus) where.moderationStatus = filters.moderationStatus;
  const q = filters?.q?.trim();
  if (q) {
    where.OR = [{ body: { contains: q, mode: "insensitive" } }];
  }

  const rows = await prisma.miracleWallRequest.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return rows.map(toAdminRecord);
}

export async function moderateMiracleWallRequest(
  id: string,
  input: {
    moderationStatus: MiracleWallModerationStatus;
    moderatorId: string;
    moderatorName: string;
  },
) {
  const record = await prisma.miracleWallRequest.update({
    where: { id },
    data: {
      moderationStatus: input.moderationStatus,
      moderatedAt: new Date(),
      moderatedById: input.moderatorId,
      moderatedByName: input.moderatorName,
      updatedAt: new Date(),
    },
  });
  return toAdminRecord(record);
}

export async function updateMiracleWallAnswered(
  id: string,
  input: {
    isAnswered: boolean;
    answeredNote?: string | null;
    testimony?: string | null;
    actorUserId?: string | null;
  },
) {
  const existing = await prisma.miracleWallRequest.findUnique({ where: { id } });
  if (!existing) return null;

  if (input.actorUserId) {
    if (!existing.submitterUserId || input.actorUserId !== existing.submitterUserId) {
      throw new Error("Only the submitter can update this request.");
    }
  }

  const record = await prisma.miracleWallRequest.update({
    where: { id },
    data: {
      isAnswered: input.isAnswered,
      answeredAt: input.isAnswered ? new Date() : null,
      answeredNote: input.answeredNote !== undefined ? input.answeredNote : existing.answeredNote,
      testimony: input.testimony !== undefined ? input.testimony : existing.testimony,
      updatedAt: new Date(),
    },
  });
  return toAdminRecord(record);
}

export async function adminUpdateMiracleWallAnswered(
  id: string,
  input: {
    isAnswered: boolean;
    answeredNote?: string | null;
    testimony?: string | null;
  },
) {
  const existing = await prisma.miracleWallRequest.findUnique({ where: { id } });
  if (!existing) return null;

  const record = await prisma.miracleWallRequest.update({
    where: { id },
    data: {
      isAnswered: input.isAnswered,
      answeredAt: input.isAnswered ? new Date() : null,
      answeredNote: input.answeredNote !== undefined ? input.answeredNote : existing.answeredNote,
      testimony: input.testimony !== undefined ? input.testimony : existing.testimony,
      updatedAt: new Date(),
    },
  });
  return toAdminRecord(record);
}