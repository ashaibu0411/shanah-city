import type { CommunityPost, CommunityPostMediaItem } from "@/lib/member-types";

/** Same-origin poster request. The storage address stays on the server. */
export function communityPosterProxyPath(postId: string, mediaUrl: string) {
  const params = new URLSearchParams({ postId, url: mediaUrl });
  return `/api/community/media/poster?${params.toString()}`;
}

export function communityPosterAccess(input: {
  signedIn: boolean;
  postVisible: boolean;
  posterUrl?: string | null;
}): 200 | 401 | 404 {
  if (!input.signedIn) return 401;
  if (!input.postVisible || !input.posterUrl?.trim()) return 404;
  return 200;
}

/** Preview deployments read production data, so they must not write community records. */
export function communityPreviewWritesBlocked() {
  return process.env.VERCEL_ENV === "preview";
}

export function communityPosterWritesAllowed() {
  return !communityPreviewWritesBlocked();
}

export function presentCommunityPostForViewer<T extends Pick<CommunityPost, "id" | "mediaItems">>(
  post: T,
): T {
  if (!post.mediaItems?.length) return post;
  const mediaItems: CommunityPostMediaItem[] = post.mediaItems.map((item) => {
    if (item.type !== "video" || !item.posterUrl) return item;
    return { ...item, posterUrl: communityPosterProxyPath(post.id, item.url) };
  });
  return { ...post, mediaItems };
}
