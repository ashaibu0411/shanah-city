import { canManageAsAdmin } from "@/lib/admin-access-server";
import { memberHasFullGroupAccess } from "@/lib/ministry-readiness-server";
import { PRAYER_MINISTRY_GROUP_ID } from "@/lib/prayer-schedule-types";
import type { PublicMember } from "@/lib/auth-types";

/** Administrators and Prayer Ministry members with completed readiness. */
export async function canModerateMiracleWall(user: Pick<PublicMember, "id"> | null) {
  if (!user) return false;
  if (await canManageAsAdmin(user)) return true;
  const access = await memberHasFullGroupAccess(user.id, PRAYER_MINISTRY_GROUP_ID);
  return access.allowed;
}
