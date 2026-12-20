import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getVisionActor } from "@/lib/vision-center-access-server";
import { prisma } from "@/lib/db";
import { VisionMeetingWorkspace } from "@/components/vision/VisionMeetingWorkspace";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
export const dynamic = "force-dynamic";
export default async function VisionRecordingsPage() {
  const { user, isOwner } = await getVisionActor();
  if (!user) redirect("/sign-in?next=/leadership/vision/recordings");
  const ministries = await visionAccessibleMinistries(user.id, isOwner, {
    includeCares: false,
    requirePastoralRole: !isOwner,
  });
  if (!isOwner && ministries.size === 0) notFound();
  const plans = await prisma.visionPlan.findMany({ where: { year: 2027 }, orderBy: { title: "asc" }, select: {
    id: true, title: true, ministryKey: true, status: true, assignments: { select: { userId: true } },
  } });
  const visiblePlans = isOwner ? plans : plans.filter((plan) => ministries.has(plan.ministryKey));
  const ids = [...new Set(plans.flatMap(p => p.assignments.map(a => a.userId)))];
  const people = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, displayName: true } });
  const names = new Map(people.map(p => [p.id, p.displayName || p.name]));
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
    <Link className="text-sm font-semibold underline" href="/leadership/vision">← Vision Center</Link>
    <VisionMeetingWorkspace plans={visiblePlans.map(p => ({ id: p.id, title: p.title, ministryKey: p.ministryKey, status: p.status, leaders: p.assignments.filter(a => names.has(a.userId)).map(a => ({ id: a.userId, name: names.get(a.userId)! })) }))} />
  </main>;
}
