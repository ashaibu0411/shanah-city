import { getUsers } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { getGroups } from "@/lib/group-server";
import { isGroupMember } from "@/lib/group-admin-utils";
import { listPendingJoinRequests } from "@/lib/group-join-server";
import {
  filterDeprecatedPastoralGroups,
  getPastoralRoleAssignments,
  pastoralRoleForUser,
} from "@/lib/pastoral-roles-server";
import type { AdminPeopleEntry } from "@/lib/member-types";

export async function getAdminPeopleDirectory(adminId: string): Promise<AdminPeopleEntry[]> {
  const [users, groups, pendingRequests, pastoralRoles, standings] = await Promise.all([
    getUsers(),
    getGroups(),
    listPendingJoinRequests(adminId),
    getPastoralRoleAssignments(),
    loadParishStandings(),
  ]);

  const pendingByUser = new Map<string, { id: string; name: string }[]>();
  for (const request of pendingRequests) {
    const current = pendingByUser.get(request.userId) ?? [];
    current.push({ id: request.groupId, name: request.groupName });
    pendingByUser.set(request.userId, current);
  }

  return users
    .map((user) => {
      const memberGroups = filterDeprecatedPastoralGroups(
        groups
          .filter((group) => isGroupMember(group, user.id))
          .map((group) => ({
            id: group.id,
            name: group.name,
            status: "member" as const,
          })),
      );

      const pendingGroups = filterDeprecatedPastoralGroups(
        (pendingByUser.get(user.id) ?? [])
          .filter((pending) => !memberGroups.some((group) => group.id === pending.id))
          .map((pending) => ({
            id: pending.id,
            name: pending.name,
            status: "pending" as const,
          })),
      );

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        campusId: user.campusId,
        role: user.role,
        participationType: user.participationType ?? "member",
        standing: standings.get(user.id) ?? "active",
        hasPhoto: Boolean(user.avatarUrl),
        notifications: {
          push: Boolean(user.notificationPrefs?.pushEnabled),
          messages: Boolean(user.notificationPrefs?.messages),
          announcements: Boolean(user.notificationPrefs?.announcements),
          worship: Boolean(user.notificationPrefs?.worship),
          kids: Boolean(user.notificationPrefs?.kids),
        },
        createdAt: user.createdAt,
        familyCount: user.family.length,
        pastoralRole: pastoralRoleForUser(user.id, pastoralRoles),
        family: user.family.map((member) => ({
          id: member.id,
          name: member.name,
          relationship: member.relationship,
          birthYear: member.birthYear,
          notes: member.notes,
          allergies: member.allergies,
          medicalNotes: member.medicalNotes,
          authorizedPickup: member.authorizedPickup,
        })),
        groups: [...memberGroups, ...pendingGroups],
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

async function loadParishStandings() {
  const standings = new Map<string, "active" | "inactive" | "suspended">();
  try {
    const rows = await prisma.memberParishStanding.findMany({ select: { userId: true, standing: true } });
    for (const row of rows) {
      if (row.standing === "inactive" || row.standing === "suspended" || row.standing === "active") {
        standings.set(row.userId, row.standing);
      }
    }
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2021") {
      return standings;
    }
    throw error;
  }
  return standings;
}

export async function getMemberGroupIds(userId: string) {
  const groups = await getGroups();
  return groups.filter((group) => isGroupMember(group, userId)).map((group) => group.id);
}
