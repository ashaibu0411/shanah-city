import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { WorshipMoreHubPage } from "@/components/groups/choir/studio-shell/WorshipMoreHubPage";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { getGroupDetail } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";

export const dynamic = "force-dynamic";

type MorePageProps = {
  params: Promise<{ id: string }>;
};

export default async function GroupMoreHubPage({ params }: MorePageProps) {
  const { id } = await params;
  if (id !== SHANAH_WORSHIP_GROUP_ID) {
    notFound();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/groups/${id}/more`)}`);
  }

  const group = await getGroupDetail(id, user.id);
  if (!group?.isMember) {
    redirect(`/groups/${id}`);
  }
  if (await isMemberTrainingRequired(user.id, group)) {
    redirect(`/groups/${id}?training=required`);
  }

  const isLeader =
    Boolean(group.isAdmin || group.isAssistantLeader) || (await canManageAsAdmin(user));

  return <WorshipMoreHubPage groupId={id} isLeader={isLeader} />;
}
