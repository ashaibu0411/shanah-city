import { prisma } from "@/lib/db";
import { getVisionActor } from "@/lib/vision-center-access-server";
import { getAssignedMinistryWorkspace } from "@/lib/home-workspaces-server";
import { withReadOnlyNavigation } from "@/lib/read-only-navigation";
import { MEN_GROUP, PERFORMANCE_YEAR, MEN_FIELDS, MEN_TARGETS, parsePerformanceValues, churchCurrentMonth, type MinistryPerformance, type PerformanceReport } from "@/lib/vision-performance";

/** Group leadership alone never confers access to another person's Vision plan.
 * Ordinary admin status alone does not confer pastoral oversight. */
export async function performanceActor() {
  return withReadOnlyNavigation(async () => {
    const { user, isOwner } = await getVisionActor();
    if (!user) return { user: null, isOwner: false, plan: null, allowed: false };
    if (!isOwner && !await getAssignedMinistryWorkspace(user, MEN_GROUP)) return { user, isOwner, plan: null, allowed: false };
    const plan = await prisma.visionPlan.findUnique({
      where: { year_ministryKey: { year: PERFORMANCE_YEAR, ministryKey: "men" } },
      select: { id: true, status: true, assignments: { where: { userId: user.id }, select: { userId: true } } },
    });
    const allowed = isOwner || Boolean(plan?.assignments.some(row => row.userId === user.id));
    return { user, isOwner, plan, allowed };
  });
}
/** The isolated database adapter is synthetic only, so use a fixed reporting
 * month there to exercise the complete 2027 workflow without touching live data. */
export function performanceCurrentMonth() {
  return process.env.MARRIAGE_E2E_ISOLATED === "1" ? "2027-03" : churchCurrentMonth();
}
export async function readPerformance(actor: Awaited<ReturnType<typeof performanceActor>>): Promise<MinistryPerformance> {
  if (!actor.allowed) throw new Error("Unauthorized performance read");
  const planId = actor.plan?.id;
  const [target, reports] = planId ? await Promise.all([
    prisma.visionPerformanceTarget.findUnique({ where: { planId }, select: { values: true, revision: true } }),
    prisma.visionPerformanceReport.findMany({
      where: { planId }, orderBy: { month: "asc" },
      select: { month: true, values: true, summary: true, blockers: true, nextSteps: true, status: true, revision: true },
    }),
  ]) : [null, []] as const;
  return {
    ministryKey: "men", planStatus: actor.plan?.status ?? null,
    canReport: !actor.isOwner && actor.plan?.status === "approved", isOwner: actor.isOwner,
    targets: { values: parsePerformanceValues(target?.values ?? {}, MEN_TARGETS) ?? {}, revision: target?.revision ?? 0 },
    reports: reports.flatMap(row => {
      if (!["draft","submitted","reviewed"].includes(row.status) || !/^2027-(0[1-9]|1[0-2])$/.test(row.month)) return [];
      return [{ month: row.month, summary: row.summary, blockers: row.blockers, nextSteps: row.nextSteps, revision: row.revision, status: row.status as PerformanceReport["status"], values: parsePerformanceValues(row.values, MEN_FIELDS) ?? {} }];
    }),
    currentMonth: performanceCurrentMonth(),
  };
}
