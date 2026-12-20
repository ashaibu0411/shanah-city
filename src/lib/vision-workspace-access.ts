import { prisma } from "@/lib/db";

export async function visionAccessibleMinistries(userId: string, isOwner: boolean) {
  if (isOwner) {
    const plans = await prisma.visionPlan.findMany({
      where: { year: 2027 },
      select: { ministryKey: true },
    });
    return new Set(plans.map((plan) => plan.ministryKey));
  }

  const assignments = await prisma.visionAssignment.findMany({
    where: { userId, plan: { year: 2027 } },
    select: { plan: { select: { ministryKey: true } } },
  });
  return new Set(assignments.map((row) => row.plan.ministryKey));
}

export async function canManageVisionPlan(planId: string, userId: string, isOwner: boolean) {
  if (isOwner) return true;
  const assignment = await prisma.visionAssignment.findUnique({
    where: { planId_userId: { planId, userId } },
    select: { id: true },
  });
  return Boolean(assignment);
}
