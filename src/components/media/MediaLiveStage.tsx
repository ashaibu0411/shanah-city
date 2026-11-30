"use client";

import { useAuth } from "@/components/auth/AuthProvider";
import { useEffect, useState } from "react";
import { ChurchFlyerImage } from "@/components/home/ChurchFlyerImage";
import { LiveStreamCountdown } from "@/components/live/LiveStreamCountdown";
import { LiveStreamNotifyPanel } from "@/components/live/LiveStreamNotifyPanel";
import { LiveStreamRemindMe } from "@/components/live/LiveStreamRemindMe";
import { LiveStreamSchedulePanel } from "@/components/live/LiveStreamSchedulePanel";
import { LiveStreamPlayer } from "@/components/live/LiveStreamPlayer";
import { useUpcomingLiveStreamSchedule } from "@/components/live/useLiveStreamSchedule";
import { MediaSocialStrip } from "@/components/media/MediaSocialStrip";
import { formatLiveStreamStartLabel, liveStreamPlatformLabel } from "@/lib/live-schedule-utils";
import { homeLiveSpotlightImage, homeLiveSpotlightMediaClass } from "@/lib/home-explore-tile-images";
import { StreamPreviewImage } from "@/components/live/StreamPreviewImage";
import { liveStream } from "@/lib/site";
import { getStreamPreviewForPlatform, streamPreviews } from "@/lib/streams";
import type { LiveStreamSchedule } from "@/lib/live-schedule-types";
import type { ReactNode } from "react";
import type { StreamPreview } from "@/lib/types";
import { ExternalLink } from "@/components/ui";

type MediaLiveStageProps = {
  layout?: "default" | "mobile";
  /** For You tab: tighter stack, social links optional. */
  featured?: boolean;
  children?: (live: { schedule: LiveStreamSchedule | null; videoId?: string } | null) => ReactNode;
};

export function MediaLiveStage({
  layout = "default",
  featured = false,
  children,
}: MediaLiveStageProps) {
  const { user, loading, permissions } = useAuth();
  const canManage = !loading && user && permissions.canManageLiveStream;
  const isMobile = layout === "mobile";
  const [active, setActive] = useState<StreamPreview>(streamPreviews[0]);
  const anyLive =
    liveStream.isLive ||
    liveStream.youtube.isLive ||
    liveStream.facebook.isLive;
  const { schedule, livePhase, loading: scheduleLoading, refresh } = useUpcomingLiveStreamSchedule();
  const scheduledLive = livePhase === "live";
  const showAsLive = anyLive || scheduledLive;
  const showStageCountdown =
    !showAsLive && !scheduleLoading && Boolean(schedule) && livePhase === "upcoming";
  const stagePreview = active;
  const stageTitle = showStageCountdown
    ? schedule!.title
    : showAsLive
      ? scheduledLive && schedule
        ? schedule.title
        : liveStream.title
      : active.label;
  const stageSubtitle = showStageCountdown
    ? formatLiveStreamStartLabel(schedule!.startsAt, "America/Denver")
    : showAsLive
      ? scheduledLive
        ? liveStreamPlatformLabel(schedule?.platform)
        : liveStream.scheduledAt
      : `${active.platform} · Shanah City`;
  useEffect(() => {
    if (scheduledLive && schedule) {
      setActive(getStreamPreviewForPlatform(schedule.platform));
    }
  }, [scheduledLive, schedule]);

  const showBrandedOffline = !showAsLive && !showStageCountdown && stagePreview.platform !== "Instagram";
  return (
    <div className="media-live-stage">
      <section aria-label="Featured livestream">
        <div className="media-cinema-card">
          {showStageCountdown || showBrandedOffline ? (
            <ChurchFlyerImage
              src={homeLiveSpotlightImage}
              alt=""
              sizes="(max-width: 768px) 100vw, 920px"
              className={`h-full w-full object-cover ${homeLiveSpotlightMediaClass}`}
            />
          ) : (
            <LiveStreamPlayer preview={stagePreview} compact streamLive={showAsLive} />
          )}
        </div>

        <div className="media-live-v4-metadata">
          <div>
            <p className="media-service-state">
              {showAsLive ? <><span aria-hidden="true" /> Live now</> :
                showStageCountdown ? "Upcoming service" :
                showBrandedOffline ? "Live worship" : stagePreview.platform}
            </p>
            <h2 className="font-display">{showBrandedOffline ? "We’re between broadcasts" : stageTitle}</h2>
            <p className="media-muted">{showBrandedOffline ? liveStream.scheduledAt : stageSubtitle}</p>
          </div>
          {showStageCountdown ? (
            <div className="media-reminder">
              <LiveStreamCountdown schedule={schedule!} variant="media" onComplete={refresh} />
              <LiveStreamRemindMe key={schedule!.id} schedule={schedule!} />
            </div>
          ) : showAsLive || showBrandedOffline ? (
            <ExternalLink href={active.url} className="media-action">
              {showAsLive ? "Open on" : "Watch on"} {active.platform} <span aria-hidden="true">↗</span>
            </ExternalLink>
          ) : null}
        </div>
      </section>

      {!featured ? (
        <div>
          <p className="media-live-v4-channels-label mb-2 px-0.5 text-sm font-semibold">
            Channels
          </p>
          <div className="flex gap-2.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {streamPreviews.map((preview) => {
              const selected = active.id === preview.id;
              return (
                <button
                  key={preview.id}
                  type="button"
                  onClick={() => setActive(preview)}
                  aria-pressed={selected}
                  className="media-v6-channel flex shrink-0 flex-col items-center gap-1.5"
                >
                  <span
                    className={`relative overflow-hidden rounded-full p-[2px] ${
                      selected ? "bg-[var(--color-accent-strong)]" : "bg-[var(--color-border)]"
                    }`}
                  >
                    <span className="relative block h-14 w-14 overflow-hidden rounded-full bg-[var(--color-bg-soft)]">
                      <StreamPreviewImage
                        preview={preview}
                        alt=""
                        className="mobile-media h-full w-full object-cover"
                      />
                    </span>
                  </span>
                  <span className="media-live-v4-channel-name max-w-[4.5rem] truncate text-[10px] font-semibold text-night-700">
                    {preview.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

      ) : null}
      {!featured ? <MediaSocialStrip compact /> : null}
      {(!scheduleLoading || anyLive) && children?.(showAsLive
        ? { schedule, videoId: active.videoId || liveStream.youtube.videoId }
        : null)}

      {canManage && !featured ? <details className="media-v6-manage"><summary>Manage Media</summary><div className="media-v6-admin space-y-3"><LiveStreamNotifyPanel
        compact={isMobile}
        isLive={showAsLive}
        platform={stagePreview.id}
        streamTitle={showAsLive ? stageTitle : active.label}
      />

      <LiveStreamSchedulePanel compact={isMobile} /></div></details> : null}
    </div>
  );
}
