"use client";

import { useState } from "react";
import Image from "next/image";
import { SermonMediaPanel } from "@/components/sermons/SermonMediaPanel";
import { formatSermonDate, type SermonVideo } from "@/lib/youtube-sermons-shared";

export function SermonGridCard({ video }: { video: SermonVideo }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <article className="sermon-v5-row">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-label={`${expanded ? "Close" : "Open"} ${video.title}`}
        className="media-sermon-trigger"
      >
        {!expanded ? (
          <span className="media-sermon-thumbnail">
            <Image src={video.thumbnailUrl} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 420px" className="object-cover" />
            <span className="media-play-mark" aria-hidden="true">▶</span>
          </span>
        ) : null}
        <span className="media-sermon-title">{video.title}</span>
        <span className="media-muted">{formatSermonDate(video.publishedAt)}</span>
      </button>
      {expanded && <>
      <SermonMediaPanel
        video={video}
        title={video.title}
        thumbnail={video.thumbnailUrl}
        compact
        className="media-sermon-player"
      />
      <div className="pt-1">
        <a
          href={video.watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="media-text-action"
        >
          Open on YouTube →
        </a>
      </div>
      </>}
    </article>
  );
}
