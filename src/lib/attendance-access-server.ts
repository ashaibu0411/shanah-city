import type { PublicMember } from "@/lib/auth-types";
import { prisma } from "@/lib/db";
import { isSeniorPastor } from "@/lib/marriage-counselor-assignment-authority";
import { useDatabase } from "@/lib/use-database";

export const ATTENDANCE_MANAGE_PERMISSION = "attendance.manage";
export const ATTENDANCE_MINISTRY_PERMISSION = "attendance.ministry";

export class AttendanceAuthError extends Error {
  constructor() {
    super("Attendance permission required.");
  }
}

export type AttendanceAccessLevel = "full" | "manage" | "ministry" | "none";

export type AttendanceActor = {
  user: PublicMember;
  level: AttendanceAccessLevel;
  isSeniorPastor: boolean;
};

export async function getAttendanceActor(user: PublicMember | null): Promise<AttendanceActor | null> {
  if (!user) return null;
  const [senior, grants] = await Promise.all([
    isSeniorPastor(user).catch(() => false),
    useDatabase()
      ? prisma.delegatedPermission.findMany({
          where: {
            userId: user.id,
            active: true,
            permission: { in: [ATTENDANCE_MANAGE_PERMISSION, ATTENDANCE_MINISTRY_PERMISSION] },
          },
          select: { permission: true },
        })
      : Promise.resolve([]),
  ]);
  const manage = grants.some((grant) => grant.permission === ATTENDANCE_MANAGE_PERMISSION);
  const ministry = grants.some((grant) => grant.permission === ATTENDANCE_MINISTRY_PERMISSION);
  const level: AttendanceAccessLevel = senior ? "full" : manage ? "manage" : ministry ? "ministry" : "none";
  return { user, level, isSeniorPastor: senior };
}

export function canManageAttendance(actor: AttendanceActor | null) {
  return actor?.level === "full" || actor?.level === "manage";
}

export function canReadAttendanceReports(actor: AttendanceActor | null) {
  return Boolean(actor && actor.level !== "none");
}

export async function userCanOpenAttendanceAdmin(user: PublicMember | null) {
  const actor = await getAttendanceActor(user);
  return canReadAttendanceReports(actor);
}
