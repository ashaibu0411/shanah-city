import type { PublicMember } from "@/lib/auth-types";
import { CHURCH_MINISTRY_GROUPS, LEADERS_GROUP_ID, PASTORS_GROUP_ID } from "@/lib/church-groups";
import type { Group } from "@/lib/group-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getGroups } from "@/lib/group-server";
import { isGroupLeaderOrAssistant, isGroupMember } from "@/lib/group-admin-utils";
import { getPastoralRoleAssignments } from "@/lib/pastoral-roles-server";
import { prisma } from "@/lib/db";
import type { AskShepherdDepartmentDef } from "@/lib/ask-shepherd-departments";
import { ASK_SHEPHERD_DEPARTMENT_MAP } from "@/lib/ask-shepherd-departments";
import { isAskShepherdEnabledServer, isAskShepherdUiPublicEnabled } from "@/lib/ask-shepherd-feature";
import { useDatabase } from "@/lib/use-database";
import { userCanOpenFinanceWorkspace } from "@/lib/finance-team/access-server";
import { getConfiguredWorshipGroupId } from "@/lib/worship-access-server";

export type AskShepherdAccess = {
  canUseAskShepherd: boolean;
  department: AskShepherdDepartmentDef;
  /** Why access was granted (for audits / debugging). */
  accessReason: "pastoral_oversight" | "worship_leader_or_assistant" | "explicit_grant" | "ministry_leader" | "finance_team";
  isPastoralOversight: boolean;
};

export type AskShepherdAccessSyncInput = {
  userId: string;
  department: AskShepherdDepartmentDef;
  seniorPastorUserId: string | null;
  associatePastorUserId: string | null;
  worshipGroup: {
    memberIds: string[];
    adminIds: string[];
    assistantAdminIds?: string[];
  } | null;
  explicitGrantActive: boolean;
  ministryLeader?: boolean;
  financeGuideAllowed?: boolean;
};

/** Pure helper — used by tests without DB. */
export function computeAskShepherdAccessSync(input: AskShepherdAccessSyncInput): AskShepherdAccess | null {
  const { userId, department, seniorPastorUserId, associatePastorUserId } = input;
  if (department.key === "finance-guide") {
    return input.financeGuideAllowed ? { canUseAskShepherd: true, department, accessReason: "finance_team", isPastoralOversight: false } : null;
  }
  const isPastoral = seniorPastorUserId === userId || associatePastorUserId === userId;
  if (isPastoral) {
    return {
      canUseAskShepherd: true,
      department,
      accessReason: "pastoral_oversight",
      isPastoralOversight: true,
    };
  }

  const g = input.worshipGroup;
  if (department.key === "worship" && g && isGroupMember(g, userId) && isGroupLeaderOrAssistant(g, userId)) {
    return {
      canUseAskShepherd: true,
      department,
      accessReason: "worship_leader_or_assistant",
      isPastoralOversight: false,
    };
  }

  if (department.key === "leadership" && input.ministryLeader) {
    return { canUseAskShepherd: true, department, accessReason: "ministry_leader", isPastoralOversight: false };
  }

  if (input.explicitGrantActive) {
    return {
      canUseAskShepherd: true,
      department,
      accessReason: "explicit_grant",
      isPastoralOversight: false,
    };
  }

  return null;
}

// Use trusted staff-managed rosters and seeded ministry groups, never arbitrary user-created groups.
const officialMinistryIds = new Set(CHURCH_MINISTRY_GROUPS.filter(group =>
  ["ministry", "choir", "youth"].includes(group.category) ||
  ["group-finance", "group-team-lead"].includes(group.id),
).map(group => group.id));

export function isApprovedMinistryLeader(
  userId: string,
  groups: Pick<Group, "id" | "memberIds" | "adminIds" | "assistantAdminIds" | "isSystem">[],
): boolean {
  return groups.some(group => {
    if (!group.isSystem || !isGroupMember(group, userId)) return false;
    if (group.id === LEADERS_GROUP_ID || group.id === PASTORS_GROUP_ID) return true;
    return officialMinistryIds.has(group.id) && isGroupLeaderOrAssistant(group, userId);
  });
}

