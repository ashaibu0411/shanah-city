"use client";

import { useMemo } from "react";
import type { CommunityPost } from "@/lib/member-types";
import { communityPostMediaItems } from "@/lib/community-post-media";
import { CommunityVideoPoster } from "@/components/community/CommunityVideoPoster";
type HighlightClip = {
  postId: string;
  author: string;
  url: string;
  posterUrl?: string;
  caption: string;
};

function resolveMediaUrl(url: string) {
  if (!url) return url;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:")) {
    return url;
  }
  if (typeof window !== "undefined") {
    try {
      return new URL(url, window.location.origin).toString();
    } catch {
      return url;
    }
  }
  return url;
}

export function CommunityVideoHighlights({
  posts,
  layout = "default",
}: {
  posts: CommunityPost[];
  layout?: "default" | "v6" | "v8";
}) {
  const compact = layout === "v6" || layout === "v8";
  const clips = useMemo(() => {
    const list: HighlightClip[] = [];
    for (const post of posts) {
      for (const item of communityPostMediaItems(post)) {
        if (item.type !== "video") continue;
        list.push({
          postId: post.id,
          author: post.author,
          url: item.url,
          posterUrl: item.posterUrl,
          caption: post.content.trim().slice(0, 64) || "Community highlight",
        });
        if (list.length >= 12) return list;
      }
    }
    return list;
  }, [posts]);

  if (clips.length === 0) return null;
  if (compact && clips.length < 2) return null;

  return (
    <section
      className={compact ? "community-v6-reels" : "community-v5-highlights"}
      aria-labelledby={compact ? "community-v6-reels-title" : "community-v5-highlights-title"}
    >
      <div className={compact ? "community-v6-reels__head" : "community-v5-highlights__head"}>
        <h2
          id={compact ? "community-v6-reels-title" : "community-v5-highlights-title"}
          className={compact ? "community-v6-reels__title" : "community-v5-highlights__title"}
        >
          {layout === "v8" ? "Highlights" : layout === "v6" ? "Reels" : "Community highlights"}
        </h2>
      </div>
      <div
        className={compact ? "community-v6-reels__track" : "community-v5-highlights__track"}
        role="list"
      >
        {clips.map((clip) => (
          <a
            key={`${clip.postId}-${clip.url}`}
            href={`#post-${clip.postId}`}
            className={
              compact ? "community-v6-reel-card community-v5-highlight-card" : "community-v5-highlight-card"
            }
            role="listitem"
          >
            {layout === "v8" ? (
              <CommunityVideoPoster
                posterUrl={clip.posterUrl ? resolveMediaUrl(clip.posterUrl) : undefined}
                label={clip.caption}
              />
            ) : (
              <HighlightVideoThumb url={clip.url} />
            )}
            <span className="community-v5-highlight-card__play" aria-hidden>
              ▶
            </span>
            {compact ? null : (
              <div className="community-v5-highlight-card__meta">
                <p className="community-v5-highlight-card__caption">{clip.caption}</p>
                <p className="community-v5-highlight-card__author">{clip.author}</p>
              </div>
            )}
          </a>
        ))}
      </div>
    </section>
  );
}

function HighlightVideoThumb({ url }: { url: string }) {
  const resolved = resolveMediaUrl(url);
  return (
    <video
      src={resolved}
      muted
      playsInline
      preload="metadata"
      className="community-v5-highlight-card__video"
    />
  );
}
