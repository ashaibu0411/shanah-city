import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ChoirAnnouncementsPage } from "@/components/groups/choir/announcements/ChoirAnnouncementsPage";
import { WorshipStudioRouteFrame } from "@/components/groups/choir/studio-shell/WorshipStudioRouteFrame";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";

export const dynamic = "force-dynamic";

type AnnouncementsPageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupAnnouncementsPage({ params }: AnnouncementsPageProps) {
  const { id } = await params;
  if (id !== SHANAH_WORSHIP_GROUP_ID) {
    notFound();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/groups/${id}/announcements`)}`);
  }

  return (
    <WorshipStudioRouteFrame groupId={id} activeTab="connect" title="Announcements">
      <ChoirAnnouncementsPage groupId={id} />
    </WorshipStudioRouteFrame>
  );
}
