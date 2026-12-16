import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ChoirTeamReadinessPanel } from "@/components/groups/choir/studio/ChoirTeamReadinessPanel";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { assertCanViewTeamReadiness } from "@/lib/choir-team-readiness-server";

export const dynamic = "force-dynamic";

type TeamReadinessPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ planKey?: string; tab?: string }>;
};

export default async function GroupTeamReadinessPage({
  params,
  searchParams,
}: TeamReadinessPageProps) {
  const { id } = await params;
  if (id !== SHANAH_WORSHIP_GROUP_ID) {
    notFound();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/groups/${id}/team-readiness`)}`);
  }

  if (!(await assertCanViewTeamReadiness(user))) {
    redirect(`/groups/${id}`);
  }

  const query = await searchParams;
  const planKey = query.planKey?.includes("|") ? query.planKey : null;
  const initialTab = query.tab === "settings" ? "settings" : "overview";

  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="more" title="Team readiness">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading team readiness…</div>}>
        <ChoirTeamReadinessPanel
          groupId={id}
          initialPlanKey={planKey}
          initialTab={initialTab}
        />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
