import { promises as fs } from "node:fs";
import path from "node:path";

export type AcademyCourseRow = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  sortOrder: number;
  status: string;
  featured: boolean;
  publishAt: string | null;
  certificateTitle: string;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AcademyLessonRow = {
  id: string;
  courseId: string;
  slug: string;
  sortOrder: number;
  title: string;
  scriptureRef: string;
  scriptureText: string;
  teaching: string;
  discussionJson: string;
  reflectionPrompt: string;
  assignment: string;
  prayersJson: string;
  videoUrl: string | null;
  status: string;
  updatedAt: string;
};

export type AcademyProgressRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  lessonId: string;
  completedAt: string | null;
  saved: boolean;
  updatedAt: string;
};

export type AcademyReflectionRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  lessonId: string;
  body: string;
  updatedAt: string;
};

export type AcademyAssignmentRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  lessonId: string;
  body: string;
  shared: boolean;
  updatedAt: string;
};

export type AcademyCertificateRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  courseId: string;
  holderName: string;
  issuedAt: string;
};

type Shape = {
  courses: AcademyCourseRow[];
  lessons: AcademyLessonRow[];
  progress: AcademyProgressRow[];
  reflections: AcademyReflectionRow[];
  assignments: AcademyAssignmentRow[];
  certificates: AcademyCertificateRow[];
};

const FILE = path.join(process.cwd(), "data", "couple-academy.json");
const EMPTY: Shape = { courses: [], lessons: [], progress: [], reflections: [], assignments: [], certificates: [] };

async function readShape(): Promise<Shape> {
  try {
    return { ...EMPTY, ...(JSON.parse(await fs.readFile(FILE, "utf8")) as Shape) };
  } catch {
    return { ...EMPTY, courses: [], lessons: [], progress: [], reflections: [], assignments: [], certificates: [] };
  }
}

async function writeShape(data: Shape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data));
}

export async function listAcademyCourses() {
  return (await readShape()).courses;
}

export async function listAcademyLessons(courseId?: string) {
  const lessons = (await readShape()).lessons;
  return courseId ? lessons.filter((row) => row.courseId === courseId) : lessons;
}

export async function getAcademyCourseBySlug(slug: string) {
  return (await readShape()).courses.find((row) => row.slug === slug) ?? null;
}

export async function saveAcademyCourse(row: AcademyCourseRow) {
  const data = await readShape();
  const index = data.courses.findIndex((item) => item.id === row.id);
  if (index >= 0) data.courses[index] = row;
  else data.courses.push(row);
  await writeShape(data);
  return row;
}

export async function saveAcademyLesson(row: AcademyLessonRow) {
  const data = await readShape();
  const index = data.lessons.findIndex((item) => item.id === row.id);
  if (index >= 0) data.lessons[index] = row;
  else data.lessons.push(row);
  await writeShape(data);
  return row;
}

export async function listProgress(coupleLinkId: string) {
  return (await readShape()).progress.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function saveProgress(row: AcademyProgressRow) {
  const data = await readShape();
  const index = data.progress.findIndex((item) => item.userId === row.userId && item.lessonId === row.lessonId);
  if (index >= 0) data.progress[index] = row;
  else data.progress.push(row);
  await writeShape(data);
  return row;
}

export async function getReflection(userId: string, lessonId: string) {
  return (await readShape()).reflections.find((row) => row.userId === userId && row.lessonId === lessonId) ?? null;
}

export async function saveReflection(row: AcademyReflectionRow) {
  const data = await readShape();
  const index = data.reflections.findIndex((item) => item.userId === row.userId && item.lessonId === row.lessonId);
  if (index >= 0) data.reflections[index] = row;
  else data.reflections.push(row);
  await writeShape(data);
  return row;
}

export async function listSharedAssignmentsForCouple(coupleLinkId: string) {
  return (await readShape()).assignments
    .filter((row) => row.coupleLinkId === coupleLinkId && row.shared)
    .map((row) => ({ id: row.id, userId: row.userId, lessonId: row.lessonId }));
}

export async function listSharedAssignments(coupleLinkId: string, lessonId: string) {
  return (await readShape()).assignments.filter((row) => row.coupleLinkId === coupleLinkId && row.lessonId === lessonId && row.shared);
}

export async function getAssignment(userId: string, lessonId: string) {
  return (await readShape()).assignments.find((row) => row.userId === userId && row.lessonId === lessonId) ?? null;
}

export async function saveAssignment(row: AcademyAssignmentRow) {
  const data = await readShape();
  const index = data.assignments.findIndex((item) => item.userId === row.userId && item.lessonId === row.lessonId);
  if (index >= 0) data.assignments[index] = row;
  else data.assignments.push(row);
  await writeShape(data);
  return row;
}

export async function listCertificates(userId: string) {
  return (await readShape()).certificates.filter((row) => row.userId === userId);
}

export async function saveCertificate(row: AcademyCertificateRow) {
  const data = await readShape();
  const index = data.certificates.findIndex((item) => item.userId === row.userId && item.courseId === row.courseId);
  if (index >= 0) return data.certificates[index];
  data.certificates.push(row);
  await writeShape(data);
  return row;
}
