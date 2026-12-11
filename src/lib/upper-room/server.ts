import { prisma } from "@/lib/db";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getPastoralRoleAssignments } from "@/lib/pastoral-roles-server";
import type { PublicMember } from "@/lib/auth-types";
import {
  EMPTY_UPPER_ROOM_CONTROL,
  UPPER_ROOM_ID,
  applyUpperRoomAction,
  resolveUpperRoom,
  type UpperRoomAction,
  type UpperRoomControlState,
} from "@/lib/upper-room/schedule";

function parseState(raw: string | null | undefined): UpperRoomControlState {
  if (!raw) return EMPTY_UPPER_ROOM_CONTROL;
  try {
    const value = JSON.parse(raw) as Partial<UpperRoomControlState>;
    return {
      ...EMPTY_UPPER_ROOM_CONTROL,
      ...value,
      leaders: value.leaders && typeof value.leaders === "object" ? value.leaders : {},
      shiftMinutes: Number.isFinite(value.shiftMinutes) ? Number(value.shiftMinutes) : 0,
    };
  } catch {
    return EMPTY_UPPER_ROOM_CONTROL;
  }
}

export async function loadUpperRoomControl() {
  try {
    const row = await prisma.upperRoomControl.findUnique({ where: { id: UPPER_ROOM_ID } });
    return parseState(row?.stateJson);
  } catch {
    return EMPTY_UPPER_ROOM_CONTROL;
  }
}

export async function saveUpperRoomControl(state: UpperRoomControlState, userId: string) {
  await prisma.upperRoomControl.upsert({
    where: { id: UPPER_ROOM_ID },
    create: { id: UPPER_ROOM_ID, stateJson: JSON.stringify(state), updatedBy: userId },
    update: { stateJson: JSON.stringify(state), updatedBy: userId },
  });
  return state;
}

export async function canLeadUpperRoom(user: Pick<PublicMember, "id"> | null) {
  if (!user) return false;
  if (await canManageAsAdmin(user)) return true;
  const roles = await getPastoralRoleAssignments();
  return roles.seniorPastorUserId === user.id;
}

export async function upperRoomPublicState(now = new Date()) {
  const control = await loadUpperRoomControl();
  const view = resolveUpperRoom(now, control);
  return {
    serverNow: now.toISOString(),
    phase: view.phase,
    archived: view.archived,
    start: view.start,
    endsAt: view.endsAt,
    live: view.live,
    windows: view.windows,
    leaders: control.leaders,
    closing: view.sessions[6],
    shiftMinutes: control.shiftMinutes,
  };
}

export async function mutateUpperRoom(now: Date, action: UpperRoomAction, userId: string) {
  const control = await loadUpperRoomControl();
  const next = applyUpperRoomAction(now, control, action);
  await saveUpperRoomControl(next, userId);
  return resolveUpperRoom(now, next);
}
