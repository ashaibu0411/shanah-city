"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useOnAppRefresh } from "@/hooks/useOnAppRefresh";
import { readJsonResponse } from "@/lib/read-json-response";
import type { CommunityPost } from "@/lib/member-types";
import {
  COMMUNITY_FEED_FILTERS,
  filterCommunityPosts,
  type CommunityFeedFilter,
} from "@/lib/community-ui-utils";
import { isConfirmedCommunityQaContent } from "@/lib/community-qa-content";
import { isUrgentAlertCommunityPostId } from "@/lib/urgent-alert-utils";
import { useMentionMembers } from "@/components/mentions/useMentionAutocomplete";
import { CommunityComposer } from "@/components/community/CommunityComposer";
import { CommunityFeedTabs } from "@/components/community/CommunityFeedTabs";
import { CommunityPostCard } from "@/components/community/CommunityPostCard";
import { CommunityStatusRow } from "@/components/community/CommunityStatusRow";
import { CommunityVideoHighlights } from "@/components/community/CommunityVideoHighlights";
import { CommunityV8Header } from "@/components/community/CommunityV8Header";
import { SectionTitle } from "@/components/ui";

export function CommunityFeed({
  initialPosts,
  initialFilter,
  initialGroupId,
  groupFilterLabel,
  hideFilterTabs = false,
  hideComposer = false,
  lockedFilter,
  excludePostTypes,
  includePostTypes,
  postCardVariant = "default",
  bookmarkedIds,
  onToggleBookmark,
  stackedLayout,
}: {
  initialPosts: CommunityPost[];
  initialFilter?: CommunityFeedFilter;
  initialGroupId?: string;
  groupFilterLabel?: string;
  hideFilterTabs?: boolean;
  hideComposer?: boolean;
  /** Mobile social feed: composer → portrait stories → highlights → posts */
  stackedLayout?: "v5" | "v6" | "v8";
  /** When set, feed tabs are hidden and this filter is always applied. */
  lockedFilter?: CommunityFeedFilter;
  excludePostTypes?: CommunityPost["type"][];
  includePostTypes?: CommunityPost["type"][];
  postCardVariant?: "default" | "couples";
  bookmarkedIds?: Set<string>;
  onToggleBookmark?: (postId: string) => void;
}) {
  const premium = stackedLayout === "v8";
  const social = stackedLayout === "v6" || premium;
  const [posts, setPosts] = useState(() =>
    initialPosts.filter((post) => !isConfirmedCommunityQaContent(post)),
  );
  const [query, setQuery] = useState("");
  const refreshInFlight = useRef(false);
  const { members: mentionMembers } = useMentionMembers();
  const [filter, setFilter] = useState<CommunityFeedFilter>(() => {
    if (lockedFilter) return lockedFilter;
    if (initialFilter) return initialFilter;
    if (typeof window === "undefined") return "all";
    const hash = window.location.hash;
    if (!hash.startsWith("#post-")) return "all";
    const postId = decodeURIComponent(hash.slice("#post-".length));
    return isUrgentAlertCommunityPostId(postId) ? "announcement" : "all";
  });
  const groupId = initialGroupId?.trim() || "";

  useEffect(() => {
    setPosts(initialPosts.filter((post) => !isConfirmedCommunityQaContent(post)));
  }, [initialPosts]);

  useOnAppRefresh(() => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    const refreshQuery = groupId
      ? `?groupId=${encodeURIComponent(groupId)}&types=prayer,praise,general,announcement`
      : "";
    void fetch(`/api/community${refreshQuery}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await readJsonResponse<{ posts?: CommunityPost[] }>(response);
        if (response.ok && data.posts) {
          setPosts(data.posts.filter((post) => !isConfirmedCommunityQaContent(post)));
        }
      })
      .catch(() => undefined)
      .finally(() => {
        refreshInFlight.current = false;
      });
  });

  useEffect(() => {
    if (!premium || lockedFilter || initialFilter) return;
    try {
      const saved = sessionStorage.getItem("community-feed-filter");
      if (saved && COMMUNITY_FEED_FILTERS.some((entry) => entry.id === saved)) {
        setFilter(saved as CommunityFeedFilter);
      }
      const y = Number(sessionStorage.getItem("community-feed-scroll"));
      if (Number.isFinite(y) && y > 0) {
        window.requestAnimationFrame(() => window.scrollTo(0, y));
      }
    } catch {
      /* private mode */
    }
  }, [premium, lockedFilter, initialFilter]);

  useEffect(() => {
    if (!premium) return;
    const onScroll = () => {
      try {
        sessionStorage.setItem("community-feed-scroll", String(window.scrollY));
      } catch {
        /* private mode */
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [premium]);

  const activeFilter = lockedFilter ?? filter;

  const filteredPosts = useMemo(() => {
    let list = filterCommunityPosts(posts, activeFilter);
    if (groupId) {
      list = list.filter((post) => post.targetGroupId === groupId);
    }
    if (excludePostTypes?.length) {
      const excluded = new Set(excludePostTypes);
      list = list.filter((post) => !excluded.has(post.type));
    }
    if (includePostTypes?.length) {
      const included = new Set(includePostTypes);
      list = list.filter((post) => included.has(post.type));
    }
    const needle = query.trim().toLowerCase();
    if (needle) {
      list = list.filter((post) => `${post.author} ${post.content}`.toLowerCase().includes(needle));
    }
    return list;
  }, [posts, activeFilter, groupId, excludePostTypes, includePostTypes, query]);

  function updatePost(updated: CommunityPost) {
    setPosts((current) =>
      current.map((post) =>
        post.id === updated.id
          ? { ...updated, canManage: updated.canManage ?? post.canManage }
          : post,
      ),
    );
  }

  function removePost(postId: string) {
    setPosts((current) => current.filter((post) => post.id !== postId));
  }

  function prependPost(post: CommunityPost) {
    setPosts((current) => [{ ...post, canManage: post.canManage ?? true }, ...current]);
  }

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#post-")) return;

    const scrollToPost = () => {
      const target = document.querySelector(hash);
      if (!target) return false;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      target.classList.add("community-post-card-highlight");
      window.setTimeout(() => target.classList.remove("community-post-card-highlight"), 3200);
      return true;
    };

    if (scrollToPost()) return;

    const retry = window.setInterval(() => {
      if (scrollToPost()) {
        window.clearInterval(retry);
      }
    }, 120);

    return () => window.clearInterval(retry);
  }, [filteredPosts.length]);

  const postCards = (
    <>
      {filteredPosts.length === 0 ? (
        <div className="community-feed-card community-feed-empty">
          <p className="text-[15px] font-semibold text-night-900 font-display">No posts yet</p>
          <p className="mt-1 text-sm text-night-600">
            {activeFilter === "all"
              ? "Be the first to share a prayer, praise, or update with the community."
              : premium && activeFilter === "announcement"
                ? "No testimonies yet."
                : `No ${entryLabel(activeFilter)} posts yet.`}
          </p>
        </div>
      ) : (
        filteredPosts.map((post) => (
          <CommunityPostCard
            key={post.id}
            post={post}
            onUpdate={updatePost}
            onDelete={removePost}
            mentionMembers={mentionMembers}
            variant={postCardVariant}
            feedLayout={stackedLayout === "v5" || social ? "social" : "default"}
            bookmarked={bookmarkedIds?.has(post.id)}
            onToggleBookmark={
              onToggleBookmark ? () => onToggleBookmark(post.id) : undefined
            }
          />
        ))
      )}
    </>
  );

  return (
    <div
      className={`community-feed community-feed-solid min-w-0 max-w-full${
        social ? " community-feed-v6" : stackedLayout === "v5" ? " community-feed-v5" : ""
      }`}
    >
      {groupFilterLabel && groupId && !hideFilterTabs ? (
        <p className="mb-4 rounded-2xl border border-violet-200/80 bg-violet-50/70 px-4 py-3 text-sm text-night-800">
          Showing <strong>{groupFilterLabel}</strong> prayer &amp; praise on Community. Only members
          of this group can see these posts.
        </p>
      ) : null}
      {premium ? <CommunityV8Header query={query} onQueryChange={setQuery} /> : null}
      <div className="community-feed-header">
        {!hideComposer ? (
          <CommunityComposer
            onLocalPost={prependPost}
            mentionMembers={mentionMembers}
            defaultTargetGroupId={groupId}
            defaultTargetGroupName={groupFilterLabel}
            barVariant={social ? "v6" : "default"}
          />
        ) : null}

      </div>

      {social ? (
        <CommunityStatusRow variant="feed" presentation="v6" />
      ) : stackedLayout === "v5" ? (
        <>
          <CommunityStatusRow variant="feed" presentation="portrait" />
          <CommunityVideoHighlights posts={posts} />
        </>
      ) : null}

      {!hideFilterTabs ? (
        <CommunityFeedTabs
          activeFilter={activeFilter}
          sticky
          variant={premium ? "v8" : stackedLayout === "v6" ? "v6" : "default"}
          onChange={(next) => {
            setFilter(next);
            if (premium) {
              try {
                sessionStorage.setItem("community-feed-filter", next);
              } catch {
                /* private mode */
              }
            }
          }}
        />
      ) : null}

      {premium ? (
        <CommunityVideoHighlights posts={posts} layout="v8" />
      ) : stackedLayout === "v6" ? (
        <CommunityVideoHighlights posts={posts} layout="v6" />
      ) : null}

      <div className="community-feed-posts">
        {postCards}
      </div>
    </div>
  );
}

function entryLabel(filter: CommunityFeedFilter) {
  return COMMUNITY_FEED_FILTERS.find((entry) => entry.id === filter)?.label.toLowerCase() ?? filter;
}

export function CommunityPreview({ initialPosts }: { initialPosts: CommunityPost[] }) {
  return (
    <section className="mb-8">
      <SectionTitle title="Community pulse" href="/community" />
      <div className="community-feed community-feed-preview">
        <div className="community-feed-posts">
          {initialPosts.slice(0, 2).map((post) => (
            <CommunityPostCard
              key={post.id}
              post={post}
              onUpdate={() => undefined}
              compact
            />
          ))}
        </div>
      </div>
    </section>
  );
}
