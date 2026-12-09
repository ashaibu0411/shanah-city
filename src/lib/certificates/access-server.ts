import { canManageAsAdmin } from "@/lib/admin-access-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { certificateAccessAllowed } from "@/lib/certificates/access";
import type { PublicMember } from "@/lib/auth-types";

export async function canManageCertificates(user: Pick<PublicMember, "id"> | null) {
  if (!user) return false;
  const [seniorPastor, admin] = await Promise.all([
    isSeniorPastorUser(user.id),
    canManageAsAdmin(user),
  ]);
  return certificateAccessAllowed({ seniorPastor, admin });
}

export function certificateSampleOpen(env: string | undefined, sample: string | null | undefined) {
  return env !== "production" && sample === "1";
}
