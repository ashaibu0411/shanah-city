import { notFound } from "next/navigation";
import { MarriageReadingPreview } from "@/components/marriage/MarriageReadingPreview";

export const dynamic = "force-dynamic";

export default function MarriageReadingPreviewPage() {
  if (process.env.MARRIAGE_READING_PREVIEW !== "1") notFound();
  return <MarriageReadingPreview />;
}
