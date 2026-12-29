import { CurriculumPrintActions } from "@/components/kids/CurriculumPrintActions";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { canAccessKidsMinistry } from "@/lib/kids-access-server";
import {
  buildClassroomResourcePack,
  curriculumRoomIndexBySlug,
  curriculumWeekBySlug,
  SHANAH_2027_THEME,
} from "@/lib/kids-curriculum-resource-pack";

export const dynamic = "force-dynamic";

type ParentPageProps = {
  params: Promise<{ week: string; room: string }>;
};

export default async function KidsCurriculumParentTakeHomePage({ params }: ParentPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const { week, room } = await params;

  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/kids-ministry/curriculum/parent/${week}/${room}`)}`);
  }
  if (!(await canAccessKidsMinistry(user))) {
    redirect("/groups");
  }

  const weekInfo = curriculumWeekBySlug(week);
  const roomIndex = curriculumRoomIndexBySlug(room);
  if (!weekInfo || roomIndex === null) {
    redirect("/kids-ministry?tab=curriculum");
  }

  const pack = buildClassroomResourcePack(weekInfo.weekIndex, roomIndex);

  return (
    <div className="curriculum-print-page">
      <CurriculumPrintActions backHref={`/kids-ministry?tab=curriculum&room=${room.toLowerCase()}&lesson=${week.toLowerCase()}&section=family`} />
      <article className="curriculum-paper">
      <header className="border-b pb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-night-600">{pack.teenStudy ? "Shanah Teens" : "Shanah Kids"} Family Resource · {SHANAH_2027_THEME} 2027</p>
        <h1 className="mt-2 text-2xl font-bold text-night-900">{pack.parentTakeHome.title}</h1>
        <p className="mt-1 text-sm text-night-700">{pack.roomLabel} · {pack.passage}</p>
      </header>

      <section className="mt-4 space-y-4 text-sm">
        <p>{pack.parentTakeHome.summary}</p>
        <div className="rounded border p-3">
          <p className="font-semibold">Memory verse</p>
          <p>{pack.verse}</p>
          <p className="mt-1 text-night-700">{pack.verseIdea}</p>
        </div>
        <div>
          <p className="font-semibold">Family memory practice</p>
          <p>{pack.parentTakeHome.memoryPractice}</p>
        </div>
        <div>
          <p className="font-semibold">Prayer prompt</p>
          <p>{pack.parentTakeHome.prayerPrompt}</p>
        </div>
        <div>
          <p className="font-semibold">Family discipleship action</p>
          <p>{pack.parentTakeHome.familyAction}</p>
        </div>
        <div>
          <p className="font-semibold">Talk together this week</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>{pack.teenStudy ? pack.question : "What did you learn about God from this story?"}</li>
            <li>How can we live this lesson at home this week?</li>
            <li>Who can we pray for as a family?</li>
          </ul>
        </div>
      </section>

      <footer className="mt-8 border-t pt-3 text-xs text-night-600">
        Shared by {pack.teenStudy ? "Shanah Teens" : "Shanah Kids"} to support parent discipleship at home. No automated parent communication is sent by opening this page.
      </footer>
    </article>
    </div>
  );
}

