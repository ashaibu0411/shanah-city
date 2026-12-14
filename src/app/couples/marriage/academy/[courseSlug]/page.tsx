import { CouplesAcademyCourse } from "@/components/couples/CouplesAcademy";

export default async function MarriageAcademyCoursePage({ params }: { params: Promise<{ courseSlug: string }> }) {
  const { courseSlug } = await params;
  return <CouplesAcademyCourse courseSlug={courseSlug} />;
}
