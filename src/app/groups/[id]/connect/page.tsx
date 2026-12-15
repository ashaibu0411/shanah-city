import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ChoirTeamConnectPage } from "@/components/groups/choir/connect/ChoirTeamConnectPage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { getGroupDetail } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";

export const dynamic = "force-dynamic";

type ConnectPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupTeamConnectPage({ params }: ConnectPageProps) {
  const { id } = await params;
  if (id !== SHANAH_WORSHIP_GROUP_ID) {
    notFound();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/groups/${id}/connect`)}`);
  }

  const group = await getGroupDetail(id, user.id);
  if (!group?.isMember) {
    redirect(`/groups/${id}`);
  }
  if (await isMemberTrainingRequired(user.id, group)) {
    redirect(`/groups/${id}?training=required`);
  }

  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="connect" title="Connect">
      <Suspense fallback={<div className="py-6 text-sm text-[var(--choir-muted)]">Loading Team Connect…</div>}>
        <ChoirTeamConnectPage groupId={id} />
      </Suspense>
    </WorshipStudioRouteFrame>
  );
}
