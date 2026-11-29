"use client";

import Link from "next/link";
import { MediaLiveStage } from "@/components/media/MediaLiveStage";
import { MediaSocialStrip } from "@/components/media/MediaSocialStrip";
import { SermonGridCard } from "@/components/sermons/SermonGridCard";
import { isActiveBroadcastMessage, pickLatestEligibleSermon } from "@/lib/youtube-sermons-select";
import type { MediaClip } from "@/lib/types";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";
import { getYouTubeClipThumbnail, mediaClipPageHref, parseYouTubeVideoId } from "@/lib/media-clips-utils";
import type { MediaTab } from "@/lib/types";

type MediaForYouPanelProps = {
  clips: MediaClip[];
  sermons: SermonVideo[];
  onTabChange: (tab: MediaTab) => void;
};

function clipThumb(clip: MediaClip) {
  if (clip.thumbnail) return clip.thumbnail;
  const videoId = clip.videoId ?? (clip.platform === "youtube" ? parseYouTubeVideoId(clip.url) : null);
  if (videoId) return getYouTubeClipThumbnail(videoId);
  return "/streams/youtube-shanah-city.svg";
}

export function MediaForYouPanel({ clips, sermons, onTabChange }: MediaForYouPanelProps) {
  const previewClips = clips.slice(0, 4);

  return (
    <div className="media-v3-for-you media-discovery">
      <MediaLiveStage layout="mobile" featured>
        {(live) => {
          const latestSermon = pickLatestEligibleSermon(
            live ? sermons.filter((video) => !isActiveBroadcastMessage(video, live)) : sermons,
          );
          return latestSermon ? (
            <section className="media-shelf">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display media-section-title">Latest message</h2>
                <button
                  type="button"
                  onClick={() => onTabChange("sermons")}
                  className="media-text-action"
                >
                  All sermons →
                </button>
              </div>
              <SermonGridCard video={latestSermon} />
            </section>
          ) : null;
        }}
      </MediaLiveStage>

      {previewClips.length > 0 ? (
        <section className="media-shelf">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display media-section-title">Shorts</h2>
            <button
              type="button"
              onClick={() => onTabChange("clips")}
              className="media-text-action"
            >
              View all →
            </button>
          </div>
          <div className="media-short-shelf">
            {previewClips.map((clip) => (
              <Link
                key={clip.id}
                href={mediaClipPageHref(clip.id)}
                className="group min-w-0 text-left"
              >
                <div className="aspect-[9/14] overflow-hidden rounded-lg bg-[var(--color-bg-soft)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={clipThumb(clip)}
                    alt=""
                    className="h-full w-full object-cover transition duration-500 group-active:opacity-80"
                  />
                </div>
                <p className="line-clamp-2 py-2 text-sm font-semibold">{clip.title}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <MediaSocialStrip compact />
    </div>
  );
}