"use client";

import Link from "next/link";
import { MediaLiveStage } from "@/components/media/MediaLiveStage";
import { MediaSocialStrip } from "@/components/media/MediaSocialStrip";
import { SermonGridCard } from "@/components/sermons/SermonGridCard";
import { pickLatestEligibleSermon } from "@/lib/youtube-sermons-select";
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
  const latestSermon = pickLatestEligibleSermon(sermons);
  const previewClips = clips.slice(0, 4);

  return (
    <div className="media-v3-for-you space-y-4">
      <MediaLiveStage layout="mobile" featured />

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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {previewClips.map((clip) => (
              <Link
                key={clip.id}
                href={mediaClipPageHref(clip.id)}
                className="group overflow-hidden rounded-xl text-left ring-1 ring-night-900/10 dark:ring-white/10"
              >
                <div className="aspect-[4/5] bg-night-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={clipThumb(clip)}
                    alt=""
                    className="h-full w-full object-cover transition duration-500 group-active:opacity-80"
                  />
                </div>
                <p className="line-clamp-2 px-2 py-1.5 text-sm font-semibold">{clip.title}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <MediaSocialStrip compact />
    </div>
  );
}