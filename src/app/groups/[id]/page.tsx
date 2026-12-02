import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { GroupDetailView } from "@/components/groups/GroupDetailView";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getGroupDetail } from "@/lib/group-server";
import { enrichGroupDetailWithReadiness } from "@/lib/ministry-readiness-server";
import { SHANAH_POWER_COUPLES_GROUP_ID } from "@/lib/church-groups";
import { isFollowUpGroup } from "@/lib/follow-up-types";

export const dynamic = "force-dynamic";

type GroupDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    chat?: string;
    report?: string;
    calendar?: string;
    resources?: string;
    prayer?: string;
    mentors?: string;
    growth?: string;
    info?: string;
    manage?: string;
    guests?: string;
    polls?: string;
    training?: string;
    rosterDate?: string;
    rosterTime?: string;
  }>;
};

export default async function GroupDetailPage({ params, searchParams }: GroupDetailPageProps) {
  const { id } = await params;
  const {
    chat,
    report,
    calendar,
    resources,
    prayer,
    mentors,
    growth,
    info,
    manage,
    guests,
    polls,
    training,
    rosterDate,
    rosterTime,
  } = await searchParams;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const group = await enrichGroupDetailWithReadiness(await getGroupDetail(id, user?.id), user?.id);

  if (!group) {
    notFound();
  }

  if (guests === "1" && isFollowUpGroup(group)) {
    redirect("/follow-up/guests");
  }

  const isPowerCouples = group.id === SHANAH_POWER_COUPLES_GROUP_ID;
  const rosterDeepLink = Boolean(rosterDate?.trim() || rosterTime?.trim());
  const openManage = manage === "1" || rosterDeepLink;
  const powerCouplesOpenManage = isPowerCouples && openManage && rosterDeepLink;

  return (
    <GroupDetailView
      initialGroup={group}
      autoStartTraining={training === "1"}
      rosterDate={rosterDate?.trim()}
      rosterTime={rosterTime?.trim()}
      initialSection={
        chat === "1"
          ? "chat"
          : guests === "1"
            ? "guests"
            : report === "1"
              ? "report"
              : calendar === "1"
                ? "calendar"
                : resources === "1"
                  ? "resources"
                  : prayer === "1"
                    ? "prayer"
                    : mentors === "1"
                      ? "mentors"
                      : growth === "1"
                        ? "growth"
                        : info === "1"
                          ? "info"
                          : polls === "1"
                            ? "polls"
                            : openManage && (!isPowerCouples || powerCouplesOpenManage)
                              ? "manage"
                              : "overview"
      }
    />
  );
}
