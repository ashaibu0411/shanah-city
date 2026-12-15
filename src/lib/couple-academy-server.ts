import { randomUUID } from "node:crypto";
import type { PublicMember } from "@/lib/auth-types";
import { ACADEMY_CURRICULUM } from "@/lib/couple-academy-curriculum";
import { assertContentEditor } from "@/lib/couple-content-server";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import * as db from "@/lib/stores/couple-academy-db";
import type { AcademyCourseRow, AcademyLessonRow } from "@/lib/stores/couple-academy-json";
import * as json from "@/lib/stores/couple-academy-json";
import { useDatabase } from "@/lib/use-database";

function store() {
  return useDatabase() ? db : json;
}

function nowIso() {
  return new Date().toISOString();
}

function parseList(value: string) {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function clip(value: string, max: number) {
  return value.trim().slice(0, max);
}

export function lessonIsReady(lesson: AcademyLessonRow) {
  const discussion = parseList(lesson.discussionJson);
  const prayers = parseList(lesson.prayersJson);
  const videoOk = !lesson.videoUrl || /^https:\/\//i.test(lesson.videoUrl);
  return (
    videoOk &&
    lesson.scriptureRef.trim().length > 2 &&
    lesson.scriptureText.trim().length > 8 &&
    lesson.teaching.trim().length >= 280 &&
    discussion.length >= 2 &&
    prayers.length >= 3 &&
    lesson.assignment.trim().length >= 20 &&
    lesson.reflectionPrompt.trim().length >= 12
  );
}

function courseIsLive(course: AcademyCourseRow, now = new Date()) {
  if (course.status !== "published") return false;
  if (course.publishAt && Date.parse(course.publishAt) > now.getTime()) return false;
  return true;
}

function publicVideo(url: string | null) {
  return url && /^https:\/\//i.test(url) ? url : null;
}

export async function ensureAcademyCurriculum(actorId?: string) {
  const existing = await store().listAcademyCourses();
  for (const [index, seed] of ACADEMY_CURRICULUM.entries()) {
    let course = existing.find((row) => row.slug === seed.slug) ?? (await store().getAcademyCourseBySlug(seed.slug));
    if (!course) {
      course = await store().saveAcademyCourse({
        id: `academy-${seed.slug}`,
        slug: seed.slug,
        title: seed.title,
        summary: seed.summary,
        category: seed.category,
        sortOrder: index,
        status: "draft",
        featured: false,
        publishAt: null,
        certificateTitle: seed.certificateTitle,
        createdBy: actorId ?? null,
        updatedBy: actorId ?? null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
    }
    const lessons = await store().listAcademyLessons(course.id);
    for (const [lessonIndex, seedLesson] of seed.lessons.entries()) {
      if (lessons.some((row) => row.slug === seedLesson.slug)) continue;
      await store().saveAcademyLesson({
        id: `academy-${seed.slug}-${seedLesson.slug}`,
        courseId: course.id,
        slug: seedLesson.slug,
        sortOrder: lessonIndex,
        title: seedLesson.title,
        scriptureRef: seedLesson.scriptureRef,
        scriptureText: seedLesson.scriptureText,
        teaching: seedLesson.teaching,
        discussionJson: JSON.stringify(seedLesson.discussion),
        reflectionPrompt: seedLesson.reflectionPrompt,
        assignment: seedLesson.assignment,
        prayersJson: JSON.stringify(seedLesson.prayers),
        videoUrl: null,
        status: "draft",
        updatedAt: nowIso(),
      });
    }
  }
}

function lessonView(lesson: AcademyLessonRow) {
  return {
    id: lesson.id,
    slug: lesson.slug,
    sortOrder: lesson.sortOrder,
    title: lesson.title,
    scriptureRef: lesson.scriptureRef,
    scriptureText: lesson.scriptureText,
    teaching: lesson.teaching,
    discussion: parseList(lesson.discussionJson),
    reflectionPrompt: lesson.reflectionPrompt,
    assignmentPrompt: lesson.assignment,
    prayers: parseList(lesson.prayersJson),
    videoUrl: publicVideo(lesson.videoUrl),
    status: lesson.status,
    ready: lessonIsReady(lesson),
  };
}

export async function listAcademyForMember(user: PublicMember) {
  await assertActiveCoupleWorkspace(user);
  const courses = (await store().listAcademyCourses()).filter((course) => courseIsLive(course));
  const progress = await store().listProgress((await assertActiveCoupleWorkspace(user)).id);
  const certificates = await store().listCertificates(user.id);
  const link = await assertActiveCoupleWorkspace(user);
  const mine = progress.filter((row) => row.userId === user.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const items = [];
  let continueLesson: { courseSlug: string; lessonSlug: string; title: string } | null = null;
  for (const course of courses.sort((a, b) => a.sortOrder - b.sortOrder)) {
    const lessons = (await store().listAcademyLessons(course.id)).filter((lesson) => lesson.status !== "archived");
    const completed = lessons.filter((lesson) => mine.some((row) => row.lessonId === lesson.id && row.completedAt)).length;
    const partnerCompleted = lessons.filter((lesson) => progress.some((row) => row.userId === partnerId && row.lessonId === lesson.id && row.completedAt)).length;
    const saved = lessons.filter((lesson) => mine.some((row) => row.lessonId === lesson.id && row.saved)).length;
    const next = lessons.find((lesson) => !mine.some((row) => row.lessonId === lesson.id && row.completedAt));
    const started = mine.some((row) => lessons.some((lesson) => lesson.id === row.lessonId));
    if (!continueLesson && started && next) continueLesson = { courseSlug: course.slug, lessonSlug: next.slug, title: next.title };
    items.push({
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      category: course.category,
      featured: course.featured,
      lessonCount: lessons.length,
      completed,
      partnerCompleted,
      saved,
      certificate: certificates.some((row) => row.courseId === course.id),
    });
  }
  const upcomingCatalog = ACADEMY_CURRICULUM.map((course) => ({
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    category: course.category,
    lessonCount: course.lessons.length,
  }));

  return {
    preparing: items.length === 0,
    message:
      items.length === 0
        ? "Marriage Academy courses are being prepared. You can preview the library below. Lessons stay closed until pastoral publication."
        : "",
    courses: items,
    featured: items.filter((item) => item.featured),
    continueLesson,
    savedLessons: items.filter((item) => item.saved > 0),
    /** Titles and summaries only — no teaching text until a course is published. */
    upcomingCatalog,
    certificates: certificates
      .map((row) => {
        const course = courses.find((item) => item.id === row.courseId);
        return course ? { courseSlug: course.slug, title: course.certificateTitle, holderName: row.holderName, issuedAt: row.issuedAt } : null;
      })
      .filter((row) => row !== null),
  };
}

async function liveCourse(user: PublicMember, slug: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const course = await store().getAcademyCourseBySlug(slug);
  if (!course || !courseIsLive(course)) throw new Error("This course is not available yet.");
  return { link, course };
}

export async function openAcademyCourse(user: PublicMember, slug: string) {
  const { link, course } = await liveCourse(user, slug);
  const lessons = (await store().listAcademyLessons(course.id)).filter((lesson) => lesson.status !== "archived");
  const progress = await store().listProgress(link.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const certificate = (await store().listCertificates(user.id)).find((row) => row.courseId === course.id) ?? null;
  return {
    slug: course.slug,
    title: course.title,
    summary: course.summary,
    category: course.category,
    certificateTitle: course.certificateTitle,
    certificate: certificate ? { holderName: certificate.holderName, issuedAt: certificate.issuedAt, title: course.certificateTitle } : null,
    lessons: lessons.map((lesson) => ({
      slug: lesson.slug,
      title: lesson.title,
      completed: progress.some((row) => row.userId === user.id && row.lessonId === lesson.id && row.completedAt),
      partnerCompleted: progress.some((row) => row.userId === partnerId && row.lessonId === lesson.id && row.completedAt),
      saved: progress.some((row) => row.userId === user.id && row.lessonId === lesson.id && row.saved),
    })),
  };
}

export async function openAcademyLesson(user: PublicMember, courseSlug: string, lessonSlug: string) {
  const { link, course } = await liveCourse(user, courseSlug);
  const lesson = (await store().listAcademyLessons(course.id)).find((row) => row.slug === lessonSlug && row.status !== "archived");
  if (!lesson) throw new Error("This lesson is not available yet.");
  const progress = await store().listProgress(link.id);
  const partnerId = partnerIdFromLink(link, user.id);
  const reflection = await store().getReflection(user.id, lesson.id);
  const assignment = await store().getAssignment(user.id, lesson.id);
  const shared = (await store().listSharedAssignments(link.id, lesson.id)).filter((row) => row.userId !== user.id);
  return {
    courseSlug: course.slug,
    courseTitle: course.title,
    lesson: lessonView(lesson),
    reflection: reflection?.body ?? "",
    assignment: assignment?.body ?? "",
    assignmentShared: assignment?.shared ?? false,
    partnerSharedAssignment: shared[0]?.body ?? "",
    completed: progress.some((row) => row.userId === user.id && row.lessonId === lesson.id && row.completedAt),
    partnerCompleted: progress.some((row) => row.userId === partnerId && row.lessonId === lesson.id && row.completedAt),
    saved: progress.some((row) => row.userId === user.id && row.lessonId === lesson.id && row.saved),
    videoNote: publicVideo(lesson.videoUrl) ? "" : "No video has been added for this lesson.",
  };
}

async function touchProgress(linkId: string, userId: string, lessonId: string, patch: { completedAt?: string | null; saved?: boolean }) {
  const progress = await store().listProgress(linkId);
  const current = progress.find((row) => row.userId === userId && row.lessonId === lessonId);
  await store().saveProgress({
    id: current?.id ?? randomUUID(),
    coupleLinkId: linkId,
    userId,
    lessonId,
    completedAt: patch.completedAt !== undefined ? patch.completedAt : current?.completedAt ?? null,
    saved: patch.saved !== undefined ? patch.saved : current?.saved ?? false,
    updatedAt: nowIso(),
  });
}

export async function saveAcademyReflection(user: PublicMember, courseSlug: string, lessonSlug: string, body: string) {
  const opened = await openAcademyLesson(user, courseSlug, lessonSlug);
  const link = await assertActiveCoupleWorkspace(user);
  const lessonId = opened.lesson.id;
  const text = clip(body, 4000);
  if (text.length < 1) throw new Error("Write a reflection before saving.");
  await store().saveReflection({
    id: randomUUID(),
    coupleLinkId: link.id,
    userId: user.id,
    lessonId,
    body: text,
    updatedAt: nowIso(),
  });
  return openAcademyLesson(user, courseSlug, lessonSlug);
}

export async function saveAcademyAssignment(user: PublicMember, courseSlug: string, lessonSlug: string, body: string, shared: boolean) {
  const opened = await openAcademyLesson(user, courseSlug, lessonSlug);
  const link = await assertActiveCoupleWorkspace(user);
  const existing = await store().getAssignment(user.id, opened.lesson.id);
  const text = clip(body, 4000);
  if (text.length < 1) throw new Error("Write the assignment before saving.");
  const row = await store().saveAssignment({
    id: existing?.id ?? randomUUID(),
    coupleLinkId: link.id,
    userId: user.id,
    lessonId: opened.lesson.id,
    body: text,
    shared,
    updatedAt: nowIso(),
  });
  if (shared && !existing?.shared) {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId) {
      await notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "academy-assignment",
        dedupeKey: `couple-academy-assignment:${opened.lesson.id}:${user.id}:${partnerId}`,
        payload: {
          title: "A shared assignment",
          body: "Your spouse offered a practical assignment from Marriage Academy.",
          url: `/couples/marriage/academy/${courseSlug}/${lessonSlug}`,
        },
      });
    }
  }
  return { ...(await openAcademyLesson(user, courseSlug, lessonSlug)), assignmentId: row.id };
}

export async function setAcademySaved(user: PublicMember, courseSlug: string, lessonSlug: string, saved: boolean) {
  const opened = await openAcademyLesson(user, courseSlug, lessonSlug);
  const link = await assertActiveCoupleWorkspace(user);
  await touchProgress(link.id, user.id, opened.lesson.id, { saved });
  return openAcademyLesson(user, courseSlug, lessonSlug);
}

export async function completeAcademyLesson(user: PublicMember, courseSlug: string, lessonSlug: string) {
  const opened = await openAcademyLesson(user, courseSlug, lessonSlug);
  const link = await assertActiveCoupleWorkspace(user);
  await touchProgress(link.id, user.id, opened.lesson.id, { completedAt: nowIso() });
  const course = await store().getAcademyCourseBySlug(courseSlug);
  if (course && courseIsLive(course)) {
    const lessons = (await store().listAcademyLessons(course.id)).filter((lesson) => lesson.status !== "archived");
    const progress = await store().listProgress(link.id);
    const done = lessons.every((lesson) => progress.some((row) => row.userId === user.id && row.lessonId === lesson.id && row.completedAt) || lesson.id === opened.lesson.id);
    if (done) {
      await store().saveCertificate({
        id: randomUUID(),
        coupleLinkId: link.id,
        userId: user.id,
        courseId: course.id,
        holderName: user.name.trim() || "Member",
        issuedAt: nowIso(),
      });
    }
  }
  return openAcademyLesson(user, courseSlug, lessonSlug);
}

export async function inviteAcademyPartner(user: PublicMember, courseSlug: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const course = await store().getAcademyCourseBySlug(courseSlug);
  if (!course || !courseIsLive(course)) throw new Error("Publish the course before inviting your spouse.");
  const partnerId = partnerIdFromLink(link, user.id);
  if (!partnerId) throw new Error("Your spouse is not linked.");
  const day = new Date().toISOString().slice(0, 10);
  await notifyLinkedPartner({
    partnerId,
    coupleLinkId: link.id,
    kind: "academy-invite",
    dedupeKey: `couple-academy-invite:${course.id}:${partnerId}:${day}`,
    payload: {
      title: "Marriage Academy",
      body: "Your spouse invited you to learn a course together.",
      url: `/couples/marriage/academy/${course.slug}`,
    },
  });
  return { invited: true };
}

export async function listAcademyForEditor(user: PublicMember | null) {
  const editor = await assertContentEditor(user);
  await ensureAcademyCurriculum(editor.id);
  const courses = await store().listAcademyCourses();
  const lessons = await store().listAcademyLessons();
  return {
    courses: courses
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((course) => ({
        ...course,
        scheduled: course.status === "published" && Boolean(course.publishAt && Date.parse(course.publishAt) > Date.now()),
        lessons: lessons.filter((lesson) => lesson.courseId === course.id).sort((a, b) => a.sortOrder - b.sortOrder).map(lessonView),
      })),
    counts: {
      courses: courses.length,
      lessons: lessons.length,
      draft: courses.filter((course) => course.status === "draft").length,
      reviewed: courses.filter((course) => course.status === "reviewed").length,
      published: courses.filter((course) => course.status === "published").length,
    },
  };
}

function assertHttps(url: string) {
  if (!url) return null;
  if (!/^https:\/\//i.test(url)) throw new Error("Video addresses must begin with https.");
  return url.slice(0, 500);
}

export async function updateAcademyCourse(user: PublicMember | null, slug: string, patch: Record<string, unknown>) {
  const editor = await assertContentEditor(user);
  await ensureAcademyCurriculum(editor.id);
  const course = await store().getAcademyCourseBySlug(slug);
  if (!course) throw new Error("Course not found.");
  const next = {
    ...course,
    title: typeof patch.title === "string" ? clip(patch.title, 140) : course.title,
    summary: typeof patch.summary === "string" ? clip(patch.summary, 500) : course.summary,
    category: typeof patch.category === "string" ? clip(patch.category, 40) : course.category,
    certificateTitle: typeof patch.certificateTitle === "string" ? clip(patch.certificateTitle, 140) : course.certificateTitle,
    featured: typeof patch.featured === "boolean" ? patch.featured : course.featured,
    updatedBy: editor.id,
    updatedAt: nowIso(),
  };
  if (!next.title || !next.certificateTitle) throw new Error("A course needs a title and a certificate title.");
  await store().saveAcademyCourse(next);
  return listAcademyForEditor(editor);
}

export async function reviewAcademyCourse(user: PublicMember | null, slug: string) {
  const editor = await assertContentEditor(user);
  await ensureAcademyCurriculum(editor.id);
  const course = await store().getAcademyCourseBySlug(slug);
  if (!course) throw new Error("Course not found.");
  if (course.status === "published") return listAcademyForEditor(editor);
  const lessons = (await store().listAcademyLessons(course.id)).filter((lesson) => lesson.status !== "archived");
  if (lessons.length < 1 || lessons.some((lesson) => !lessonIsReady(lesson))) {
    throw new Error("Every lesson needs scripture, teaching, discussion, prayer, and an assignment before review.");
  }
  await store().saveAcademyCourse({ ...course, status: "reviewed", updatedBy: editor.id, updatedAt: nowIso() });
  return listAcademyForEditor(editor);
}

export async function publishAcademyCourse(user: PublicMember | null, slug: string, publishAt: string | null) {
  const editor = await assertContentEditor(user);
  await ensureAcademyCurriculum(editor.id);
  const course = await store().getAcademyCourseBySlug(slug);
  if (!course) throw new Error("Course not found.");
  if (course.status !== "reviewed" && course.status !== "published") {
    throw new Error("Review the course before publishing.");
  }
  const lessons = (await store().listAcademyLessons(course.id)).filter((lesson) => lesson.status !== "archived");
  if (lessons.some((lesson) => !lessonIsReady(lesson))) {
    throw new Error("Every lesson needs scripture, teaching, discussion, prayer, and an assignment before publication.");
  }
  const when = publishAt && !Number.isNaN(Date.parse(publishAt)) ? new Date(publishAt).toISOString() : null;
  await store().saveAcademyCourse({ ...course, status: "published", publishAt: when, updatedBy: editor.id, updatedAt: nowIso() });
  for (const lesson of lessons) {
    await store().saveAcademyLesson({ ...lesson, status: "published", updatedAt: nowIso() });
  }
  return listAcademyForEditor(editor);
}

export async function archiveAcademyCourse(user: PublicMember | null, slug: string) {
  const editor = await assertContentEditor(user);
  const course = await store().getAcademyCourseBySlug(slug);
  if (!course) throw new Error("Course not found.");
  await store().saveAcademyCourse({ ...course, status: "archived", updatedBy: editor.id, updatedAt: nowIso() });
  return listAcademyForEditor(editor);
}

export async function updateAcademyLesson(user: PublicMember | null, courseSlug: string, lessonSlug: string, patch: Record<string, unknown>) {
  const editor = await assertContentEditor(user);
  const course = await store().getAcademyCourseBySlug(courseSlug);
  if (!course) throw new Error("Course not found.");
  const lesson = (await store().listAcademyLessons(course.id)).find((row) => row.slug === lessonSlug);
  if (!lesson) throw new Error("Lesson not found.");
  const discussion = Array.isArray(patch.discussion) ? patch.discussion.filter((item): item is string => typeof item === "string") : null;
  const prayers = Array.isArray(patch.prayers) ? patch.prayers.filter((item): item is string => typeof item === "string") : null;
  const next: AcademyLessonRow = {
    ...lesson,
    title: typeof patch.title === "string" ? clip(patch.title, 160) : lesson.title,
    scriptureRef: typeof patch.scriptureRef === "string" ? clip(patch.scriptureRef, 80) : lesson.scriptureRef,
    scriptureText: typeof patch.scriptureText === "string" ? clip(patch.scriptureText, 500) : lesson.scriptureText,
    teaching: typeof patch.teaching === "string" ? clip(patch.teaching, 8000) : lesson.teaching,
    reflectionPrompt: typeof patch.reflectionPrompt === "string" ? clip(patch.reflectionPrompt, 500) : lesson.reflectionPrompt,
    assignment: typeof patch.assignment === "string" ? clip(patch.assignment, 1000) : lesson.assignment,
    discussionJson: discussion ? JSON.stringify(discussion.map((item) => clip(item, 240)).filter(Boolean)) : lesson.discussionJson,
    prayersJson: prayers ? JSON.stringify(prayers.map((item) => clip(item, 240)).filter(Boolean)) : lesson.prayersJson,
    videoUrl: typeof patch.videoUrl === "string" ? assertHttps(patch.videoUrl.trim()) : lesson.videoUrl,
    updatedAt: nowIso(),
  };
  await store().saveAcademyLesson(next);
  return listAcademyForEditor(editor);
}

export async function reorderAcademyLessons(user: PublicMember | null, courseSlug: string, lessonIds: string[]) {
  const editor = await assertContentEditor(user);
  const course = await store().getAcademyCourseBySlug(courseSlug);
  if (!course) throw new Error("Course not found.");
  const lessons = await store().listAcademyLessons(course.id);
  for (const [index, id] of lessonIds.entries()) {
    const lesson = lessons.find((row) => row.id === id);
    if (!lesson) continue;
    await store().saveAcademyLesson({ ...lesson, sortOrder: index, updatedAt: nowIso() });
  }
  return listAcademyForEditor(editor);
}

export async function createAcademyCourse(user: PublicMember | null, input: { title?: string; summary?: string; category?: string; certificateTitle?: string }) {
  const editor = await assertContentEditor(user);
  const title = clip(String(input.title ?? ""), 140);
  if (title.length < 3) throw new Error("Give the course a title.");
  const slug = `course-${randomUUID().slice(0, 8)}`;
  const courses = await store().listAcademyCourses();
  await store().saveAcademyCourse({
    id: randomUUID(),
    slug,
    title,
    summary: clip(String(input.summary ?? "Draft course."), 500),
    category: clip(String(input.category ?? "marriage"), 40) || "marriage",
    sortOrder: courses.length,
    status: "draft",
    featured: false,
    publishAt: null,
    certificateTitle: clip(String(input.certificateTitle ?? title), 140),
    createdBy: editor.id,
    updatedBy: editor.id,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  return listAcademyForEditor(editor);
}

export async function createAcademyLesson(user: PublicMember | null, courseSlug: string, titleInput: string) {
  const editor = await assertContentEditor(user);
  const course = await store().getAcademyCourseBySlug(courseSlug);
  if (!course) throw new Error("Course not found.");
  const title = clip(titleInput, 160);
  if (title.length < 3) throw new Error("Give the lesson a title.");
  const lessons = await store().listAcademyLessons(course.id);
  await store().saveAcademyLesson({
    id: randomUUID(),
    courseId: course.id,
    slug: `lesson-${randomUUID().slice(0, 8)}`,
    sortOrder: lessons.length,
    title,
    scriptureRef: "",
    scriptureText: "",
    teaching: "",
    discussionJson: "[]",
    reflectionPrompt: "",
    assignment: "",
    prayersJson: "[]",
    videoUrl: null,
    status: "draft",
    updatedAt: nowIso(),
  });
  return listAcademyForEditor(editor);
}

export async function previewAcademyCourse(user: PublicMember | null, slug: string) {
  await assertContentEditor(user);
  const course = await store().getAcademyCourseBySlug(slug);
  if (!course) throw new Error("Course not found.");
  const lessons = await store().listAcademyLessons(course.id);
  return {
    preview: true,
    availableToMembers: courseIsLive(course),
    status: course.status,
    title: course.title,
    summary: course.summary,
    certificateTitle: course.certificateTitle,
    lessons: lessons.sort((a, b) => a.sortOrder - b.sortOrder).map(lessonView),
  };
}
