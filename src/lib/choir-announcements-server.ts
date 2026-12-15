import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getGroupDetail } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { canManageGroupEvents } from "@/lib/group-permissions-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import type {
  ChoirAnnouncementFeedItem,
  ChoirAnnouncementsPagePayload,
  ChoirMinistryAnnouncement,
} from "@/lib/choir-announcements-types";
import type { ChoirAnnouncementCategory } from "@/lib/choir-announcements-types";
import { useDatabase } from "@/lib/use-database";
import * as announcementsDb from "@/lib/stores/choir-announcements-db";
import * as announcementsJson from "@/lib/stores/choir-announcements-json";

function excerpt(text: string, max = 160) {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function announcementsPageHref(groupId: string, announcementId?: string) {
  const base = `/groups/${encodeURIComponent(groupId)}/announcements`;
  if (!announcementId) return base;
  return `${base}#announcement-${encodeURIComponent(announcementId)}`;
}

function normalizeCategory(value?: string): ChoirAnnouncementCategory {
  if (
    value === "urgent" ||
    value === "rehearsal" ||
    value === "service" ||
    value === "training"
  ) {
    return value;
  }
  return "general";
}

function toFeedItem(groupId: string, row: ChoirMinistryAnnouncement): ChoirAnnouncementFeedItem {
  const body = row.body.trim();
  const title = row.title.trim() || "Team update";
  return {
    id: row.id,
    title,
    authorName: row.authorName,
    excerpt: excerpt(body || title),
    body: body || title,
    createdAt: row.createdAt,
    detailHref: announcementsPageHref(groupId, row.id),
    category: normalizeCategory(row.category),
    pinned: Boolean(row.pinned),
    imagePath: row.imagePath?.trim() || undefined,
    isSample: false,
  };
}

const store = () => (useDatabase() ? announcementsDb : announcementsJson);

async function listStored(groupId: string) {
  if (useDatabase()) return announcementsDb.listChoirAnnouncementsDb(groupId);
  return announcementsJson.listChoirAnnouncementsJson(groupId);
}

export async function assertChoirAnnouncementsAccess(user: PublicMember, groupId: string) {
  if (groupId !== SHANAH_WORSHIP_GROUP_ID) {
    return null;
  }
  const group = await getGroupDetail(groupId, user.id);
  const isSiteAdmin = await canManageAsAdmin(user);
  if (!group?.isMember && !isSiteAdmin) {
    return null;
  }
  if (group?.isMember && (await isMemberTrainingRequired(user.id, group))) {
    return null;
  }
  return group;
}

export async function canManageChoirAnnouncements(user: PublicMember, groupId: string) {
  if (await canManageAsAdmin(user)) return true;
  return canManageGroupEvents(user, groupId);
}

/** Storage only — never invents sample / demo announcements. */
export async function listChoirAnnouncementFeed(
  groupId: string,
  limit?: number,
): Promise<ChoirAnnouncementFeedItem[]> {
  const stored = await listStored(groupId);
  const items = stored.map((row) => toFeedItem(groupId, row));
  return limit ? items.slice(0, limit) : items;
}

/** Alias kept for callers that already exclude samples. */
export async function listStoredChoirAnnouncementFeed(groupId: string, limit?: number) {
  return listChoirAnnouncementFeed(groupId, limit);
}

export async function buildChoirAnnouncementsPagePayload(
  user: PublicMember,
  groupId: string,
): Promise<ChoirAnnouncementsPagePayload | null> {
  const group = await assertChoirAnnouncementsAccess(user, groupId);
  if (!group) return null;

  const canManage = await canManageChoirAnnouncements(user, groupId);
  const announcements = await listChoirAnnouncementFeed(groupId);

  return {
    announcements,
    canManage,
    groupName: group.name?.trim() || "Shanah Worship",
  };
}

export async function createChoirAnnouncement(
  user: PublicMember,
  groupId: string,
  input: { title: string; body: string; category?: ChoirAnnouncementCategory; pinned?: boolean; imagePath?: string },
) {
  if (!(await canManageChoirAnnouncements(user, groupId))) {
    return { error: "Leader access required." as const };
  }

  const title = input.title.trim();
  const body = input.body.trim();
  if (!title || !body) {
    return { error: "Title and message are required." as const };
  }

  const record = useDatabase()
    ? await announcementsDb.createChoirAnnouncementDb({
        groupId,
        title,
        body,
        authorId: user.id,
        authorName: user.name,
        category: normalizeCategory(input.category),
        pinned: Boolean(input.pinned),
        imagePath: input.imagePath,
      })
    : await announcementsJson.createChoirAnnouncementJson({
        groupId,
        title,
        body,
        authorId: user.id,
        authorName: user.name,
        category: normalizeCategory(input.category),
        pinned: Boolean(input.pinned),
        imagePath: input.imagePath,
      });

  return { announcement: toFeedItem(groupId, record) };
}

export async function updateChoirAnnouncement(
  user: PublicMember,
  groupId: string,
  id: string,
  patch: Partial<Pick<ChoirMinistryAnnouncement, "pinned" | "category" | "title" | "body" | "imagePath">>,
) {
  if (!(await canManageChoirAnnouncements(user, groupId))) {
    return { error: "Leader access required." as const };
  }

  const updated = useDatabase()
    ? await announcementsDb.updateChoirAnnouncementDb(groupId, id, patch)
    : await announcementsJson.updateChoirAnnouncementJson(groupId, id, patch);
  if (!updated) return { error: "Announcement not found." as const };
  return { announcement: toFeedItem(groupId, updated) };
}

export async function setChoirAnnouncementPinned(
  user: PublicMember,
  groupId: string,
  id: string,
  pinned: boolean,
) {
  if (!(await canManageChoirAnnouncements(user, groupId))) {
    return { error: "Leader access required." as const };
  }
  const updated = useDatabase()
    ? await announcementsDb.updateChoirAnnouncementDb(groupId, id, { pinned })
    : await announcementsJson.updateChoirAnnouncementJson(groupId, id, { pinned });
  if (!updated) return { error: "Announcement not found." as const };
  return { announcement: toFeedItem(groupId, updated) };
}

export async function deleteChoirAnnouncement(user: PublicMember, groupId: string, id: string) {
  if (!(await canManageChoirAnnouncements(user, groupId))) {
    return { error: "Leader access required." as const };
  }
  const ok = useDatabase()
    ? await announcementsDb.deleteChoirAnnouncementDb(groupId, id)
    : await announcementsJson.deleteChoirAnnouncementJson(groupId, id);
  if (!ok) return { error: "Announcement not found." as const };
  return { ok: true as const };
}
