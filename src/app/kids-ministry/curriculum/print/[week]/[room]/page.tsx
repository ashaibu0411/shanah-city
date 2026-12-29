import Image from "next/image";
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

type PrintPageProps = {
  params: Promise<{ week: string; room: string }>;
  searchParams: Promise<{ resource?: string }>;
};

export default async function KidsCurriculumPrintablePage({ params, searchParams }: PrintPageProps) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const { week, room } = await params;
  const { resource } = await searchParams;

  if (!user) {
    redirect(`/sign-in?next=${encodeURIComponent(`/kids-ministry/curriculum/print/${week}/${room}${resource ? "?resource=" + encodeURIComponent(resource) : ""}`)}`);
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
  const mode = resource ?? "script";
  const backHref = `/kids-ministry?tab=curriculum&room=${room.toLowerCase()}&lesson=${week.toLowerCase()}&section=printables`;
  if (!["script", "worksheet", "memory", "activity", "coloring"].includes(mode) || (mode === "coloring" && !pack.coloring)) redirect(backHref);
  if (mode === "coloring" && pack.coloring) {
    return (
      <div className="curriculum-print-page">
        <CurriculumPrintActions backHref={backHref} downloadHref={pack.coloring.download} />
        <article className="curriculum-paper curriculum-coloring-paper" aria-label="Printable coloring page">
          <h1 className="sr-only">{pack.title} — coloring page</h1>
          <Image src={pack.coloring.preview} width={612} height={792} unoptimized className="curriculum-coloring-preview" alt={pack.title + " — Bible story coloring sheet"} />
        </article>
      </div>
    );
  }

  return (
    <div className="curriculum-print-page">
      <CurriculumPrintActions backHref={backHref} />
      <article className="curriculum-paper">
      <header className="border-b pb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-night-600">{pack.teenStudy ? "Shanah Teens" : "Shanah Kids"} · {SHANAH_2027_THEME} 2027</p>
        <h1 className="mt-2 text-2xl font-bold text-night-900">{pack.title}</h1>
        <p className="mt-1 text-sm text-night-700">{pack.date} · {pack.roomLabel} · {pack.passage}</p>
      </header>

      {mode === "worksheet" ? (
        <section className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">{pack.teenStudy ? "Teen Scripture study worksheet · Ages 12–19" : "Student worksheet"}</h2>
          <p className="text-sm">{pack.teacherAim}</p>
          {pack.teenStudy ? (
            <div className="space-y-4 text-sm">
              <p><strong>Read:</strong> {pack.passage}</p>
              <p><strong>Observe:</strong> What stands out in the passage?</p>
              <div className="curriculum-write-line"/><div className="curriculum-write-line"/>
              <p><strong>Discuss:</strong> {pack.question}</p>
              <div className="curriculum-write-line"/><div className="curriculum-write-line"/>
              <p><strong>Case:</strong> {pack.teenStudy.caseStudy}</p>
              <p>{pack.teenStudy.activity}</p>
              <div className="curriculum-write-line"/><div className="curriculum-write-line"/>
              <p><strong>Weekly challenge:</strong> {pack.teenStudy.weeklyChallenge}</p>
              <div className="curriculum-write-line"/>
              <p>Keep personal reflections private. You may use fictional examples.</p>
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              <p><strong>Activity:</strong> {pack.activityPlan[0]}</p>
              <p><strong>Talk about the story:</strong> {pack.question}</p>
              {roomIndex === 0 ? <p>Adult-guided: invite the child to point, name or scribble. Use age-safe supplies and supervision.</p> : roomIndex === 1 ? <p>Draw something from today's Bible story and tell your teacher what you drew.</p> : <p>Draw or write a response to the Bible story. Explain one way you can live out the lesson.</p>}
              <div className="curriculum-drawing-space" aria-label="Blank drawing and response space"/>
              {roomIndex === 2 && <><p><strong>My action this week:</strong></p><div className="curriculum-write-line"/><div className="curriculum-write-line"/></>}
              {pack.coloring && <p className="print:hidden"><a href={pack.coloring.href} className="underline">Open the illustrated coloring page</a></p>}
            </div>
          )}
        </section>
      ) : null}

      {mode === "memory" ? (
        <section className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">Scripture memory card</h2>
          <p className="rounded border p-3 text-sm font-semibold">{pack.verse}</p>
          <p className="text-sm">{pack.verseIdea}</p>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {pack.scriptureMemoryExercises.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ) : null}

      {mode === "activity" ? (
        <section className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">Activity instructions</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {pack.activityPlan.map((item) => <li key={item}>{item}</li>)}
          </ol>
          <h3 className="text-base font-semibold">Preparation checklist</h3>
          <ul className="list-disc space-y-2 pl-5 text-sm">
            {pack.prepChecklist.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ) : null}

      {mode === "script" ? (
        <section className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">Teacher script</h2>
          <p className="text-sm">{pack.openingScript}</p>
          <ol className="list-decimal space-y-3 pl-5 text-sm">
            {pack.teacherScript.map((segment) => (
              <li key={segment.title}>
                <p className="font-semibold">{segment.title} ({segment.minutes} min)</p>
                <p>{segment.guidance}</p>
              </li>
            ))}
          </ol>
          {pack.youthFormationFocus ? (
            <>
              <h3 className="text-base font-semibold">Youth formation focus</h3>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                {pack.youthFormationFocus.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {pack.teenStudy && (mode === "script" || mode === "activity") && (
        <section className="mt-5 space-y-3 text-sm">
          <h2 className="text-lg font-semibold">One shared Teens lesson · Ages 12–19</h2>
          <p><strong>Core truth:</strong> {pack.teenStudy.coreTruth}</p>
          <p><strong>Case:</strong> {pack.teenStudy.caseStudy}</p>
          <p><strong>Group activity:</strong> {pack.teenStudy.activity}</p>
          <p><strong>Weekly challenge:</strong> {pack.teenStudy.weeklyChallenge}</p>
          <p>Watch the optional BibleProject study video in the lesson library. Preview it first. Keep discussion supervised and voluntary; never require private disclosures or assign learners supervisory roles.</p>
        </section>
      )}
      <footer className="mt-8 border-t pt-3 text-xs text-night-600">
        Print-friendly resource for teachers and volunteers. Do not share child-sensitive information on printed copies.
      </footer>
    </article>
    </div>
  );
}

