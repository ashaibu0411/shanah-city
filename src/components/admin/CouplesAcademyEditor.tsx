"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";

type Lesson = { id: string; slug: string; title: string; status: string; ready: boolean; videoUrl: string | null; sortOrder: number };
type Course = {
  slug: string;
  title: string;
  summary: string;
  category: string;
  status: string;
  featured: boolean;
  scheduled: boolean;
  certificateTitle: string;
  publishAt: string | null;
  lessons: Lesson[];
};

const inputClass = "min-h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm text-inherit dark:border-white/15 dark:bg-transparent";

export function CouplesAcademyEditor() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [counts, setCounts] = useState<{ courses: number; lessons: number; draft: number; published: number } | null>(null);
  const [slug, setSlug] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/couples-content/academy");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load Marriage Academy.");
    setCourses(data.courses ?? []);
    setCounts(data.counts ?? null);
    setSlug((current) => current || data.courses?.[0]?.slug || "");
  }, []);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load Marriage Academy."));
  }, [load]);

  const course = courses.find((item) => item.slug === slug) ?? null;

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/couples-content/academy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      if (data.courses) {
        setCourses(data.courses);
        setCounts(data.counts ?? null);
      }
      if (data.preview) setPreview(`${data.title}: ${data.availableToMembers ? "members can open this" : "still hidden from members"}`);
      else setNotice("Saved. Teaching stays in draft until it is reviewed and published.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-6 p-4">
      <h2 className="text-lg font-semibold">Marriage Academy</h2>
      <p className="mt-1 text-sm leading-relaxed opacity-80">
        Draft curriculum is prepared for editorial review. Members cannot open a course until it is reviewed and published. Private couple reflections are not available here.
      </p>
      {counts ? (
        <p className="mt-2 text-sm">
          {counts.courses} courses, {counts.lessons} lessons, {counts.draft} draft, {counts.published} published.
        </p>
      ) : null}
      {error ? <p className="mt-2 text-sm">{error}</p> : null}
      {notice ? <p className="mt-2 text-sm">{notice}</p> : null}
      {preview ? <p className="mt-2 text-sm">{preview}</p> : null}
      <label className="mt-4 block text-sm">
        Course
        <select className={`${inputClass} mt-1`} value={slug} onChange={(event) => setSlug(event.target.value)} aria-label="Academy course">
          {courses.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.title} ({item.scheduled ? "scheduled" : item.status})
            </option>
          ))}
        </select>
      </label>
      {course ? (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void post({
              action: "update-course",
              slug: course.slug,
              title: String(form.get("title") ?? ""),
              summary: String(form.get("summary") ?? ""),
              category: String(form.get("category") ?? ""),
              certificateTitle: String(form.get("certificateTitle") ?? ""),
              featured: form.get("featured") === "on",
            });
          }}
        >
          <input name="title" className={inputClass} defaultValue={course.title} aria-label="Course title" key={`${course.slug}-title`} />
          <textarea name="summary" className={`${inputClass} min-h-20 py-2`} defaultValue={course.summary} aria-label="Course summary" key={`${course.slug}-summary`} />
          <input name="category" className={inputClass} defaultValue={course.category} aria-label="Course category" key={`${course.slug}-category`} />
          <input name="certificateTitle" className={inputClass} defaultValue={course.certificateTitle} aria-label="Certificate title" key={`${course.slug}-certificate`} />
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input name="featured" type="checkbox" defaultChecked={course.featured} key={`${course.slug}-featured`} />
            Feature this course after it is published
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>Save</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void post({ action: "review", slug: course.slug })}>Review</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void post({ action: "publish", slug: course.slug })}>Publish</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void post({ action: "archive", slug: course.slug })}>Archive</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void post({ action: "preview", slug: course.slug })}>Preview</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setNotice("")}>Cancel</Button>
          </div>
          <label className="text-sm">
            Schedule publication
            <input
              className={`${inputClass} mt-1`}
              type="datetime-local"
              aria-label="Publication time"
              onChange={(event) => {
                if (!event.target.value) return;
                void post({ action: "publish", slug: course.slug, publishAt: new Date(event.target.value).toISOString() });
              }}
            />
          </label>
          <p className="text-sm opacity-80">{course.lessons.length} lessons. {course.lessons.filter((lesson) => lesson.ready).length} ready for review. No video is attached unless an https address is saved.</p>
          <ul className="grid gap-2">
            {course.lessons.map((lesson, index) => (
              <li key={lesson.id} className="rounded-xl border border-black/10 p-3 text-sm dark:border-white/15">
                <p className="font-medium">{index + 1}. {lesson.title}</p>
                <p className="mt-1 opacity-80">{lesson.ready ? "Ready" : "Needs teaching"} · {lesson.videoUrl ? "Video address saved" : "No video"}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy || index === 0}
                    onClick={() => {
                      const ids = course.lessons.map((item) => item.id);
                      const previous = ids[index - 1];
                      ids[index - 1] = ids[index];
                      ids[index] = previous;
                      void post({ action: "reorder", slug: course.slug, lessonIds: ids });
                    }}
                  >
                    Move up
                  </Button>
                  <label className="min-w-[12rem] flex-1 text-sm">
                    <span className="sr-only">Approved video URL for {lesson.title}</span>
                    <input
                      className={inputClass}
                      placeholder="https video address"
                      aria-label={`Approved video URL for ${lesson.title}`}
                      defaultValue={lesson.videoUrl ?? ""}
                      key={`${lesson.id}-video`}
                      onBlur={(event) => {
                        if ((event.target.value || "") === (lesson.videoUrl ?? "")) return;
                        void post({ action: "update-lesson", slug: course.slug, lessonSlug: lesson.slug, videoUrl: event.target.value });
                      }}
                    />
                  </label>
                </div>
              </li>
            ))}
          </ul>
        </form>
      ) : null}
      <form
        id="academy-new-course"
        className="mt-4 grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          void post({ action: "create-course", title: String(form.get("newTitle") ?? ""), summary: String(form.get("newSummary") ?? "") });
          event.currentTarget.reset();
        }}
      >
        <h3 className="text-sm font-semibold">New draft course</h3>
        <input name="newTitle" className={inputClass} aria-label="New course title" placeholder="Course title" required />
        <textarea name="newSummary" className={`${inputClass} min-h-16 py-2`} aria-label="New course summary" placeholder="Summary" />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>Save draft</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const form = document.getElementById("academy-new-course");
              if (form instanceof HTMLFormElement) form.reset();
            }}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
