import { notFound } from "next/navigation";
import { DevotionDetail } from "@/components/devotions/DevotionDetail";
import { MarkFeedRead } from "@/components/notifications/MarkFeedRead";
import { getDevotionById } from "@/lib/devotion-server";

import { isDevotionPubliclyVisible } from "@/lib/devotion-utils";

export const dynamic = "force-dynamic";

type DevotionDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
};

export default async function DevotionDetailPage({ params, searchParams }: DevotionDetailPageProps) {
  const [{ id }, { mode }] = await Promise.all([params, searchParams]);
  const devotion = await getDevotionById(id);

  if (!devotion || !isDevotionPubliclyVisible(devotion)) {
    notFound();
  }

  return (
    <>
      <MarkFeedRead feed="devotions" />
      <DevotionDetail devotion={devotion} initialMode={mode === "listen" ? "listen" : "read"} />
    </>
  );
}
