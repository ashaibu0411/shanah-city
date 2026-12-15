"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CouplesPrimaryButton, CouplesSecondaryButton } from "@/components/couples/design-system";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";

type LibraryCourse = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  featured: boolean;
  lessonCount: number;
  completed: number;
  partnerCompleted: number;
  saved: number;
  certificate: boolean;
};

type UpcomingCourse = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  lessonCount: number;
};

type Library = {
  preparing: boolean;
  message: string;
  courses: LibraryCourse[];
  featured: LibraryCourse[];
  continueLesson: { courseSlug: string; lessonSlug: string; title: string } | null;
  certificates: { courseSlug: string; title: string; holderName: string; issuedAt: string }[];
  upcomingCatalog?: UpcomingCourse[];
};

type CourseView = {
  slug: string;
  title: string;
  summary: string;
  certificate: { holderName: string; issuedAt: string; title: string } | null;
  lessons: { slug: string; title: string; completed: boolean; partnerCompleted: boolean; saved: boolean }[];
};

type LessonView = {
  courseSlug: string;
  courseTitle: string;
  lesson: {
    title: string;
    scriptureRef: string;
    scriptureText: string;
    teaching: string;
    discussion: string[];
    reflectionPrompt: string;
    assignmentPrompt: string;
    prayers: string[];
    videoUrl: string | null;
  };
  reflection: string;
  assignment: string;
  assignmentShared: boolean;
  partnerSharedAssignment: string;
  completed: boolean;
  partnerCompleted: boolean;
  saved: boolean;
  videoNote: string;
  certificate?: { holderName: string; title: string } | null;
};

function Shell({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return (
    <div className={`${couplesHubPremium.page} couples-hub-typography min-h-full`}>
      <header className="couples-page-header">
        <Link
          href={back}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl font-light transition hover:bg-white/10"
          aria-label="Back"
        >
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center font-[family-name:var(--font-couples-display)] text-[1.05rem] font-semibold tracking-tight">
          {title}
        </h1>
        <span className="h-11 w-11 shrink-0" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">{children}</main>
    </div>
  );
}

const fieldClass =
  "min-h-11 w-full rounded-2xl border border-[var(--couples-border)] bg-white px-3 py-3 text-sm text-[var(--couples-text)]";

async function readJson(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { error: "Could not open Marriage Academy." };
  }
}

function ProgressBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--couples-blush)_16%,#f3e6ea)]">
      <div
        className="h-full rounded-full bg-[var(--couples-midnight)] transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function CouplesAcademy() {
  const [data, setData] = useState<Library | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/couples/academy")
      .then(async (response) => {
        const body = await readJson(response);
        if (!response.ok) {
          throw new Error(typeof body.error === "string" ? body.error : "Could not open Marriage Academy.");
        }
        setData(body as Library);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open Marriage Academy."));
  }, []);

  return (
    <Shell title="Marriage Academy" back="/couples/marriage">
      <section className="rounded-[1.5rem] bg-[var(--couples-midnight)] px-5 py-7 text-[#fff8f4] motion-safe:animate-[couplesFadeIn_280ms_ease-out]">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-200/90">Learn together</p>
        <h2 className="mt-2 font-[family-name:var(--font-couples-display)] text-3xl font-semibold leading-tight">
          Scripture-shaped growth for marriage
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-white/85">
          Twelve courses. Private reflections. Couple discussion. Practical assignments. Courses open only after pastoral
          publication.
        </p>
      </section>

      {error ? <p className="mt-4 text-sm text-[var(--couples-midnight)]">{error}</p> : null}
      {!data && !error ? <p className="mt-4 text-sm text-[var(--couples-muted)]">Opening the library…</p> : null}

      {data?.preparing ? (
        <div className="mt-5 rounded-2xl bg-[color-mix(in_srgb,var(--couples-blush)_12%,white)] px-4 py-4 ring-1 ring-[var(--couples-border)]">
          <p className="text-sm font-semibold text-[var(--couples-midnight)]">Being prepared</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--couples-muted)]">{data.message}</p>
        </div>
      ) : null}

      {data?.continueLesson ? (
        <Link
          className="mt-5 block rounded-[1.35rem] bg-white p-4 ring-1 ring-[var(--couples-border)] transition motion-safe:active:scale-[0.99]"
          href={`/couples/marriage/academy/${data.continueLesson.courseSlug}/${data.continueLesson.lessonSlug}`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-blush)]">Continue learning</p>
          <p className="mt-1 font-[family-name:var(--font-couples-display)] text-xl font-semibold text-[var(--couples-text)]">
            {data.continueLesson.title}
          </p>
        </Link>
      ) : null}

      {data && data.featured.length > 0 ? (
        <section className="mt-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">Featured</h2>
          <CourseList courses={data.featured} />
        </section>
      ) : null}

      {data && data.courses.length > 0 ? (
        <section className="mt-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">Course library</h2>
          <CourseList courses={data.courses} />
        </section>
      ) : null}

      {data?.preparing && data.upcomingCatalog && data.upcomingCatalog.length > 0 ? (
        <section className="mt-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
            Coming courses
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--couples-muted)]">
            Preview only — lesson teaching stays closed until publication is authorized.
          </p>
          <ul className="mt-3 grid gap-3">
            {data.upcomingCatalog.map((course) => (
              <li
                key={course.slug}
                className="rounded-[1.25rem] bg-white p-4 ring-1 ring-[var(--couples-border)]"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-blush)]">
                  {course.category}
                </p>
                <p className="mt-1 font-[family-name:var(--font-couples-display)] text-lg font-semibold text-[var(--couples-text)]">
                  {course.title}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--couples-muted)]">{course.summary}</p>
                <p className="mt-2 text-xs text-[var(--couples-muted)]">{course.lessonCount} lessons · Unpublished</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data && data.certificates.length > 0 ? (
        <section className="mt-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">Certificates</h2>
          <ul className="mt-3 grid gap-2">
            {data.certificates.map((item) => (
              <li key={item.courseSlug} className="rounded-2xl bg-[var(--couples-midnight)] p-4 text-[#fff8f4]">
                <p className="font-[family-name:var(--font-couples-display)] text-lg font-semibold">{item.title}</p>
                <p className="mt-1 text-sm text-white/80">{item.holderName}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Shell>
  );
}

function CourseList({ courses }: { courses: LibraryCourse[] }) {
  return (
    <ul className="mt-3 grid gap-3">
      {courses.map((course) => (
        <li key={course.slug}>
          <Link
            className="block rounded-[1.25rem] bg-white p-4 ring-1 ring-[var(--couples-border)] transition motion-safe:active:scale-[0.99]"
            href={`/couples/marriage/academy/${course.slug}`}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-blush)]">
              {course.category}
            </p>
            <p className="mt-1 font-[family-name:var(--font-couples-display)] text-lg font-semibold text-[var(--couples-text)]">
              {course.title}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--couples-muted)]">{course.summary}</p>
            <ProgressBar value={course.completed} max={course.lessonCount} />
            <p className="mt-2 text-xs text-[var(--couples-muted)]">
              {course.completed} of {course.lessonCount} lessons · Spouse {course.partnerCompleted}
              {course.saved ? ` · ${course.saved} saved` : ""}
              {course.certificate ? " · Certificate" : ""}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CouplesAcademyCourse({ courseSlug }: { courseSlug: string }) {
  const [data, setData] = useState<CourseView | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/couples/academy?course=${encodeURIComponent(courseSlug)}`);
    const body = await readJson(response);
    if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "This course is not available yet.");
    setData(body as CourseView);
  }, [courseSlug]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "This course is not available yet."));
  }, [load]);

  async function invite() {
    setNotice("");
    setError("");
    const response = await fetch("/api/couples/academy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite", courseSlug }),
    });
    const body = await readJson(response);
    if (!response.ok) setError(typeof body.error === "string" ? body.error : "Could not send the invitation.");
    else setNotice("Invitation recorded. Your spouse will see a generic alert.");
  }

  const completedCount = data?.lessons.filter((lesson) => lesson.completed).length ?? 0;

  return (
    <Shell title={data?.title ?? "Course"} back="/couples/marriage/academy">
      {error ? <p className="text-sm text-[var(--couples-midnight)]">{error}</p> : null}
      {data ? (
        <>
          <p className="text-base leading-relaxed text-[var(--couples-muted)]">{data.summary}</p>
          <ProgressBar value={completedCount} max={data.lessons.length} />
          <p className="mt-2 text-xs text-[var(--couples-muted)]">
            {completedCount} of {data.lessons.length} lessons complete
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <CouplesPrimaryButton onClick={() => void invite()}>Invite spouse</CouplesPrimaryButton>
            <Link
              href="/couples/marriage/academy"
              className="inline-flex min-h-11 items-center justify-center rounded-2xl px-4 text-sm font-semibold text-[var(--couples-midnight)] ring-1 ring-[var(--couples-border)]"
            >
              Back to Academy
            </Link>
          </div>
          {notice ? <p className="mt-3 text-sm text-[var(--couples-muted)]">{notice}</p> : null}
          {data.certificate ? (
            <section className="mt-5 rounded-[1.25rem] bg-[var(--couples-midnight)] p-4 text-[#fff8f4]">
              <p className="text-xs uppercase tracking-[0.14em] text-rose-200/90">Certificate</p>
              <p className="mt-1 font-[family-name:var(--font-couples-display)] text-xl font-semibold">
                {data.certificate.title}
              </p>
              <p className="mt-1 text-sm text-white/80">{data.certificate.holderName}</p>
            </section>
          ) : null}
          <ol className="mt-5 grid gap-2">
            {data.lessons.map((lesson, index) => (
              <li key={lesson.slug}>
                <Link
                  className="block rounded-2xl bg-white p-4 ring-1 ring-[var(--couples-border)]"
                  href={`/couples/marriage/academy/${courseSlug}/${lesson.slug}`}
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--couples-muted)]">
                    Lesson {index + 1}
                  </p>
                  <p className="mt-1 font-semibold text-[var(--couples-text)]">{lesson.title}</p>
                  <p className="mt-1 text-sm text-[var(--couples-muted)]">
                    {lesson.completed ? "Completed" : "Not completed"}
                    {lesson.partnerCompleted ? " · Spouse completed" : ""}
                    {lesson.saved ? " · Saved" : ""}
                  </p>
                </Link>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </Shell>
  );
}

export function CouplesAcademyLesson({ courseSlug, lessonSlug }: { courseSlug: string; lessonSlug: string }) {
  const [data, setData] = useState<LessonView | null>(null);
  const [reflection, setReflection] = useState("");
  const [assignment, setAssignment] = useState("");
  const [shared, setShared] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(
      `/api/couples/academy?course=${encodeURIComponent(courseSlug)}&lesson=${encodeURIComponent(lessonSlug)}`,
    );
    const body = await readJson(response);
    if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "This lesson is not available yet.");
    const lessonBody = body as LessonView;
    setData(lessonBody);
    setReflection(lessonBody.reflection ?? "");
    setAssignment(lessonBody.assignment ?? "");
    setShared(Boolean(lessonBody.assignmentShared));
  }, [courseSlug, lessonSlug]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "This lesson is not available yet."));
  }, [load]);

  async function post(payload: Record<string, unknown>, ok: string) {
    setError("");
    setNotice("");
    const response = await fetch("/api/couples/academy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseSlug, lessonSlug, ...payload }),
    });
    const body = await readJson(response);
    if (!response.ok) {
      setError(typeof body.error === "string" ? body.error : "Could not save.");
      return;
    }
    setData(body as LessonView);
    setNotice(ok);
  }

  const lesson = data?.lesson;

  return (
    <Shell title={lesson?.title ?? "Lesson"} back={`/couples/marriage/academy/${courseSlug}`}>
      {error ? <p className="text-sm text-[var(--couples-midnight)]">{error}</p> : null}
      {lesson ? (
        <article className="grid gap-6 motion-safe:animate-[couplesFadeIn_280ms_ease-out]">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-blush)]">
            {data?.courseTitle}
          </p>

          <section className="rounded-[1.25rem] bg-[color-mix(in_srgb,var(--couples-blush)_10%,white)] px-4 py-5 ring-1 ring-[var(--couples-border)]">
            <h2 className="font-[family-name:var(--font-couples-display)] text-xl font-semibold text-[var(--couples-midnight)]">
              {lesson.scriptureRef}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--couples-text)]">{lesson.scriptureText}</p>
          </section>

          {lesson.videoUrl ? (
            <p className="text-sm">
              <a className="font-semibold text-[var(--couples-midnight)] underline" href={lesson.videoUrl}>
                Approved video
              </a>
            </p>
          ) : (
            <p className="text-sm text-[var(--couples-muted)]">{data?.videoNote}</p>
          )}

          <section>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">Teaching</h2>
            <p className="mt-3 whitespace-pre-wrap text-base leading-relaxed text-[var(--couples-text)]">
              {lesson.teaching}
            </p>
          </section>

          <section>
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Couple discussion
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-base leading-relaxed text-[var(--couples-text)]">
              {lesson.discussion.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>

          <form
            className="grid gap-3 rounded-[1.25rem] bg-white p-4 ring-1 ring-[var(--couples-border)]"
            onSubmit={(event) => {
              event.preventDefault();
              void post({ action: "reflect", body: reflection }, "Reflection saved. It is not shared.");
            }}
          >
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Private reflection
            </h2>
            <p className="text-sm leading-relaxed text-[var(--couples-muted)]">
              {lesson.reflectionPrompt} This stays with you — not your spouse, not content editors.
            </p>
            <textarea
              className={`${fieldClass} min-h-28`}
              value={reflection}
              onChange={(event) => setReflection(event.target.value)}
              aria-label="Private reflection"
            />
            <div className="flex flex-wrap gap-2">
              <CouplesPrimaryButton type="submit">Save reflection</CouplesPrimaryButton>
              <CouplesSecondaryButton onClick={() => setReflection(data?.reflection ?? "")}>
                Cancel
              </CouplesSecondaryButton>
            </div>
          </form>

          <form
            className="grid gap-3 rounded-[1.25rem] bg-white p-4 ring-1 ring-[var(--couples-border)]"
            onSubmit={(event) => {
              event.preventDefault();
              void post(
                { action: "assign", body: assignment, shared },
                shared ? "Assignment saved and offered to your spouse." : "Assignment saved for you.",
              );
            }}
          >
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
              Practical assignment
            </h2>
            <p className="text-sm leading-relaxed text-[var(--couples-muted)]">{lesson.assignmentPrompt}</p>
            <textarea
              className={`${fieldClass} min-h-28`}
              value={assignment}
              onChange={(event) => setAssignment(event.target.value)}
              aria-label="Practical assignment"
            />
            <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--couples-text)]">
              <input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />
              Offer this assignment to my spouse
            </label>
            {data?.partnerSharedAssignment ? (
              <p className="text-sm leading-relaxed text-[var(--couples-text)]">
                Your spouse shared: {data.partnerSharedAssignment}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <CouplesPrimaryButton type="submit">Save assignment</CouplesPrimaryButton>
              <CouplesSecondaryButton
                onClick={() => {
                  setAssignment(data?.assignment ?? "");
                  setShared(Boolean(data?.assignmentShared));
                }}
              >
                Cancel
              </CouplesSecondaryButton>
            </div>
          </form>

          <section className="rounded-[1.25rem] bg-[color-mix(in_srgb,var(--couples-gold-light)_45%,white)] px-4 py-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">Prayer</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-[var(--couples-text)]">
              {lesson.prayers.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <div className="flex flex-wrap gap-2">
            <CouplesSecondaryButton
              onClick={() =>
                void post(
                  { action: "save", saved: !data?.saved },
                  data?.saved ? "Removed from saved lessons." : "Lesson saved.",
                )
              }
            >
              {data?.saved ? "Unsave" : "Save lesson"}
            </CouplesSecondaryButton>
            <CouplesPrimaryButton
              onClick={() => void post({ action: "complete" }, "Lesson marked complete.")}
              disabled={data?.completed}
            >
              {data?.completed ? "Completed" : "Mark complete"}
            </CouplesPrimaryButton>
          </div>
          {data?.partnerCompleted ? (
            <p className="text-sm text-[var(--couples-muted)]">Your spouse has completed this lesson.</p>
          ) : null}
          {data?.completed ? (
            <p className="rounded-2xl bg-[var(--couples-midnight)] px-4 py-3 text-sm text-white/90">
              Well done. Keep growing in Scripture and practice — without comparison or score.
            </p>
          ) : null}
          {notice ? <p className="text-sm text-[var(--couples-muted)]">{notice}</p> : null}
        </article>
      ) : null}
    </Shell>
  );
}
