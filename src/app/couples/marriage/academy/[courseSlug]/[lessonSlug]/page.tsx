import { CouplesAcademyLesson } from "@/components/couples/CouplesAcademy";

export default async function MarriageAcademyLessonPage({ params }: { params: Promise<{ courseSlug: string; lessonSlug: string }> }) {
  const { courseSlug, lessonSlug } = await params;
  return <CouplesAcademyLesson courseSlug={courseSlug} lessonSlug={lessonSlug} />;
}
