import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { CALENDAR_GROUP_TABS } from "@/lib/church-groups";
import { getGalleryUploadPermissions } from "@/lib/gallery-access-server";
import { isGroupAdmin, isGroupLeaderOrAssistant, isGroupMember } from "@/lib/group-admin-utils";
import { getGroups } from "@/lib/group-server";

export type UnavailabilityCalendarGroup = "choir" | "pastors";

function configuredWorshipGroupId() {
  return process.env.WORSHIP_GROUP_ID?.trim() || CALENDAR_GROUP_TABS.choir;
}

export function unavailabilityGroupToGroupId(group: UnavailabilityCalendarGroup) {
  return CALENDAR_GROUP_TABS[group];
}

export async function getCalendarGroup(group: UnavailabilityCalendarGroup) {
  const groupId = unavailabilityGroupToGroupId(group);
  const groups = await getGroups();
  return groups.find((entry) => entry.id === groupId) ?? null;
}

export async function canViewUnavailabilityForGroup(
  user: PublicMember | null,
  group: UnavailabilityCalendarGroup,
) {
  if (!user) return false;
  if (await canManageAsAdmin(user)) return true;
  const calendarGroup = await getCalendarGroup(group);
  return calendarGroup ? isGroupMember(calendarGroup, user.id) : false;
}

export async function canReviewUnavailabilityForGroup(
  user: PublicMember | null,
  group: UnavailabilityCalendarGroup,
) {
  if (!user) return false;
  if (await canManageAsAdmin(user)) return true;
  const calendarGroup = await getCalendarGroup(group);
  return calendarGroup ? isGroupLeaderOrAssistant(calendarGroup, user.id) : false;
}

export async function canManageGroupEvents(user: PublicMember | null, groupId: string) {
  if (!user) return false;
  const groups = await getGroups();
  const group = groups.find((entry) => entry.id === groupId);
  if (!group) return false;
  if (groupId === configuredWorshipGroupId()) {
    return isGroupLeaderOrAssistant(group, user.id);
  }
  if (await canManageAsAdmin(user)) return true;
  return isGroupLeaderOrAssistant(group, user.id);
}

export async function canManageChurchEvents(user: PublicMember | null) {
  if (!user) return false;
  if (await canManageAsAdmin(user)) return true;
  const { isSeniorPastorUser } = await import("@/lib/anedot-pastor");
  if (await isSeniorPastorUser(user.id)) return true;
  const { canUseDelegatedPermission } = await import("@/lib/delegated-permissions-server");
  return canUseDelegatedPermission(user, "events.manage");
}

export async function canViewStaffReports(user: PublicMember | null) {
  return canManageAsAdmin(user);
}

export async function canPublishMediaClips(user: PublicMember | null) {
  if (!user) return false;
  if (await canManageAsAdmin(user)) return true;
  const { canUploadGallery } = await getGalleryUploadPermissions(user);
  return canUploadGallery;
}
