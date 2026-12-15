"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";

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

type Library = {
  preparing: boolean;
  message: string;
  courses: LibraryCourse[];
  featured: LibraryCourse[];
  continueLesson: { courseSlug: string; lessonSlug: string; title: string } | null;
  certificates: { courseSlug: string; title: string; holderName: string; issuedAt: string }[];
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
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] text-white couples-page-header">
        <Link href={back} className="flex h-11 min-w-11 items-center justify-center text-2xl" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">{title}</h1>
        <Link href={back} className="flex h-11 min-w-11 items-center justify-center text-sm" aria-label="Close">
          Close
        </Link>
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">{children}</main>
    </div>
  );
}

const fieldClass = "min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2 text-base text-[var(--couples-text)]";

async function readJson(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { error: "Could not open Marriage Academy." };
  }
}

export function CouplesAcademy() {
  const [data, setData] = useState<Library | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/couples/academy")
      .then(async (response) => {
        const body = await readJson(response);
        if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "Could not open Marriage Academy.");
        setData(body as Library);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open Marriage Academy."));
  }, []);

  return (
    <Shell title="Marriage Academy" back="/couples/marriage">
      <p className="text-base leading-relaxed text-[var(--couples-muted)]">
        Learn on your own or with your spouse. A private reflection stays with the person who wrote it.
      </p>
      {error ? <p className="mt-3 text-sm text-[var(--couples-text)]">{error}</p> : null}
      {!data && !error ? <p className="mt-4 text-sm text-[var(--couples-muted)]">Opening the library…</p> : null}
      {data?.preparing ? <p className="mt-4 text-base leading-relaxed">{data.message}</p> : null}
      {data?.continueLesson ? (
        <Link className="mt-4 block rounded-2xl border border-[var(--couples-border)] bg-[var(--couples-ivory)] p-4" href={`/couples/marriage/academy/${data.continueLesson.courseSlug}/${data.continueLesson.lessonSlug}`}>
          <p className="text-sm text-[var(--couples-muted)]">Continue learning</p>
          <p className="mt-1 text-base font-semibold">{data.continueLesson.title}</p>
        </Link>
      ) : null}
      {data && data.featured.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-base font-semibold">Featured</h2>
          <CourseList courses={data.featured} />
        </section>
      ) : null}
      {data && data.courses.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-base font-semibold">Course library</h2>
          <CourseList courses={data.courses} />
        </section>
      ) : null}
      {data && data.certificates.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-base font-semibold">Certificates</h2>
          <ul className="mt-2 grid gap-2">
            {data.certificates.map((item) => (
              <li key={item.courseSlug} className="rounded-2xl border border-[var(--couples-border)] p-4">
                <p className="font-semibold">{item.title}</p>
                <p className="mt-1 text-sm text-[var(--couples-muted)]">{item.holderName}</p>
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
    <ul className="mt-2 grid gap-3">
      {courses.map((course) => (
        <li key={course.slug}>
          <Link className="block rounded-2xl border border-[var(--couples-border)] p-4" href={`/couples/marriage/academy/${course.slug}`}>
            <p className="text-sm capitalize text-[var(--couples-muted)]">{course.category}</p>
            <p className="mt-1 text-base font-semibold">{course.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--couples-muted)]">{course.summary}</p>
            <p className="mt-2 text-sm">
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
    else setNotice("Invitation recorded. A phone alert is not the same as a displayed notification.");
  }

  return (
    <Shell title={data?.title ?? "Course"} back="/couples/marriage/academy">
      {error ? <p className="text-sm">{error}</p> : null}
      {data ? (
        <>
          <p className="text-base leading-relaxed text-[var(--couples-muted)]">{data.summary}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white" onClick={() => void invite()}>
              Invite spouse
            </button>
            <Link className="inline-flex min-h-11 items-center rounded-xl border border-[var(--couples-border)] px-4 text-sm" href="/couples/marriage/academy">
              Cancel
            </Link>
          </div>
          {notice ? <p className="mt-3 text-sm">{notice}</p> : null}
          {data.certificate ? (
            <section className="mt-5 rounded-2xl border border-[var(--couples-border)] bg-[var(--couples-ivory)] p-4">
              <p className="text-sm text-[var(--couples-muted)]">Certificate</p>
              <p className="mt-1 font-semibold">{data.certificate.title}</p>
              <p className="mt-1 text-sm">{data.certificate.holderName}</p>
            </section>
          ) : null}
          <ol className="mt-5 grid gap-2">
            {data.lessons.map((lesson, index) => (
              <li key={lesson.slug}>
                <Link className="block rounded-2xl border border-[var(--couples-border)] p-4" href={`/couples/marriage/academy/${courseSlug}/${lesson.slug}`}>
                  <p className="text-sm text-[var(--couples-muted)]">Lesson {index + 1}</p>
                  <p className="mt-1 font-semibold">{lesson.title}</p>
                  <p className="mt-1 text-sm">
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
    const response = await fetch(`/api/couples/academy?course=${encodeURIComponent(courseSlug)}&lesson=${encodeURIComponent(lessonSlug)}`);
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
      {error ? <p className="text-sm">{error}</p> : null}
      {lesson ? (
        <article className="grid gap-5">
          <p className="text-sm text-[var(--couples-muted)]">{data?.courseTitle}</p>
          <section>
            <h2 className="text-base font-semibold">{lesson.scriptureRef}</h2>
            <p className="mt-2 text-base leading-relaxed">{lesson.scriptureText}</p>
          </section>
          {lesson.videoUrl ? (
            <p className="text-sm">
              <a className="underline" href={lesson.videoUrl}>Approved video</a>
            </p>
          ) : (
            <p className="text-sm text-[var(--couples-muted)]">{data?.videoNote}</p>
          )}
          <section>
            <h2 className="text-base font-semibold">Teaching</h2>
            <p className="mt-2 whitespace-pre-wrap text-base leading-relaxed">{lesson.teaching}</p>
          </section>
          <section>
            <h2 className="text-base font-semibold">Discussion</h2>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-base leading-relaxed">
              {lesson.discussion.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </section>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void post({ action: "reflect", body: reflection }, "Reflection saved. It is not shared.");
            }}
          >
            <h2 className="text-base font-semibold">Private reflection</h2>
            <p className="text-sm text-[var(--couples-muted)]">{lesson.reflectionPrompt} This stays with you. It is not shown to your spouse or to content editors.</p>
            <textarea className={`${fieldClass} min-h-28`} value={reflection} onChange={(event) => setReflection(event.target.value)} aria-label="Private reflection" />
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white">Save</button>
              <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] px-4 text-sm" onClick={() => setReflection(data?.reflection ?? "")}>Cancel</button>
            </div>
          </form>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void post({ action: "assign", body: assignment, shared }, shared ? "Assignment saved and offered to your spouse." : "Assignment saved for you.");
            }}
          >
            <h2 className="text-base font-semibold">Practical assignment</h2>
            <p className="text-sm leading-relaxed text-[var(--couples-muted)]">{lesson.assignmentPrompt}</p>
            <textarea className={`${fieldClass} min-h-28`} value={assignment} onChange={(event) => setAssignment(event.target.value)} aria-label="Practical assignment" />
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={shared} onChange={(event) => setShared(event.target.checked)} />
              Offer this assignment to my spouse
            </label>
            {data?.partnerSharedAssignment ? <p className="text-sm leading-relaxed">Your spouse shared: {data.partnerSharedAssignment}</p> : null}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white">Save</button>
              <button
                type="button"
                className="min-h-11 rounded-xl border border-[var(--couples-border)] px-4 text-sm"
                onClick={() => {
                  setAssignment(data?.assignment ?? "");
                  setShared(Boolean(data?.assignmentShared));
                }}
              >
                Cancel
              </button>
            </div>
          </form>
          <section>
            <h2 className="text-base font-semibold">Prayer</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-base leading-relaxed">
              {lesson.prayers.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-xl border border-[var(--couples-border)] px-4 text-sm" onClick={() => void post({ action: "save", saved: !data?.saved }, data?.saved ? "Removed from saved lessons." : "Lesson saved.")}>
              {data?.saved ? "Unsave" : "Save lesson"}
            </button>
            <button type="button" className="min-h-11 rounded-xl bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white" onClick={() => void post({ action: "complete" }, "Lesson marked complete.")} disabled={data?.completed}>
              {data?.completed ? "Completed" : "Mark complete"}
            </button>
          </div>
          {data?.partnerCompleted ? <p className="text-sm text-[var(--couples-muted)]">Your spouse has completed this lesson.</p> : null}
          {notice ? <p className="text-sm">{notice}</p> : null}
        </article>
      ) : null}
    </Shell>
  );
}
