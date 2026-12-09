import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { communityPostMediaItems } from "@/lib/community-post-media";
import { communityPosterAccess } from "@/lib/community-poster";
import { openCommunityPoster } from "@/lib/community-poster-server";
import { communityPostReadable, getCommunityPostById } from "@/lib/member-server";

export const runtime = "nodejs";

/**
 * Serves poster bytes after the viewer is allowed to see the post.
 * The response is the image itself. It does not redirect to blob storage.
 */
export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const { searchParams } = new URL(request.url);
  const postId = searchParams.get("postId")?.trim() ?? "";
  const mediaUrl = searchParams.get("url")?.trim() ?? "";

  if (!user) {
    return NextResponse.json({ error: "Sign in to view community media." }, { status: 401 });
  }
  if (!postId || !mediaUrl) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }

  const loaded = await getCommunityPostById(postId);
  const post = loaded && (await communityPostReadable(loaded, user.id)) ? loaded : null;
  const item = post
    ? communityPostMediaItems(post).find((entry) => entry.type === "video" && entry.url === mediaUrl)
    : undefined;
  const access = communityPosterAccess({
    signedIn: true,
    postVisible: Boolean(post && item),
    posterUrl: item?.posterUrl,
  });
  if (access !== 200 || !item?.posterUrl) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }

  const image = await openCommunityPoster(item.posterUrl);
  if (!image) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }
  return image;
}
