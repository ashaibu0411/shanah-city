import { MinistryPerformanceLink } from "@/components/vision/MinistryPerformanceLink";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { WorshipPlannerPanel } from "@/components/worship/WorshipPlannerPanel";
import { MarkFeedRead } from "@/components/notifications/MarkFeedRead";
import { PageHeader } from "@/components/ui";
import { canAccessWorshipPlanner, canManageWorshipPlan } from "@/lib/worship-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function WorshipPlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; time?: string; song?: string; tab?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=/worship");
  }

  if (!(await canAccessWorshipPlanner(user))) {
    redirect("/groups");
  }

  const canManage = await canManageWorshipPlan(user);

  if (!canManage && params.date?.trim() && !params.tab) {
    const serviceParams = new URLSearchParams({
      date: params.date.trim(),
      time: params.time?.trim() || "10:00",
    });
    if (params.song?.trim()) {
      serviceParams.set("song", params.song.trim());
    }
    redirect(`/worship/service?${serviceParams.toString()}`);
  }

  return (
    <>
      <PageHeader
        eyebrow="Shanah City Worship"
        title="Worship planner"
        description="Plan setlists, track team readiness, store charts, and share rehearsal notes for each service."
        sectionIndex={0}
        accentWord="planner"
      />
      <MinistryPerformanceLink ministry="worship" />
      <MarkFeedRead feed="worship" />
      <Suspense fallback={<p className="text-sm text-night-500">Loading worship planner…</p>}>
        <WorshipPlannerPanel
          initialDate={params.date}
          initialTime={params.time}
          initialSongId={params.song}
          initialTab={params.tab}
        />
      </Suspense>
    </>
  );
}
