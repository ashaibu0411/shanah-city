import type { PublicMember } from "@/lib/auth-types";
import { canAccessFinance } from "@/lib/finance-access-server";
import { actorAllows, getFinanceActor } from "@/lib/finance-team/access-server";

/** Admin Group and Finance Team can record per-person gifts and send thank-yous. */
export async function canManageGivingRecords(user: Pick<PublicMember, "id"> | null) {
  return canAccessFinance(user);
}

/** Giving Hub method verification. Does not enable Anedot or change Stripe. */
export async function canConfigureGivingHub(user: PublicMember | null) {
  if (!user) return false;
  if (await canManageGivingRecords(user)) return true;
  const actor = await getFinanceActor(user);
  return Boolean(actor && actorAllows(actor, "manage_funds"));
}
