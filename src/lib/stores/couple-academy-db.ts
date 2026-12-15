import { prisma } from "@/lib/db";
import type {
  AcademyAssignmentRow,
  AcademyCertificateRow,
  AcademyCourseRow,
  AcademyLessonRow,
  AcademyProgressRow,
  AcademyReflectionRow,
} from "@/lib/stores/couple-academy-json";

type Model = {
  findMany: (args?: unknown) => Promise<Record<string, unknown>[]>;
  findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
  create: (args: unknown) => Promise<Record<string, unknown>>;
  update: (args: unknown) => Promise<Record<string, unknown>>;
};

function model(name: string) {
  return (prisma as unknown as Record<string, Model>)[name];
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

function course(row: Record<string, unknown>): AcademyCourseRow {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    summary: String(row.summary),
    category: String(row.category),
    sortOrder: Number(row.sortOrder),
    status: String(row.status),
    featured: Boolean(row.featured),
    publishAt: iso(row.publishAt),
    certificateTitle: String(row.certificateTitle),
    createdBy: row.createdBy ? String(row.createdBy) : null,
    updatedBy: row.updatedBy ? String(row.updatedBy) : null,
    createdAt: iso(row.createdAt) ?? new Date().toISOString(),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
  };
}

function lesson(row: Record<string, unknown>): AcademyLessonRow {
  return {
    id: String(row.id),
    courseId: String(row.courseId),
    slug: String(row.slug),
    sortOrder: Number(row.sortOrder),
    title: String(row.title),
    scriptureRef: String(row.scriptureRef),
    scriptureText: String(row.scriptureText),
    teaching: String(row.teaching),
    discussionJson: String(row.discussionJson ?? "[]"),
    reflectionPrompt: String(row.reflectionPrompt),
    assignment: String(row.assignment),
    prayersJson: String(row.prayersJson ?? "[]"),
    videoUrl: row.videoUrl ? String(row.videoUrl) : null,
    status: String(row.status),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
  };
}

export async function listAcademyCourses() {
  return (await model("coupleAcademyCourse").findMany({ orderBy: { sortOrder: "asc" } })).map(course);
}

export async function listAcademyLessons(courseId?: string) {
  const rows = await model("coupleAcademyLesson").findMany(courseId ? { where: { courseId }, orderBy: { sortOrder: "asc" } } : { orderBy: { sortOrder: "asc" } });
  return rows.map(lesson);
}

export async function getAcademyCourseBySlug(slug: string) {
  const row = await model("coupleAcademyCourse").findFirst({ where: { slug } });
  return row ? course(row) : null;
}

export async function saveAcademyCourse(row: AcademyCourseRow) {
  const data = {
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    category: row.category,
    sortOrder: row.sortOrder,
    status: row.status,
    featured: row.featured,
    publishAt: row.publishAt ? new Date(row.publishAt) : null,
    certificateTitle: row.certificateTitle,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    updatedAt: new Date(),
  };
  const existing = await model("coupleAcademyCourse").findFirst({ where: { id: row.id } });
  const saved = existing
    ? await model("coupleAcademyCourse").update({ where: { id: row.id }, data })
    : await model("coupleAcademyCourse").create({ data: { id: row.id, createdAt: new Date(), ...data } });
  return course(saved);
}

export async function saveAcademyLesson(row: AcademyLessonRow) {
  const data = {
    courseId: row.courseId,
    slug: row.slug,
    sortOrder: row.sortOrder,
    title: row.title,
    scriptureRef: row.scriptureRef,
    scriptureText: row.scriptureText,
    teaching: row.teaching,
    discussionJson: row.discussionJson,
    reflectionPrompt: row.reflectionPrompt,
    assignment: row.assignment,
    prayersJson: row.prayersJson,
    videoUrl: row.videoUrl,
    status: row.status,
    updatedAt: new Date(),
  };
  const existing = await model("coupleAcademyLesson").findFirst({ where: { id: row.id } });
  const saved = existing
    ? await model("coupleAcademyLesson").update({ where: { id: row.id }, data })
    : await model("coupleAcademyLesson").create({ data: { id: row.id, ...data } });
  return lesson(saved);
}

export async function listProgress(coupleLinkId: string) {
  const rows = await model("coupleAcademyProgress").findMany({ where: { coupleLinkId } });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    lessonId: String(row.lessonId),
    completedAt: iso(row.completedAt),
    saved: Boolean(row.saved),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
  })) satisfies AcademyProgressRow[];
}

