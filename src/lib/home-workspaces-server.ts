import type { PublicMember } from "@/lib/auth-types";
import type { Group } from "@/lib/group-types";
import { CHURCH_MINISTRY_GROUPS, LEADERS_GROUP_ID, PASTORS_GROUP_ID } from "@/lib/church-groups";
import { getGroups } from "@/lib/group-server";
import { isGroupLeaderOrAssistant, isGroupMember } from "@/lib/group-admin-utils";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { getWorshipPermissions, getConfiguredWorshipGroupId } from "@/lib/worship-access-server";
import { getKidsMinistryPermissions, getConfiguredKidsGroupId } from "@/lib/kids-access-server";
import { getFrontLinersPermissions, getConfiguredFrontLinersGroupId } from "@/lib/frontliners-access-server";
import { getFollowUpPermissions, getConfiguredFollowUpGroupId } from "@/lib/follow-up-access-server";
import { userCanOpenFinanceWorkspace } from "@/lib/finance-team/access-server";
import { getAskShepherdDefaultDepartment, isApprovedMinistryLeader, resolveAskShepherdAccess, canUseLeadershipAppGuide } from "@/lib/ask-shepherd-access-server";
import { getPastoralRoleAssignments } from "@/lib/pastoral-roles-server";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { CARES_GROUP_ID, isPrivateCaresGroup } from "@/lib/cares-workspace";
import { isSeniorPastor } from "@/lib/marriage-counselor-assignment-authority";

import { seniorPastorHomeWorkspaces, type HomeWorkspace } from "@/lib/senior-pastor-workspaces";
export type { HomeWorkspace } from "@/lib/senior-pastor-workspaces";

// Prayer and Ushering retain their normal groups, not leadership workspaces.
const excludedWorkspaceIds = new Set(["group-prayer", "group-ushering"]);
const officialIds = new Set(CHURCH_MINISTRY_GROUPS.filter(group =>
  ["ministry", "choir", "youth"].includes(group.category) &&
  ![LEADERS_GROUP_ID, PASTORS_GROUP_ID].includes(group.id),
).map(group => group.id));

export function ministryWorkspacePath(groupId: string) {
  return "/leadership/vision/workspaces?group=" + encodeURIComponent(groupId);
}

function isAssignedMinistryLeader(group: Group, userId: string) {
  if (group.id === CARES_GROUP_ID) return isPrivateCaresGroup(group) &&
    isGroupMember(group, userId) && isGroupLeaderOrAssistant(group, userId);
  const configuredIds = [getConfiguredWorshipGroupId(), getConfiguredKidsGroupId(), getConfiguredFrontLinersGroupId(), getConfiguredFollowUpGroupId()];
  return !excludedWorkspaceIds.has(group.id) && /^[A-Za-z0-9_-]{1,100}$/.test(group.id) &&
    (group.isSystem && officialIds.has(group.id) || configuredIds.includes(group.id)) &&
    isGroupMember(group, userId) && isGroupLeaderOrAssistant(group, userId);
}

/** Never infer Vision permissions from group leadership. Only canonical IDs map to plans. */
export function visionKeyForMinistryGroup(groupId: string): string | undefined {
  const keys = new Map([
    ["group-men-legacy", "men"], ["group-shanah-ladies", "women"],
    ["group-shanah-power-couples", "power-couples"], ["group-young-adults", "young-adults"],
    ["group-choir", "worship"], ["group-kids", "kids"], ["group-teens", "teens"],
    ["group-follow-up", "follow-up"], ["group-frontliners", "frontliners"],
  ]);
  return keys.get(groupId);
}

export async function getAssignedMinistryWorkspace(user: PublicMember, groupId: string) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(groupId)) return null;
  const group = (await getGroups().catch(() => [])).find(item => item.id === groupId);
  if (!group) return null;
  // Pastoral oversight can open the private Cares workspace before a leader is assigned.
  if (isPrivateCaresGroup(group) && await isSeniorPastor(user).catch(() => false)) return group;
  if (!isAssignedMinistryLeader(group, user.id)) return null;
  if (await isMemberTrainingRequired(user.id, group).catch(() => true)) return null;
  return group;
}

