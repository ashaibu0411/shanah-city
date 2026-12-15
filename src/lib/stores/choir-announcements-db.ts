import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import type {
  ChoirAnnouncementCategory,
  ChoirMinistryAnnouncement,
} from "@/lib/choir-announcements-types";

function normalizeCategory(value: string): ChoirAnnouncementCategory {
  if (
    value === "urgent" ||
    value === "rehearsal" ||
    value === "service" ||
    value === "training" ||
    value === "general"
  ) {
    return value;
  }
  return "general";
}

function mapRow(row: {
  id: string;
  groupId: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  category: string;
  pinned: boolean;
  imagePath: string | null;
  createdAt: Date;
}): ChoirMinistryAnnouncement {
  return {
    id: row.id,
    groupId: row.groupId,
    title: row.title,
    body: row.body,
    authorId: row.authorId,
    authorName: row.authorName,
    category: normalizeCategory(row.category),
    pinned: row.pinned,
    imagePath: row.imagePath ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listChoirAnnouncementsDb(groupId: string) {
  const rows = await prisma.choirMinistryAnnouncement.findMany({
    where: { groupId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapRow);
}

export async function createChoirAnnouncementDb(
  input: Omit<ChoirMinistryAnnouncement, "id" | "createdAt">,
) {
  const now = new Date();
  const row = await prisma.choirMinistryAnnouncement.create({
    data: {
      id: randomUUID(),
      groupId: input.groupId,
      title: input.title,
      body: input.body,
      authorId: input.authorId,
      authorName: input.authorName,
      category: input.category ?? "general",
      pinned: Boolean(input.pinned),
      imagePath: input.imagePath ?? null,
      createdAt: now,
      updatedAt: now,
    },
  });
  return mapRow(row);
}

export async function deleteChoirAnnouncementDb(groupId: string, id: string) {
  const result = await prisma.choirMinistryAnnouncement.deleteMany({
    where: { groupId, id },
  });
  return result.count > 0;
}

export async function updateChoirAnnouncementDb(
  groupId: string,
  id: string,
  patch: Partial<Pick<ChoirMinistryAnnouncement, "pinned" | "category" | "title" | "body" | "imagePath">>,
) {
  try {
    const row = await prisma.choirMinistryAnnouncement.update({
      where: { id },
      data: {
        ...(patch.title != null ? { title: patch.title } : {}),
        ...(patch.body != null ? { body: patch.body } : {}),
        ...(patch.category != null ? { category: patch.category } : {}),
        ...(patch.pinned != null ? { pinned: patch.pinned } : {}),
        ...(patch.imagePath !== undefined ? { imagePath: patch.imagePath ?? null } : {}),
        updatedAt: new Date(),
      },
    });
    if (row.groupId !== groupId) return null;
    return mapRow(row);
  } catch {
    return null;
  }
}
