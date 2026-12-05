import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { communityPostMediaItems } from "@/lib/community-post-media";
import { getCommunityPostsForViewer } from "@/lib/member-server";

/** Serves a stored poster only when the viewer can already see the post. */
export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) {
    return NextResponse.json({ error: "Sign in to view community media." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const postId = searchParams.get("postId")?.trim() ?? "";
  const mediaUrl = searchParams.get("url")?.trim() ?? "";
  if (!postId || !mediaUrl) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }

  const posts = await getCommunityPostsForViewer(user.id);
  const post = posts.find((entry) => entry.id === postId);
  const item = post
    ? communityPostMediaItems(post).find((entry) => entry.type === "video" && entry.url === mediaUrl)
    : undefined;
  if (!item?.posterUrl) {
    return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });
  }

  return NextResponse.redirect(new URL(item.posterUrl, request.url), 307);
}
