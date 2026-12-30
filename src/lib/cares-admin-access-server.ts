import { isAdminGroupMember } from "@/lib/admin-access-server";
import { caresActorMayManage, caresOverseerMayView } from "@/lib/cares-admin-access";
import { isGroupAdmin, isGroupAssistantLeader } from "@/lib/group-admin-utils";
import { isPrivateCaresGroup } from "@/lib/cares-workspace";
import type { Group } from "@/lib/group-types";
import { isSeniorPastor } from "@/lib/marriage-counselor-assignment-authority";

export { caresActorMayManage, caresOverseerMayView };

/** Senior Pastor and Admin Group members may discover and administer the
 * canonical private Shanah Cares group, including when it has no members. */
export async function canOverseePrivateCaresGroup(userId: string) {
  if (await isAdminGroupMember(userId)) return true;
  return isSeniorPastor({ id: userId });
}

export async function groupViewerCanOverseeCares(
  group: Pick<Group, "id" | "category" | "visibility" | "requiresApproval" | "signupVisible" | "isSystem">,
  userId?: string,
) {
  if (!isPrivateCaresGroup(group)) return undefined;
  return Boolean(userId && await canOverseePrivateCaresGroup(userId));
}

export async function groupViewerCanAdminister(
  group: Pick<Group, "id" | "category" | "visibility" | "requiresApproval" | "signupVisible" | "isSystem" | "adminIds" | "assistantAdminIds">,
  userId?: string,
) {
  if (!userId) return false;
  if (isGroupAdmin(group, userId) || isGroupAssistantLeader(group, userId)) return true;
  if (await isAdminGroupMember(userId)) return true;
  return isPrivateCaresGroup(group) && await isSeniorPastor({ id: userId });
}
