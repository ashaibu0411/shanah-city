"use client";

import { MediaLiveStage } from "@/components/media/MediaLiveStage";
import { MediaSocialStrip } from "@/components/media/MediaSocialStrip";
import { SermonGridCard } from "@/components/sermons/SermonGridCard";
import { pickLatestEligibleSermon } from "@/lib/youtube-sermons-select";
import type { MediaClip } from "@/lib/types";
import type { SermonVideo } from "@/lib/youtube-sermons-shared";
import { getYouTubeClipThumbnail, parseYouTubeVideoId } from "@/lib/media-clips-utils";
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
  const latestSermon = pickLatestEligibleSermon(sermons);
  const previewClips = clips.slice(0, 4);

  return (
    <div className="media-v3-for-you space-y-4">
      <MediaLiveStage layout="mobile" featured replayVideo={latestSermon} />

      {latestSermon ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-night-900 dark:text-sand-50">Latest message</h2>
            <button
              type="button"
              onClick={() => onTabChange("sermons")}
              className="text-sm font-semibold text-clay-600 dark:text-gold-400"
            >
              All sermons →
            </button>
          </div>
          <SermonGridCard video={latestSermon} />
        </section>
      ) : null}

      {previewClips.length > 0 ? (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-night-900 dark:text-sand-50">Shorts</h2>
            <button
              type="button"
              onClick={() => onTabChange("clips")}
              className="text-sm font-semibold text-clay-600 dark:text-gold-400"
            >
              View all →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {previewClips.map((clip) => (
              <button
                key={clip.id}
                type="button"
                onClick={() => onTabChange("clips")}
                className="group overflow-hidden rounded-xl text-left ring-1 ring-night-900/10 dark:ring-white/10"
              >
                <div className="relative aspect-[9/16] bg-night-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={clipThumb(clip)}
                    alt=""
                    className="h-full w-full object-cover transition duration-500 group-active:scale-[1.02]"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-night-950/90 to-transparent p-2">
                    <p className="line-clamp-2 text-[11px] font-semibold text-white">{clip.title}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <MediaSocialStrip compact />
    </div>
  );
}