"use client";

import { MobileTabPills } from "@/components/app/MobileTabPills";
import { MediaClipsGrid } from "@/components/media/MediaClipsGrid";
import { MediaCompactHeader } from "@/components/media/MediaCompactHeader";
import { MediaForYouPanel } from "@/components/media/MediaForYouPanel";
import { MediaLiveStage } from "@/components/media/MediaLiveStage";
import { MediaSermonsPanel } from "@/components/media/MediaSermonsPanel";
import { MEDIA_HUB_TABS } from "@/lib/media-hub-tabs";
import type { MediaClip, MediaTab } from "@/lib/types";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";

type MobileMediaHubProps = {
  clips: MediaClip[];
  browseLinks: Array<{
    id: string;
    label: string;
    url: string;
    platform: string;
  }>;
  sermons: SermonVideo[];
  tab: MediaTab;
  onTabChange: (tab: MediaTab) => void;
  initialClipId?: string | null;
  initialAutoPlay?: boolean;
};

export function MobileMediaHub({
  clips,
  browseLinks,
  sermons,
  tab,
  onTabChange,
  initialClipId = null,
  initialAutoPlay = false,
}: MobileMediaHubProps) {

  const tabs = MEDIA_HUB_TABS.map((item) =>
    item.id === "clips" && clips.length > 0
      ? { ...item, label: `Shorts · ${clips.length}` }
      : item,
  );

  return (
    <div className="mobile-media-hub sc-v4-media media-v3 space-y-3">
      <MediaCompactHeader />
      <MobileTabPills
        className="mb-0.5"
        variant="default"
        tabs={tabs}
        activeId={tab}
        onChange={(id) => onTabChange(id as MediaTab)}
      />

      {tab === "forYou" ? (
        <MediaForYouPanel clips={clips} sermons={sermons} onTabChange={onTabChange} />
      ) : null}
      {tab === "live" ? <MediaLiveStage layout="mobile" /> : null}
      {tab === "sermons" ? <MediaSermonsPanel initialVideos={sermons} /> : null}
      {tab === "clips" ? (
        <MediaClipsGrid
          clips={clips}
          browseLinks={browseLinks}
          compact
          layout="mobile"
          initialClipId={initialClipId}
          initialAutoPlay={initialAutoPlay}
        />
      ) : null}
    </div>
  );
}