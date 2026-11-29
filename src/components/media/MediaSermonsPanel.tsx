"use client";

import { SermonsArchiveSection } from "@/components/sermons/SermonsArchiveSection";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";

type MediaSermonsPanelProps = {
  initialVideos: SermonVideo[];
};

export function MediaSermonsPanel({ initialVideos }: MediaSermonsPanelProps) {
  return (
    <div className="media-v3-sermons space-y-4">
      <SermonsArchiveSection initialVideos={initialVideos} />
    </div>
  );
}