"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAppShell } from "@/components/app/AppShellContext";
import { editorialPremium } from "@/components/app/editorial-premium";
import { MediaClipsGrid } from "@/components/media/MediaClipsGrid";
import { MediaCompactHeader } from "@/components/media/MediaCompactHeader";
import { MediaForYouPanel } from "@/components/media/MediaForYouPanel";
import { MediaLiveStage } from "@/components/media/MediaLiveStage";
import { MediaSermonsPanel } from "@/components/media/MediaSermonsPanel";
import { MobileMediaHub } from "@/components/media/MobileMediaHub";
import { MEDIA_HUB_TABS } from "@/lib/media-hub-tabs";
import { mediaDeepLinkFromSearch } from "@/lib/media-clips-utils";
import { pickLatestEligibleSermon } from "@/lib/youtube-sermons-select";
import type { ChurchSocialImages } from "@/lib/facebook-church-media";
import type { MediaClip, MediaTab } from "@/lib/types";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";

type MediaHubProps = {
  clips: MediaClip[];
  browseLinks: Array<{
    id: string;
    label: string;
    url: string;
    platform: string;
  }>;
  churchImages: ChurchSocialImages;
  sermons: SermonVideo[];
};

function MediaHubTabs({
  tab,
  clipsCount,
  onChange,
}: {
  tab: MediaTab;
  clipsCount: number;
  onChange: (tab: MediaTab) => void;
}) {
  return (
    <div className="media-v3-desktop-tabs mb-4 flex flex-wrap gap-2" role="tablist">
      {MEDIA_HUB_TABS.map(({ id, label }) => {
        const active = tab === id;
        const text = id === "clips" && clipsCount > 0 ? `${label} · ${clipsCount}` : label;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={active ? editorialPremium.tabActive : editorialPremium.tabIdle}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

export function MediaHub({ clips, browseLinks, churchImages, sermons }: MediaHubProps) {
  const { isMobileApp } = useAppShell();
  const searchParams = useSearchParams();
  const deepLink = useMemo(
    () => mediaDeepLinkFromSearch(clips, searchParams),
    [clips, searchParams],
  );
  const [tab, setTab] = useState<MediaTab>(deepLink.tab);
  const [layoutReady, setLayoutReady] = useState(false);
  const latestSermon = pickLatestEligibleSermon(sermons);

  useEffect(() => {
    setTab(deepLink.tab);
  }, [deepLink.tab]);

  useLayoutEffect(() => {
    setLayoutReady(true);
  }, []);

  useEffect(() => {
    document.body.dataset.mediaHub = "v3";
    return () => {
      delete document.body.dataset.mediaHub;
    };
  }, []);

  if (!layoutReady) {
    return (
      <div className="min-h-[40vh] bg-sand-50 dark:bg-night-950" aria-busy="true" aria-label="Loading media" />
    );
  }

  if (isMobileApp) {
    return (
      <MobileMediaHub
        clips={clips}
        browseLinks={browseLinks}
        churchImages={churchImages}
        sermons={sermons}
        initialTab={deepLink.tab}
        initialClipId={deepLink.clipId}
        initialAutoPlay={deepLink.autoPlay}
      />
    );
  }

  return (
    <div className="sc-v4 sc-v4-media media-v3 mx-auto max-w-5xl space-y-3" data-sc-theme="cinematic">
      <MediaCompactHeader title="Shanah City Media" />
      <p className="max-w-2xl text-sm leading-relaxed text-night-600 dark:text-sand-300">
        Live worship, messages, and short highlights from Aurora and Accra.
      </p>

      <MediaHubTabs tab={tab} clipsCount={clips.length} onChange={setTab} />

      {tab === "forYou" ? (
        <MediaForYouPanel clips={clips} sermons={sermons} onTabChange={setTab} />
      ) : null}
      {tab === "live" ? <MediaLiveStage replayVideo={latestSermon} /> : null}
      {tab === "sermons" ? <MediaSermonsPanel initialVideos={sermons} /> : null}
      {tab === "clips" ? (
        <MediaClipsGrid
          clips={clips}
          browseLinks={browseLinks}
          initialClipId={deepLink.clipId}
          initialAutoPlay={deepLink.autoPlay}
        />
      ) : null}
    </div>
  );
}