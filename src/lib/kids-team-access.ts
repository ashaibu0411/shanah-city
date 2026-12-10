import type { KidsVolunteerProfile } from "@/lib/kids-workspace-types";

export const KIDS_MINISTRY_ROLES = [
  { id: "teacher", label: "Teacher" },
  { id: "volunteer", label: "Volunteer" },
  { id: "check_in_assistant", label: "Check-in Assistant" },
  { id: "leader", label: "Kids Ministry Leader" },
] as const;

export type KidsMinistryRole = (typeof KIDS_MINISTRY_ROLES)[number]["id"];
export type KidsTeamAccessStatus = "pending" | "active" | "suspended" | "revoked";

export type KidsAccessProfile = Pick<
  KidsVolunteerProfile,
  "ministryRole" | "accessStatus" | "safeguardingLeaderVerifiedAt"
> | null;

export function isKidsMinistryRole(value: string): value is KidsMinistryRole {
  return KIDS_MINISTRY_ROLES.some((role) => role.id === value);
}

export function kidsMinistryRoleLabel(role: string | null | undefined) {
  return KIDS_MINISTRY_ROLES.find((item) => item.id === role)?.label ?? "Team member";
}

export function kidsWorkspaceAllowed(input: {
  isAdmin: boolean;
  inGroup: boolean;
  profile: KidsAccessProfile;
}) {
  if (input.isAdmin) return true;
  const status = input.profile?.accessStatus ?? null;
  if (status === "suspended" || status === "revoked") return false;
  if (status === "active" && input.profile?.safeguardingLeaderVerifiedAt) return true;
  return input.inGroup;
}

export function kidsLeaderCanManage(profile: KidsAccessProfile) {
  return Boolean(
    profile?.ministryRole === "leader"
      && profile.accessStatus === "active"
      && profile.safeguardingLeaderVerifiedAt,
  );
}

export function isAssignableKidsProfile(profile: Pick<KidsVolunteerProfile, "accessStatus" | "safeguardingLeaderVerifiedAt">) {
  if (!profile.safeguardingLeaderVerifiedAt) return false;
  return profile.accessStatus === "active" || profile.accessStatus == null;
}