export async function saveProgress(row: AcademyProgressRow) {
  const existing = await model("coupleAcademyProgress").findFirst({ where: { userId: row.userId, lessonId: row.lessonId } });
  const data = {
    coupleLinkId: row.coupleLinkId,
    userId: row.userId,
    lessonId: row.lessonId,
    completedAt: row.completedAt ? new Date(row.completedAt) : null,
    saved: row.saved,
    updatedAt: new Date(),
  };
  const saved = existing
    ? await model("coupleAcademyProgress").update({ where: { id: existing.id }, data })
    : await model("coupleAcademyProgress").create({ data: { id: row.id, ...data } });
  return {
    id: String(saved.id),
    coupleLinkId: String(saved.coupleLinkId),
    userId: String(saved.userId),
    lessonId: String(saved.lessonId),
    completedAt: iso(saved.completedAt),
    saved: Boolean(saved.saved),
    updatedAt: iso(saved.updatedAt) ?? new Date().toISOString(),
  };
}

export async function getReflection(userId: string, lessonId: string) {
  const row = await model("coupleAcademyReflection").findFirst({ where: { userId, lessonId } });
  if (!row) return null;
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    lessonId: String(row.lessonId),
    body: String(row.body),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
  } satisfies AcademyReflectionRow;
}

export async function saveReflection(row: AcademyReflectionRow) {
  const existing = await model("coupleAcademyReflection").findFirst({ where: { userId: row.userId, lessonId: row.lessonId } });
  const data = { coupleLinkId: row.coupleLinkId, userId: row.userId, lessonId: row.lessonId, body: row.body, updatedAt: new Date() };
  const saved = existing
    ? await model("coupleAcademyReflection").update({ where: { id: existing.id }, data })
    : await model("coupleAcademyReflection").create({ data: { id: row.id, ...data } });
  return getReflection(String(saved.userId), String(saved.lessonId)) as Promise<AcademyReflectionRow>;
}

export async function listSharedAssignmentsForCouple(coupleLinkId: string) {
  const rows = await model("coupleAcademyAssignment").findMany({ where: { coupleLinkId, shared: true } });
  return rows.map((row) => ({ id: String(row.id), userId: String(row.userId), lessonId: String(row.lessonId) }));
}

export async function listSharedAssignments(coupleLinkId: string, lessonId: string) {
  const rows = await model("coupleAcademyAssignment").findMany({ where: { coupleLinkId, lessonId, shared: true } });
  return rows.map(mapAssignment);
}

export async function getAssignment(userId: string, lessonId: string) {
  const row = await model("coupleAcademyAssignment").findFirst({ where: { userId, lessonId } });
  return row ? mapAssignment(row) : null;
}

function mapAssignment(row: Record<string, unknown>): AcademyAssignmentRow {
  return {
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    lessonId: String(row.lessonId),
    body: String(row.body),
    shared: Boolean(row.shared),
    updatedAt: iso(row.updatedAt) ?? new Date().toISOString(),
  };
}

export async function saveAssignment(row: AcademyAssignmentRow) {
  const existing = await model("coupleAcademyAssignment").findFirst({ where: { userId: row.userId, lessonId: row.lessonId } });
  const data = {
    coupleLinkId: row.coupleLinkId,
    userId: row.userId,
    lessonId: row.lessonId,
    body: row.body,
    shared: row.shared,
    updatedAt: new Date(),
  };
  const saved = existing
    ? await model("coupleAcademyAssignment").update({ where: { id: existing.id }, data })
    : await model("coupleAcademyAssignment").create({ data: { id: row.id, ...data } });
  return mapAssignment(saved);
}

export async function listCertificates(userId: string) {
  const rows = await model("coupleAcademyCertificate").findMany({ where: { userId } });
  return rows.map((row) => ({
    id: String(row.id),
    coupleLinkId: String(row.coupleLinkId),
    userId: String(row.userId),
    courseId: String(row.courseId),
    holderName: String(row.holderName),
    issuedAt: iso(row.issuedAt) ?? new Date().toISOString(),
  })) satisfies AcademyCertificateRow[];
}

export async function saveCertificate(row: AcademyCertificateRow) {
  const existing = await model("coupleAcademyCertificate").findFirst({ where: { userId: row.userId, courseId: row.courseId } });
  if (existing) {
    return {
      id: String(existing.id),
      coupleLinkId: String(existing.coupleLinkId),
      userId: String(existing.userId),
      courseId: String(existing.courseId),
      holderName: String(existing.holderName),
      issuedAt: iso(existing.issuedAt) ?? new Date().toISOString(),
    };
  }
  const saved = await model("coupleAcademyCertificate").create({
    data: {
      id: row.id,
      coupleLinkId: row.coupleLinkId,
      userId: row.userId,
      courseId: row.courseId,
      holderName: row.holderName,
      issuedAt: new Date(),
    },
  });
  return {
    id: String(saved.id),
    coupleLinkId: String(saved.coupleLinkId),
    userId: String(saved.userId),
    courseId: String(saved.courseId),
    holderName: String(saved.holderName),
    issuedAt: iso(saved.issuedAt) ?? new Date().toISOString(),
  };
}
