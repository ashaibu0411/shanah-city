import { prisma } from "@/lib/db";
import { userHasPastoralMinistryRole } from "@/lib/pastoral-roles-server";

type VisionAccessOptions = {
  includeCares?: boolean;
  requirePastoralRole?: boolean;
};

export async function visionAccessibleMinistries(
  userId: string,
  isOwner: boolean,
  options: VisionAccessOptions = {},
) {
  const includeCares = options.includeCares ?? false;
  const requirePastoralRole = options.requirePastoralRole ?? false;
  if (isOwner) {
    const plans = await prisma.visionPlan.findMany({
      where: { year: 2027 },
      select: { ministryKey: true },
    });
    return new Set(
      plans
        .map((plan) => plan.ministryKey)
        .filter((key) => includeCares || key !== "cares"),
    );
  }

  if (requirePastoralRole) {
    const hasPastoralRole = await userHasPastoralMinistryRole(userId);
    if (!hasPastoralRole) return new Set<string>();
  }

  const assignments = await prisma.visionAssignment.findMany({
    where: { userId, plan: { year: 2027 } },
    select: { plan: { select: { ministryKey: true } } },
  });
  return new Set(
    assignments
      .map((row) => row.plan.ministryKey)
      .filter((key) => includeCares || key !== "cares"),
  );
}

export async function canManageVisionPlan(planId: string, userId: string, isOwner: boolean) {
  if (isOwner) return true;
  const assignment = await prisma.visionAssignment.findUnique({
    where: { planId_userId: { planId, userId } },
    select: { id: true },
  });
  return Boolean(assignment);
}
