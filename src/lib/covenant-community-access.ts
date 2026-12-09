import { getUserById } from "@/lib/auth-server";
import { covenantCommunityAccess } from "@/lib/covenant-community-privacy";
import { prisma } from "@/lib/db";
import { actorAllows, getFinanceActor } from "@/lib/finance-team/access-server";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { useDatabase } from "@/lib/use-database";

export async function canAccessCovenantCommunity(userId: string | null | undefined) {
  if (!userId || !useDatabase()) {
    return covenantCommunityAccess({
      signedIn: false,
      seniorPastor: false,
      covenantManager: false,
      activeCommunityPartner: false,
    });
  }
  const [seniorPastor, partnership, user] = await Promise.all([
    isSeniorPastorUser(userId),
    prisma.covenantPartnership.findFirst({
      where: { userId, status: "active", communityOptIn: true },
      select: { id: true },
    }),
    getUserById(userId),
  ]);
  const actor = user ? await getFinanceActor(user) : null;
  return covenantCommunityAccess({
    signedIn: true,
    seniorPastor,
    covenantManager: Boolean(actor && actorAllows(actor, "covenant_manage")),
    activeCommunityPartner: Boolean(partnership),
  });
}
