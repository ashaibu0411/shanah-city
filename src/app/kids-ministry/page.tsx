import { MinistryPerformanceLink } from "@/components/vision/MinistryPerformanceLink";
import { curriculumSharePath, curriculumShareRoom } from "@/lib/kids-curriculum-share";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { KidsMinistryPanel } from "@/components/kids/KidsMinistryPanel";
import { MarkFeedRead } from "@/components/notifications/MarkFeedRead";
import { canAccessKidsMinistry } from "@/lib/kids-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";

export default async function KidsMinistryPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; service?: string; tab?: string; room?: string; lesson?: string; section?: string }>;
}) {
  const params = await searchParams;
  const room = params.tab === "curriculum" ? curriculumShareRoom(params.room) : null;
  const lesson = params.tab === "curriculum" && /^week-(0[1-9]|1[0-3])$/.test(params.lesson ?? "") ? params.lesson : undefined;
  const section = params.tab === "curriculum" && ["plan", "story", "prep", "printables", "family"].includes(params.section ?? "") ? params.section : undefined;
  const curriculumReturn = (room ? curriculumSharePath(room) : "/kids-ministry?tab=curriculum") + (lesson ? "&lesson=" + lesson : "") + (section ? "&section=" + section : "");
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    redirect("/sign-in?next=" + encodeURIComponent(params.tab === "curriculum" ? curriculumReturn : params.tab === "lessons" ? "/kids-ministry?tab=lessons" : "/kids-ministry"));
  }

  if (!(await canAccessKidsMinistry(user))) {
    redirect("/groups");
  }

  return (
    <>
      <MarkFeedRead feed="kids" />
      <KidsMinistryPanel initialWeek={params.week} initialService={params.service} initialTab={params.tab} initialCurriculumRoom={room ?? undefined} initialCurriculumWeek={lesson} initialCurriculumSection={section}
        performanceLink={<MinistryPerformanceLink ministry="kids" variant="kids" />} />
    </>
  );
}
