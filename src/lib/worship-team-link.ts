import { worshipSearchMatches } from "@/lib/choir-search-match";
import {
  worshipRoleFromScheduleAssignment,
  type WorshipRole,
  type WorshipTeamMember,
} from "@/lib/worship-types";

export const WORSHIP_GUEST_USER_PREFIX = "guest:";

export type WorshipRosterCandidate = {
  id: string;
  name: string;
  photoUrl?: string | null;
  partRole?: string | null;
  roleLabel?: string | null;
};

export type WorshipTeamPublishSummary = {
  totalAssigned: number;
  linkedCount: number;
  unlinkedCount: number;
  eligibleForReminders: number;
};

export function isLinkedWorshipTeamMember(
  member: Pick<WorshipTeamMember, "userId" | "linked">,
) {
  if (member.linked === false) return false;
  return Boolean(member.userId) && !member.userId.startsWith(WORSHIP_GUEST_USER_PREFIX);
}

export function linkedWorshipTeamMembers(team: WorshipTeamMember[]) {
  return team.filter(isLinkedWorshipTeamMember);
}

export function linkedWorshipTeamUserIds(team: WorshipTeamMember[]) {
  return linkedWorshipTeamMembers(team).map((member) => member.userId);
}

export function worshipTeamPublishSummary(team: WorshipTeamMember[]): WorshipTeamPublishSummary {
  const linked = linkedWorshipTeamMembers(team);
  return {
    totalAssigned: team.length,
    linkedCount: linked.length,
    unlinkedCount: team.length - linked.length,
    eligibleForReminders: linked.length,
  };
}

export function guestWorshipTeamMemberId(name: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${WORSHIP_GUEST_USER_PREFIX}${slug || "musician"}-${suffix}`;
}

export function createGuestWorshipTeamMember(input: {
  name: string;
  role?: WorshipRole;
  partRole?: string;
}): WorshipTeamMember {
  const name = input.name.trim();
  return {
    userId: guestWorshipTeamMemberId(name),
    name,
    role: input.role ?? "other",
    partRole: input.partRole?.trim() || undefined,
    ready: false,
    linked: false,
  };
}

export function createLinkedWorshipTeamMember(input: {
  userId: string;
  name: string;
  role?: WorshipRole;
  partRole?: string | null;
  photoUrl?: string | null;
}): WorshipTeamMember {
  return {
    userId: input.userId,
    name: input.name.trim(),
    role: input.role ?? "singer",
    partRole: input.partRole?.trim() || undefined,
    ready: false,
    linked: true,
    photoUrl: input.photoUrl ?? null,
  };
}

/** Suggest roster matches for a free-text name. Exact matches rank first; ambiguous lists stay suggestions only. */
export function suggestRosterMatchesForName(
  personName: string,
  roster: WorshipRosterCandidate[],
  limit = 5,
): WorshipRosterCandidate[] {
  const name = personName.trim();
  if (!name) return [];
  const lower = name.toLowerCase();
  const exact = roster.filter((member) => member.name.trim().toLowerCase() === lower);
  if (exact.length === 1) return exact;

  const scored = roster
    .map((member) => {
      const candidate = member.name.trim().toLowerCase();
      let score = 0;
      if (candidate === lower) score = 100;
      else if (candidate.startsWith(lower) || lower.startsWith(candidate)) score = 80;
      else if (worshipSearchMatches(member.name, name)) score = 60;
      else if (candidate.includes(lower) || lower.includes(candidate)) score = 40;
      return { member, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.member.name.localeCompare(b.member.name));

  return scored.slice(0, limit).map((row) => row.member);
}

export type ScheduleAssignmentForImport = {
  role: string;
  personName: string;
  userId?: string | null;
};

export type ScheduleImportResult = {
  matched: WorshipTeamMember[];
  unmatched: Array<{
    role: string;
    personName: string;
    suggestions: WorshipRosterCandidate[];
  }>;
};

/**
 * Import schedule rows into plan.team.
 * - Linked userId on the schedule wins.
 * - Exact unique name match auto-links.
 * - Ambiguous / unmatched names return for leadership confirmation (not auto-linked).
 */
export function importTeamFromScheduleAssignments(
  assignments: ScheduleAssignmentForImport[],
  roster: WorshipRosterCandidate[],
): ScheduleImportResult {
  const rosterById = new Map(roster.map((member) => [member.id, member] as const));
  const rosterByName = new Map<string, WorshipRosterCandidate[]>();
  for (const member of roster) {
    const key = member.name.trim().toLowerCase();
    const bucket = rosterByName.get(key) ?? [];
    bucket.push(member);
    rosterByName.set(key, bucket);
  }

  const seen = new Set<string>();
  const matched: WorshipTeamMember[] = [];
  const unmatched: ScheduleImportResult["unmatched"] = [];

  for (const assignment of assignments) {
    const personName = assignment.personName.trim();
    if (!personName) continue;
    const role = worshipRoleFromScheduleAssignment(assignment.role);

    const byId = assignment.userId ? rosterById.get(assignment.userId) : undefined;
    if (byId) {
      if (!seen.has(byId.id)) {
        seen.add(byId.id);
        matched.push(
          createLinkedWorshipTeamMember({
            userId: byId.id,
            name: byId.name,
            role,
            partRole: byId.partRole,
            photoUrl: byId.photoUrl,
          }),
        );
      }
      continue;
    }

    const exact = rosterByName.get(personName.toLowerCase()) ?? [];
    if (exact.length === 1) {
      const member = exact[0];
      if (!seen.has(member.id)) {
        seen.add(member.id);
        matched.push(
          createLinkedWorshipTeamMember({
            userId: member.id,
            name: member.name,
            role,
            partRole: member.partRole,
            photoUrl: member.photoUrl,
          }),
        );
      }
      continue;
    }

    unmatched.push({
      role: assignment.role,
      personName,
      suggestions: suggestRosterMatchesForName(personName, roster).filter(
        (member) => !seen.has(member.id),
      ),
    });
  }

  return { matched, unmatched };
}

export function scheduleAssignmentsFromWorshipTeam(team: WorshipTeamMember[]) {
  return team.map((member) => ({
    role:
      member.role === "worship-leader"
        ? "worship"
        : member.partRole === "other" || !member.partRole
          ? "praise"
          : "praise",
    personName: member.name,
    userId: isLinkedWorshipTeamMember(member) ? member.userId : null,
  }));
}
