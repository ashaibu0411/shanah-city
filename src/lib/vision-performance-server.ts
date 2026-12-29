import { prisma } from "@/lib/db";
import { getVisionActor } from "@/lib/vision-center-access-server";
import { getAssignedMinistryWorkspace } from "@/lib/home-workspaces-server";
import { withReadOnlyNavigation } from "@/lib/read-only-navigation";
import { PERFORMANCE_CATALOGS, performanceCatalog, PERFORMANCE_YEAR, parsePerformanceValues, churchCurrentMonth, performanceMonth, type MinistryPerformance, type PerformanceReport, type PerformanceValues } from "@/lib/vision-performance";

/** Current canonical group leadership, separate Vision assignment and completed
 * training are all required. Ordinary admin status cannot confer oversight. */
export async function performanceActor(ministryKey: unknown = "men") {
  return withReadOnlyNavigation(async () => {
    const { user, isOwner } = await getVisionActor();
    const catalog = performanceCatalog(ministryKey);
    const denied = { user, isOwner, catalog, plan: null, allowed: false };
    if (!user || !catalog) return denied;
    if (!isOwner && !await getAssignedMinistryWorkspace(user, catalog.groupId)) return denied;
    const plan = await prisma.visionPlan.findUnique({
      where: { year_ministryKey: { year: PERFORMANCE_YEAR, ministryKey: catalog.key } },
      select: { id: true, status: true, assignments: { where: { userId: user.id }, select: { userId: true } } },
    });
    const allowed = isOwner || Boolean(plan?.assignments.some(row => row.userId === user.id));
    return { user, isOwner, catalog, plan, allowed };
  });
}
export function performanceCurrentMonth() {
  return process.env.MARRIAGE_E2E_ISOLATED === "1" ? "2027-03" : churchCurrentMonth();
}
function reportStatus(value: string): value is PerformanceReport["status"] {
  return value === "draft" || value === "submitted" || value === "reviewed";
}
export async function readPerformance(actor: Awaited<ReturnType<typeof performanceActor>>): Promise<MinistryPerformance> {
  if (!actor.allowed || !actor.catalog) throw new Error("Unauthorized performance read");
  const catalog = actor.catalog;
  const planId = actor.plan?.id;
  const [target, reports] = planId ? await Promise.all([
    prisma.visionPerformanceTarget.findUnique({ where: { planId }, select: { values: true, revision: true } }),
    prisma.visionPerformanceReport.findMany({
      where: { planId }, orderBy: { month: "asc" },
      select: { month: true, values: true, summary: true, blockers: true, nextSteps: true, status: true, revision: true },
    }),
  ]) : [null, []] as const;
  return {
    ministryKey: catalog.key, planStatus: actor.plan?.status ?? null,
    canReport: !actor.isOwner && actor.plan?.status === "approved", isOwner: actor.isOwner,
    targets: { values: parsePerformanceValues(target?.values ?? {}, catalog.targets) ?? {}, revision: target?.revision ?? 0 },
    reports: reports.flatMap(row => {
      if (!reportStatus(row.status) || !performanceMonth(row.month)) return [];
      return [{ month: row.month, summary: catalog.aggregateOnly ? "" : row.summary, blockers: catalog.aggregateOnly ? "" : row.blockers, nextSteps: catalog.aggregateOnly ? "" : row.nextSteps, revision: row.revision, status: row.status, values: parsePerformanceValues(row.values, catalog.fields) ?? {} }];
    }),
    currentMonth: performanceCurrentMonth(),
  };
}

export type ExecutivePerformanceEntry = {
  ministryKey: string; planStatus: string | null;
  targets: PerformanceValues; reports: Pick<PerformanceReport, "month" | "status" | "values">[];
};
/** One owner-only bounded projection; do not load private notes or member data
 * to render the executive summary. Catalogs without plans remain unconfigured. */
export async function readExecutivePerformance(): Promise<ExecutivePerformanceEntry[]> {
  return withReadOnlyNavigation(async () => {
    const { user, isOwner } = await getVisionActor();
    if (!user || !isOwner) throw new Error("Unauthorized executive performance read");
    const plans = await prisma.visionPlan.findMany({
      where: { year: PERFORMANCE_YEAR, ministryKey: { in: PERFORMANCE_CATALOGS.map(item => item.key) } },
      select: { ministryKey: true, status: true, performanceTarget: { select: { values: true } },
        performanceReports: { where: { status: { in: ["submitted","reviewed"] } }, select: { month: true, status: true, values: true } } },
    });
    return PERFORMANCE_CATALOGS.map(catalog => {
      const plan = plans.find(row => row.ministryKey === catalog.key);
      return {
        ministryKey: catalog.key, planStatus: plan?.status ?? null,
        targets: parsePerformanceValues(plan?.performanceTarget?.values ?? {}, catalog.targets) ?? {},
        reports: (plan?.performanceReports ?? []).flatMap(row => {
          if (!reportStatus(row.status) || row.status === "draft" || !performanceMonth(row.month)) return [];
          return [{month:row.month,status:row.status,values:parsePerformanceValues(row.values,catalog.fields) ?? {}}];
        }),
      };
    });
  });
}
