import type { KidsTeacherAssignment, KidsVolunteerProfile } from "./kids-workspace-types";

export const CURRICULUM_SHARE_ROOMS = ["nursery", "preschool", "elementary", "youth"] as const;
export type CurriculumShareRoom = (typeof CURRICULUM_SHARE_ROOMS)[number];

export function curriculumShareRoom(value: unknown): CurriculumShareRoom | null {
  return typeof value === "string" && CURRICULUM_SHARE_ROOMS.some(room => room === value)
    ? value as CurriculumShareRoom : null;
}

export function curriculumSharePath(room: CurriculumShareRoom) {
  return "/kids-ministry?tab=curriculum&room=" + room;
}

/** Sharing teaching materials does not grant classroom access or an assignment. */
export function curriculumShareCandidate(profile: KidsVolunteerProfile, assignments: KidsTeacherAssignment[], ageGroup: string) {
  if (!profile.safeguardingLeaderVerifiedAt || (profile.accessStatus !== "active" && profile.accessStatus != null)) return false;
  return profile.ministryRole === "teacher" || profile.ministryRole === "leader"
    || assignments.some(row => row.userId === profile.userId && row.role === "teacher"
      && row.status === "confirmed" && row.ageGroup === ageGroup
      && row.serviceDate >= "2027-01-01" && row.serviceDate <= "2027-03-31");
}