async function hasActiveExplicitGrant(userId: string, departmentKey: string) {
  if (!useDatabase()) return false;
  const row = await prisma.askShepherdAccessGrant.findFirst({
    where: { userId, departmentKey, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  return Boolean(row);
}

/**
 * Resolve access using current assignments; ministry leaders receive general guidance only.
 */
export async function resolveAskShepherdAccess(
  user: PublicMember | null,
  department: AskShepherdDepartmentDef,
): Promise<AskShepherdAccess | null> {
  if (!user) return null;

  if (department.key === "finance-guide") {
    return computeAskShepherdAccessSync({ userId: user.id, department, seniorPastorUserId: null, associatePastorUserId: null, worshipGroup: null, explicitGrantActive: false, financeGuideAllowed: await userCanOpenFinanceWorkspace(user) });
  }

  const assignments = await getPastoralRoleAssignments();
  const groups = await getGroups();
  const worshipGroup = groups.find(group => group.id === getConfiguredWorshipGroupId()) ?? null;
  const explicit = await hasActiveExplicitGrant(user.id, department.key);

  return computeAskShepherdAccessSync({
    userId: user.id,
    department,
    seniorPastorUserId: assignments.seniorPastorUserId,
    associatePastorUserId: assignments.associatePastorUserId,
    worshipGroup: worshipGroup
      ? {
          memberIds: worshipGroup.memberIds,
          adminIds: worshipGroup.adminIds,
          assistantAdminIds: worshipGroup.assistantAdminIds,
        }
      : null,
    explicitGrantActive: explicit,
    ministryLeader: isApprovedMinistryLeader(user.id, groups) || Boolean(worshipGroup && isGroupMember(worshipGroup, user.id) && isGroupLeaderOrAssistant(worshipGroup, user.id)),
  });
}

/** Block generic admins from using Ask Shepherd APIs (per product spec). Pastors and grants still allowed. */
export async function assertNotAdminBypassingAskShepherd(user: PublicMember | null) {
  if (!user) return;
  const access = await resolveAskShepherdAccess(user, ASK_SHEPHERD_DEPARTMENT_MAP.worship);
  if (access || await resolveAskShepherdAccess(user, ASK_SHEPHERD_DEPARTMENT_MAP.leadership) || await resolveAskShepherdAccess(user, ASK_SHEPHERD_DEPARTMENT_MAP["finance-guide"])) return;
  if (await canManageAsAdmin(user)) {
    throw new Error("Site administrators cannot use Ask Shepherd unless assigned pastoral or ministry leadership or Finance Team access.");
  }
}

/** Explicit grants retain their existing pastoral chat access, but do not independently unlock the App Guide. */
export async function canUseLeadershipAppGuide(user: PublicMember, access: AskShepherdAccess): Promise<boolean> {
  if (access.accessReason !== "explicit_grant") return true;
  const leadership = await resolveAskShepherdAccess(user, ASK_SHEPHERD_DEPARTMENT_MAP.leadership);
  return Boolean(leadership && leadership.accessReason !== "explicit_grant");
}

export async function getAskShepherdDefaultDepartment(user: PublicMember | null): Promise<AskShepherdDepartmentDef | null> {
  if (!user || !isAskShepherdEnabledServer() || !isAskShepherdUiPublicEnabled()) return null;
  // Retain worship access and saved history for existing users.
  let existingGrant: AskShepherdDepartmentDef | null = null;
  for (const def of [ASK_SHEPHERD_DEPARTMENT_MAP.worship, ASK_SHEPHERD_DEPARTMENT_MAP.leadership]) {
    const access = await resolveAskShepherdAccess(user, def);
    if (access && await canUseLeadershipAppGuide(user, access)) return def;
    if (access && !existingGrant) existingGrant = def;
  }
  if (await resolveAskShepherdAccess(user, ASK_SHEPHERD_DEPARTMENT_MAP["finance-guide"])) return ASK_SHEPHERD_DEPARTMENT_MAP["finance-guide"];
  return existingGrant;
}

export async function getAskShepherdNavPermission(user: PublicMember | null): Promise<boolean> {
  return Boolean(await getAskShepherdDefaultDepartment(user));
}

export async function getAskShepherdSessionPermission(user: PublicMember | null) {
  return {
    canAccessAskShepherd: await getAskShepherdNavPermission(user),
  };
}