export async function canOpenWorkspaceAppGuide(user: PublicMember) {
  const department = await getAskShepherdDefaultDepartment(user).catch(() => null);
  if (!department) return false;
  const access = await resolveAskShepherdAccess(user, department).catch(() => null);
  return Boolean(access && await canUseLeadershipAppGuide(user, access).catch(() => false));
}

/** Read-only navigation based on current trusted assignments. No records, history,
 * role grants or private member details are returned. Target pages keep their own gates. */
export async function getHomeWorkspaces(user: PublicMember): Promise<HomeWorkspace[]> {
  const [groups, pastoral, finance] = await Promise.all([
    getGroups().catch(() => []),
    getPastoralRoleAssignments().catch(() => null),
    userCanOpenFinanceWorkspace(user).catch(() => false),
  ]);
  const owner = pastoral?.seniorPastorUserId === user.id;
  const configured = [
    { id: getConfiguredWorshipGroupId(), path: "/worship", label: "Worship Workspace", description: "Setlists, rehearsals and team schedules", iconPath: "/groups", allowed: async () => { const p = await getWorshipPermissions(user); return p.canAccessWorshipPlanner && p.canManageWorshipPlan; } },
    { id: getConfiguredKidsGroupId(), path: "/kids-ministry", label: "Shanah Kids Workspace", description: "Lessons, classrooms and team management", iconPath: "/groups", allowed: async () => { const p = await getKidsMinistryPermissions(user); return p.canAccessKidsMinistry && p.canManageKidsMinistry; } },
    { id: getConfiguredFrontLinersGroupId(), path: "/frontliners", label: "FrontLiners", description: "Service teams and scheduling", iconPath: "/groups", allowed: async () => { const p = await getFrontLinersPermissions(user); return p.canAccessFrontLiners && p.canManageFrontLiners; } },
    { id: getConfiguredFollowUpGroupId(), path: "/follow-up/guests", label: "Follow-Up Workspace", description: "Guest follow-up and assignments", iconPath: "/groups", allowed: async () => { const p = await getFollowUpPermissions(user); return p.canAccessFollowUp && p.canManageFollowUp; } },
  ];
  const assignments = groups.filter(group =>
    isAssignedMinistryLeader(group, user.id) || (owner && isPrivateCaresGroup(group)),
  );
  const visible = (await Promise.all(assignments.map(async group => {
    const caresOversight = owner && isPrivateCaresGroup(group) && !isAssignedMinistryLeader(group, user.id);
    if (!caresOversight && await isMemberTrainingRequired(user.id, group).catch(() => true)) return null;
    if (isPrivateCaresGroup(group)) {
      return { path: ministryWorkspacePath(group.id), label: "Shanah Cares", description: "Community outreach and anonymous impact", iconPath: "/groups" };
    }
    const dedicated = group.id === "group-teens" ? undefined : configured.find(item => item.id === group.id);
    if (dedicated && await dedicated.allowed().catch(() => false)) {
      const { path, label, description, iconPath } = dedicated;
      return { path, label, description, iconPath };
    }
    return { path: ministryWorkspacePath(group.id), label: group.id === "group-teens" ? "Shanah Teens" : group.name, description: "Leadership dashboard, goals and ministry tools", iconPath: "/groups" };
  }))).filter((item): item is HomeWorkspace => item !== null)
    .sort((a, b) => a.label.localeCompare(b.label));
  const departmentItems = visible.slice();
  if (finance) visible.push({ path: "/finance", label: "Finance Workspace", description: "Your authorized Finance Team tasks", iconPath: "/give" });
  const hasVision = owner || (await visionAccessibleMinistries(user.id, false).catch(() => new Set<string>())).size > 0;
  if (hasVision) visible.push({ path: "/leadership/vision/workspaces", label: "My Ministry Vision", description: "2027 goals, assignments and progress", iconPath: "/calendar" });
  if (owner || finance || assignments.length > 0 || isApprovedMinistryLeader(user.id, groups) || hasVision) {
    if (await canOpenWorkspaceAppGuide(user)) {
      visible.push({ path: "/leadership/ask-shepherd", label: "Ask Shepherd", description: "Step-by-step help with your workspace", iconPath: "/devotions" });
    }
  }
  if (owner) return seniorPastorHomeWorkspaces(departmentItems, visible);
  return [...new Map(visible.map(item => [item.path, item])).values()];
}
