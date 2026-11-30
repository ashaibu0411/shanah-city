"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { SermonYouTubeEmbed } from "@/components/sermons/SermonYouTubeEmbed";
import { useSermonPlayer } from "@/components/sermons/SermonPlayerProvider";
import type { SermonVideo } from "@/lib/youtube-sermons-server";

type SermonMediaPanelProps = {
  video: SermonVideo;
  title: string;
  thumbnail: string;
  compact?: boolean;
  className?: string;
  mediaLayout?: boolean;
};

function SermonPlaybackHint({ compact, watching }: { compact: boolean; watching: boolean }) {
  if (watching) {
    return (
      <p
        className={`leading-relaxed text-sand-300/95 ${compact ? "mt-2 px-1 text-[11px]" : "mt-3 text-xs"}`}
      >
        Video plays while you stay in Shanah City. If you open another app or lock your phone, YouTube usually
        stops. For audio while multitasking, tap Listen once audio is published for this message.
      </p>
    );
  }

  return (
    <p
      className={`leading-snug text-night-600 dark:text-sand-400 ${
        compact ? "mx-3 mt-2 text-[11px]" : "mx-4 mt-2 text-xs"
      }`}
    >
      Watch is for video in the app. Listen is for background audio in other apps after your team publishes an
      audio file for this message.
    </p>
  );
}

export function SermonMediaPanel({
  video,
  title,
  thumbnail,
  compact = false,
  className = "",
  mediaLayout = false,
}: SermonMediaPanelProps) {
  const [showVideo, setShowVideo] = useState(false);
  const { permissions } = useAuth();
  const { playAudio, playWatch, loading, error, isCurrent, pause, resume, paused, playing } = useSermonPlayer();
  const listening = isCurrent(video.id);

  return (
    <div className={`sermon-media-panel ${className}`}>
      {showVideo ? (
        <div className={compact ? "p-2" : "p-3 md:p-4"}>
          <SermonYouTubeEmbed videoId={video.id} title={title} className="w-full" />
          <button
            type="button"
            className="mt-2 min-h-11 text-sm font-semibold underline"
            onClick={() => setShowVideo(false)}
          >
            Hide video
          </button>
          <SermonPlaybackHint compact={compact} watching />
        </div>
      ) : (
        <div className={`sermon-preview relative ${compact ? "aspect-video" : "aspect-video md:min-h-[280px] md:aspect-auto md:h-full"}`}>
          <Image src={thumbnail} alt="" fill className="sermon-preview-image object-cover" sizes="(max-width: 768px) 100vw, 50vw" />
          {mediaLayout ? (
            <button
              type="button"
              aria-label={`Play ${title} inline`}
              onClick={() => setShowVideo(true)}
              className="sermon-inline-trigger"
            >
              <span className="media-play-mark" aria-hidden="true">▶︎</span>
            </button>
          ) : null}
          <div className="absolute inset-0 sermon-player-scrim bg-gradient-to-t from-night-950/70 via-night-950/10 to-night-950/20" />
          <div className="sermon-controls absolute inset-x-0 bottom-0 z-10 flex flex-wrap gap-2 p-4">
            <button
              type="button"
              onClick={() => void playWatch({ ...video, title })}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-night-900 shadow-lg"
            >
              <span aria-hidden>▶︎</span> Watch
            </button>
            {!mediaLayout ? <button
              type="button"
              onClick={() => setShowVideo(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25"
            >
              Inline video
            </button> : null}
            <button
              type="button"
              disabled={loading && !listening}
              onClick={() => {
                if (listening && playing) {
                  if (paused) resume();
                  else pause();
                  return;
                }
                void playAudio({ ...video, title });
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-night-900/85 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-sm disabled:opacity-70"
            >
              {loading && !listening ? "Loading…" : listening && playing && !paused ? "Pause audio" : listening && paused ? "Resume audio" : "Listen"}
            </button>
          </div>
        </div>
      )}
      {!showVideo && !mediaLayout ? <SermonPlaybackHint compact={compact} watching={false} /> : null}
      {error ? (
        <div
          className="mx-3 mb-3 mt-1 rounded-lg bg-night-900 px-3 py-3 text-sm font-medium leading-relaxed text-white ring-1 ring-sand-400/40"
          role="alert"
        >
          <p className="!text-white">{error}</p>
          {permissions.canManageAdmin ? (
            <Link href="/admin/sermons" className="mt-2 inline-block font-bold !text-gold-300 underline">
              Publish Listen audio for this message →
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
