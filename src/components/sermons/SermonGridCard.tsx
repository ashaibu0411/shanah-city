"use client";

import { useState } from "react";
import Image from "next/image";
import { SermonMediaPanel } from "@/components/sermons/SermonMediaPanel";
import { formatSermonDate, type SermonVideo } from "@/lib/youtube-sermons-shared";

export function SermonGridCard({ video }: { video: SermonVideo }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <article className="sermon-v5-row overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-night-900/5">
      <button type="button" onClick={() => setExpanded(v => !v)} aria-expanded={expanded} aria-label={`${expanded ? "Close" : "Open"} ${video.title}`} className="flex w-full items-center gap-3 p-3 text-left min-h-[88px]">
        <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md"><Image src={video.thumbnailUrl} alt="" fill sizes="64px" className="object-cover" /></span>
        <span className="min-w-0 flex-1"><span className="block font-semibold leading-snug text-night-900 dark:text-sand-50">{video.title}</span><span className="mt-1 block text-xs text-night-600 dark:text-sand-300">{formatSermonDate(video.publishedAt)}</span></span>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-night-900/20 text-night-900 dark:border-sand-200/30 dark:text-sand-50" aria-hidden>{expanded ? "−" : "▶"}</span>
      </button>
      {expanded && <>
      <SermonMediaPanel
        video={video}
        title={video.title}
        thumbnail={video.thumbnailUrl}
        compact
        className="bg-night-900"
      />
      <div className="p-4">
        <a
          href={video.watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block text-sm font-semibold text-night-600 hover:text-night-900 dark:text-sand-300"
        >
          Open on YouTube →
        </a>
      </div>
      </>}
    </article>
  );
}
