import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

/** The assigned Senior Pastor. A query string cannot grant this. */
export async function isSeniorPastorUser(userId: string | null | undefined) {
  if (!userId || !useDatabase()) return false;
  const slot = await prisma.pastoralRoleSlot.findUnique({
    where: { role: "senior_pastor" },
    select: { userId: true },
  });
  return Boolean(slot?.userId && slot.userId === userId);
}
