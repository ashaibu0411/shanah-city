"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAppShell } from "@/components/app/AppShellContext";
import { MediaTabs } from "@/components/media/MediaTabs";
import { MediaClipsGrid } from "@/components/media/MediaClipsGrid";
import { MediaCompactHeader } from "@/components/media/MediaCompactHeader";
import { MediaForYouPanel } from "@/components/media/MediaForYouPanel";
import { MediaLiveStage } from "@/components/media/MediaLiveStage";
import { MediaSermonsPanel } from "@/components/media/MediaSermonsPanel";
import { MobileMediaHub } from "@/components/media/MobileMediaHub";
import { mediaDeepLinkFromSearch } from "@/lib/media-clips-utils";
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
  sermons: SermonVideo[];
};

export function MediaHub({ clips, browseLinks, sermons }: MediaHubProps) {
  const { isMobileApp } = useAppShell();
  const searchParams = useSearchParams();
  const deepLink = useMemo(
    () => mediaDeepLinkFromSearch(clips, searchParams),
    [clips, searchParams],
  );
  const tab = deepLink.tab;
  const [layoutReady, setLayoutReady] = useState(false);

  function setTab(nextTab: MediaTab) {
    window.history.pushState(null, "", nextTab === "forYou" ? "/live" : `/live?tab=${nextTab}`);
  }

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
      <div className="media-v3 min-h-[40vh]" aria-busy="true" aria-label="Loading media" />
    );
  }

  if (isMobileApp) {
    return (
      <MobileMediaHub
        clips={clips}
        browseLinks={browseLinks}
        sermons={sermons}
        tab={tab}
        onTabChange={setTab}
        initialClipId={deepLink.clipId}
        initialAutoPlay={deepLink.autoPlay}
      />
    );
  }

  return (
    <div className="sc-v4-media media-v3 mx-auto max-w-5xl space-y-3">
      <MediaCompactHeader title="Shanah City Media" />
      <MediaTabs tab={tab} onChange={setTab} />

      <div id="media-panel" role="tabpanel" aria-labelledby={`media-tab-${tab}`}>
        {tab === "forYou" ? (
          <MediaForYouPanel clips={clips} sermons={sermons} onTabChange={setTab} />
        ) : null}
        {tab === "live" ? <MediaLiveStage /> : null}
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
    </div>
  );
}
