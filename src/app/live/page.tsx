import { Suspense } from "react";
import { MediaHub } from "@/components/media/MediaHub";
import { MarkFeedRead } from "@/components/notifications/MarkFeedRead";
import { getMediaBrowseLinks, listMediaClips } from "@/lib/media-clips-server";
import { getChannelSermons } from "@/lib/youtube-sermons-server";

export const dynamic = "force-dynamic";

export default async function LivePage() {
  const [clips, sermons] = await Promise.all([
    listMediaClips().catch(() => []),
    getChannelSermons(50).catch(() => []),
  ]);

  return (
    <>
      <MarkFeedRead feed="media" />
      <Suspense fallback={<p className="px-4 py-8 text-sm text-night-500">Loading media…</p>}>
        <MediaHub
          clips={clips}
          browseLinks={getMediaBrowseLinks()}
          sermons={sermons}
        />
      </Suspense>
    </>
  );
}
