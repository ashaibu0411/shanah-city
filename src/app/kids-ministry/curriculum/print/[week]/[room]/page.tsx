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
    redirect(`/sign-in?next=${encodeURIComponent(`/kids-ministry/curriculum/print/${week}/${room}`)}`);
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

  return (
    <main className="mx-auto max-w-3xl p-6 print:p-4">
      <header className="border-b pb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-night-600">Shanah Kids · {SHANAH_2027_THEME} 2027</p>
        <h1 className="mt-2 text-2xl font-bold text-night-900">{pack.title}</h1>
        <p className="mt-1 text-sm text-night-700">{pack.date} · {pack.roomLabel} · {pack.passage}</p>
      </header>

      {mode === "worksheet" ? (
        <section className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">Student worksheet</h2>
          <p className="text-sm">{pack.teacherAim}</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {pack.activityPlan.map((item) => <li key={item}>{item}</li>)}
          </ol>
          <div className="rounded border border-dashed p-4 text-sm">
            <p className="font-semibold">My response this week:</p>
            <p className="mt-3 h-16 border-b border-night-300" />
            <p className="mt-3 h-16 border-b border-night-300" />
          </div>
        </section>
      ) : null}

      {mode === "memory" ? (
        <section className="mt-4 space-y-4">
          <h2 className="text-lg font-semibold">Scripture memory card</h2>
          <p className="rounded bg-sand-100 p-3 text-sm font-semibold">{pack.verse}</p>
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

      {pack.teenDifferentiation && ["script", "worksheet", "activity"].includes(mode) && (
        <section className="mt-5 space-y-3 text-sm">
          <h2 className="text-lg font-semibold">Teens — age-specific applications</h2>
          <p>{pack.teenDifferentiation.coreTruth}</p>
          {mode !== "worksheet" && <p>{pack.teenDifferentiation.facilitation}</p>}
          {pack.teenDifferentiation.applications.map((band) => (
            <div key={band.ages} className="break-inside-avoid space-y-2 rounded border p-3">
              <h3 className="font-semibold">Ages {band.ages}</h3>
              <p><strong>Discuss:</strong> {band.discussion}</p>
              <p><strong>Activity:</strong> {band.activity}</p>
              <p><strong>Weekly challenge:</strong> {band.weeklyChallenge}</p>
              {mode === "worksheet" && <div className="h-12 border-b" />}
            </div>
          ))}
        </section>
      )}
      <footer className="mt-8 border-t pt-3 text-xs text-night-600">
        Print-friendly resource for teachers and volunteers. Do not share child-sensitive information on printed copies.
      </footer>
    </main>
  );
}

