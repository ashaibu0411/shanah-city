import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getVisionActor } from "@/lib/vision-center-access-server";
import { prisma } from "@/lib/db";
import { VisionMeetingWorkspace } from "@/components/vision/VisionMeetingWorkspace";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { canAccessMeeting } from "@/lib/vision-meeting-policy";
import { VisionLeadershipNav } from "@/components/vision/VisionLeadershipNav";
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
  const meetingCandidates = await prisma.visionLeadershipMeeting.findMany({
    where: isOwner ? {} : { ministryKey: { in: [...ministries] } },
    select: {
      approvedAt: true,
      createdById: true,
      ministryKey: true,
      participants: true,
      actions: { select: { dueOn: true, status: true } },
    },
  });
  const meetings = meetingCandidates.filter((item) => canAccessMeeting(item, user.id, isOwner));
  const today = new Date().toISOString().slice(0, 10);
  const pendingApprovals = meetings.filter((item) => !item.approvedAt).length;
  const openActions = meetings.reduce(
    (sum, item) => sum + item.actions.filter((action) => action.status !== "released").length,
    0,
  );
  const overdue = meetings.reduce(
    (sum, item) => sum + item.actions.filter((action) => action.status !== "released" && action.dueOn < today).length,
    0,
  );
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
    <Link className="text-sm font-semibold underline" href="/leadership/vision">← Vision Center</Link>
    <VisionLeadershipNav
      active="meetings"
      metrics={{
        ministries: visiblePlans.length,
        overdue,
        pendingApprovals,
        openActions,
      }}
    />
    <VisionMeetingWorkspace plans={visiblePlans.map(p => ({ id: p.id, title: p.title, ministryKey: p.ministryKey, status: p.status, leaders: p.assignments.filter(a => names.has(a.userId)).map(a => ({ id: a.userId, name: names.get(a.userId)! })) }))} />
  </main>;
}
