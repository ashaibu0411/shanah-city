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
import { SermonYouTubeEmbed } from "@/components/sermons/SermonYouTubeEmbed";
import { formatLiveStreamStartLabel, liveStreamPlatformLabel } from "@/lib/live-schedule-utils";
import { homeLiveSpotlightImage, homeLiveSpotlightMediaClass } from "@/lib/home-explore-tile-images";
import { StreamPreviewImage } from "@/components/live/StreamPreviewImage";
import { liveStream } from "@/lib/site";
import { getStreamPreviewForPlatform, streamPreviews } from "@/lib/streams";
import type { StreamPreview } from "@/lib/types";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";
import { Badge, ExternalLink } from "@/components/ui";

type MediaLiveStageProps = {
  layout?: "default" | "mobile";
  /** For You tab: tighter stack, social links optional. */
  featured?: boolean;
  mode?: "forYou" | "live";
  replayVideo?: SermonVideo | null;
};

export function MediaLiveStage({
  layout = "default",
  featured = false,
  replayVideo = null,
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
    ? formatLiveStreamStartLabel(schedule!.startsAt)
    : showAsLive
      ? scheduledLive
        ? liveStreamPlatformLabel(schedule?.platform)
        : liveStream.scheduledAt
      : `${active.platform} · Shanah City`;
  const stagePlatformLabel = showStageCountdown
    ? liveStreamPlatformLabel(schedule!.platform)
    : stagePreview.platform;

  useEffect(() => {
    if (scheduledLive && schedule) {
      setActive(getStreamPreviewForPlatform(schedule.platform));
    }
  }, [scheduledLive, schedule]);

  const showBrandedOffline = !showAsLive && !showStageCountdown && stagePreview.platform !== "Instagram";
  const showReplay =
    featured && !showAsLive && !showStageCountdown && Boolean(replayVideo?.id);
  const stageFrameClass = showStageCountdown
    ? "relative w-full min-h-[10.5rem] overflow-hidden sm:min-h-[12rem]"
    : showBrandedOffline
      ? "relative w-full min-h-[17rem] overflow-hidden bg-[#061329]"
      : isMobile
        ? "relative w-full aspect-[16/10] bg-black"
        : "relative w-full aspect-video bg-black";

  return (
    <div className={isMobile ? "space-y-2.5" : "space-y-3"}>
      <div className="media-cinema-card overflow-hidden rounded-2xl bg-night-950 shadow-app-lg ring-1 ring-night-900/10">
        <div className={stageFrameClass}>
          {showStageCountdown ? (
            <div className="relative min-h-[14rem] sm:min-h-[16rem]">
              <div className="absolute inset-0">
                <ChurchFlyerImage
                  src={homeLiveSpotlightImage}
                  alt=""
                  sizes="100vw"
                  className={`h-full w-full object-cover ${homeLiveSpotlightMediaClass}`}
                />
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night-950/92 via-night-950/55 to-night-950/25" />
              <div className="relative z-10 flex h-full min-h-[14rem] flex-col justify-end p-4 text-white sm:min-h-[16rem]">
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-gold-300">Upcoming service</p>
                <h2 className="mt-1 font-display text-xl font-semibold leading-tight">{stageTitle}</h2>
                <p className="mt-1 text-xs text-white/75">{stageSubtitle}</p>
                <div className="media-v3-countdown mt-3">
                  <LiveStreamCountdown schedule={schedule!} variant="home-flyer" onComplete={refresh} />
                </div>
                <div className="pointer-events-auto">
                  <LiveStreamRemindMe schedule={schedule} compact />
                </div>
              </div>
            </div>
          ) : showReplay && replayVideo ? (
            <div className="relative aspect-video bg-night-950">
              <div className="absolute inset-0">
                <ChurchFlyerImage
                  src={homeLiveSpotlightImage}
                  alt=""
                  sizes="100vw"
                  className={`h-full w-full object-cover opacity-40 ${homeLiveSpotlightMediaClass}`}
                />
              </div>
              <div className="relative z-10 h-full w-full">
                <SermonYouTubeEmbed videoId={replayVideo.id} title={replayVideo.title} className="h-full w-full" />
              </div>
            </div>
          ) : (
            <LiveStreamPlayer preview={stagePreview} compact streamLive={showAsLive} />
          )}
          {!showStageCountdown && !showBrandedOffline ? (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-night-950/50 via-transparent to-night-950/25" />
          ) : null}
          {!showBrandedOffline && !showStageCountdown && !showReplay ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
              {showAsLive ? (
                <Badge variant="live">
                  <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  Live now
                </Badge>
              ) : (
                <span className="rounded-full bg-black/50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/90 backdrop-blur-md">
                  Watch anytime
                </span>
              )}
              <span className="rounded-full bg-black/50 px-3 py-1 text-[10px] font-semibold text-white/85 backdrop-blur-md">
                {stagePlatformLabel}
              </span>
            </div>
          ) : null}
          {showReplay ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20">
              <span className="rounded-full bg-night-900/80 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gold-300 backdrop-blur-md">
                Latest replay
              </span>
            </div>
          ) : null}
        </div>
        <div
          className={
            isMobile
              ? "media-live-v4-metadata border-t border-night-900/8 bg-white px-3.5 py-3.5 text-night-900"
              : "border-t border-white/8 bg-gradient-to-r from-night-950 via-night-900 to-night-800 px-3.5 py-3.5 text-white"
          }
        >
          <p
            className={`text-[10px] font-bold uppercase tracking-[0.2em] ${
              isMobile ? "text-night-500" : "text-sand-300/80"
            }`}
          >
            {showAsLive
              ? "Now streaming"
              : showStageCountdown
                ? "Upcoming livestream"
                : showReplay
                  ? "Catch up"
                  : "Featured channel"}
          </p>
          <h2 className={`mt-1 font-home-hero font-semibold leading-snug tracking-tight ${isMobile ? "text-xl" : "text-2xl"}`}>
            {showReplay && replayVideo ? replayVideo.title : stageTitle}
          </h2>
          <p className={`mt-1 text-xs leading-relaxed ${isMobile ? "text-night-600" : "text-white/65"}`}>
            {showReplay ? "Latest message replay" : stageSubtitle}
          </p>
          {showStageCountdown ? (
            <p className={`mt-2 text-[11px] leading-snug ${isMobile ? "text-night-500" : "text-white/45"}`}>
              The player will appear here when we go live on {stagePlatformLabel}.
            </p>
          ) : null}
        </div>
      </div>

      {!featured ? (
        <>
      <div>
        <p className="media-live-v4-channels-label mb-2 px-0.5 text-[11px] font-bold uppercase tracking-[0.22em] text-night-500">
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
                className="media-v6-channel flex shrink-0 flex-col items-center gap-1.5"
              >
                <span
                  className={`relative overflow-hidden rounded-full p-[2px] ${
                    selected ? "bg-gold-500" : "bg-night-300"
                  }`}
                >
                  <span className="relative block h-14 w-14 overflow-hidden rounded-full bg-night-900 ring-2 ring-white">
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

      <ExternalLink
        href={active.url}
        className="media-live-v4-channel-link flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-night-900 via-night-800 to-night-900 px-4 py-3 text-sm font-bold tracking-tight text-white shadow-app-md transition active:scale-[0.99]"
      >
        Open on {active.platform} ↗
      </ExternalLink>
        </>
      ) : null}

      {!featured ? <MediaSocialStrip compact /> : null}

      {canManage ? <details className="media-v6-manage"><summary>Manage Media</summary><div className="media-v6-admin space-y-3"><LiveStreamNotifyPanel
        compact={isMobile}
        isLive={showAsLive}
        platform={stagePreview.id}
        streamTitle={showAsLive ? stageTitle : active.label}
      />

      <LiveStreamSchedulePanel compact={isMobile} /></div></details> : null}
    </div>
  );
}
