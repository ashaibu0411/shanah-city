import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { getGroupDetail } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";

export const dynamic = "force-dynamic";

type SearchPageProps = {
  params: Promise<{ id: string }>;
};

/** Sprint B shell stub — full permission-scoped search lands in Sprint C. */
export default async function GroupWorshipSearchPage({ params }: SearchPageProps) {
  const { id } = await params;
  if (id !== SHANAH_WORSHIP_GROUP_ID) {
    notFound();
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/groups/${id}/search`)}`);
  }

  const group = await getGroupDetail(id, user.id);
  if (!group?.isMember) {
    redirect(`/groups/${id}`);
  }
  if (await isMemberTrainingRequired(user.id, group)) {
    redirect(`/groups/${id}?training=required`);
  }

  return (
    <WorshipStudioShell groupId={id} activeTab="home" title="Search" showSearch={false}>
      <p className="choir-section-label">Worship search</p>
      <h2 className="choir-section-heading" style={{ fontSize: "1.35rem", marginTop: "0.35rem" }}>
        Search
      </h2>
      <p className="worship-studio-lede">
        Permission-scoped worship search with first-character matching ships in the next Studio sprint.
      </p>
    </WorshipStudioShell>
  );
}
