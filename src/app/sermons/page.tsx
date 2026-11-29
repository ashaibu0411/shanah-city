import Link from "next/link";
import { SermonsArchiveSection } from "@/components/sermons/SermonsArchiveSection";
import { MediaCompactHeader } from "@/components/media/MediaCompactHeader";
import { PremiumV4Page } from "@/components/design/PremiumV4Page";
import { getChannelSermons } from "@/lib/youtube-sermons-server";

export const dynamic = "force-dynamic";

export default async function SermonsPage() {
  const videos = await getChannelSermons(50);

  return (
    <PremiumV4Page theme="cinematic" className="sc-v4-sermons media-v3">
      <MediaCompactHeader title="Sermons" />
      <p className="mt-1 text-sm text-night-600 dark:text-sand-300">
        Faith begins, grows, and strengthens through hearing the Word of God.{" "}
        <Link href="/live?tab=sermons" className="font-semibold text-clay-600 dark:text-gold-400">
          Open in Media hub →
        </Link>
      </p>

      <div className="mt-4">
        <SermonsArchiveSection initialVideos={videos} />
      </div>
    </PremiumV4Page>
  );
}
