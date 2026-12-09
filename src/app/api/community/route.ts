import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { canManageCommunityPost, canManageCommunityComment } from "@/lib/community-access-server";
import { attachCanManageToPostComments } from "@/lib/community-comment-access";
import {
  enrichCommunityPostsForViewer,
  toggleCommunityCommentReaction,
} from "@/lib/community-comment-reaction-server";
import { attachCanManageToPosts } from "@/lib/community-post-access";
import {
  toggleCommunityPostReaction,
} from "@/lib/community-post-reaction-server";
import { isPostReactionKind } from "@/lib/community-post-reactions";
import {
  COMMUNITY_POST_MAX_MEDIA,
  communityPostHasMedia,
  communityPostMediaSummary,
  parseCommunityPostMediaInput,
} from "@/lib/community-post-media";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { getPublicDisplayName } from "@/lib/member-display-name";
import { getGroups } from "@/lib/group-server";
import type { CommunityPost } from "@/lib/member-types";
import {
  addCommentToPost,
  addCommunityPost,
  deleteCommentFromPost,
  deleteCommunityPost,
  getCommentOnPost,
  communityPostReadable,
  getCommunityPostById,
  getCommunityPostsForViewer,
  updateCommentOnPost,
  updateCommunityPost,
} from "@/lib/member-server";
import { resolveMinistryHubCommunityTarget } from "@/lib/group-ministry-community-server";
import { listCommunityPostsForApi } from "@/lib/community-posts-api-server";
import { canAccessCovenantCommunity } from "@/lib/covenant-community-access";
import { isCovenantCommunityPost } from "@/lib/covenant-community-privacy";
import { notifyCommunityPost } from "@/lib/push-server";
import { communityPreviewWritesBlocked, presentCommunityPostForViewer } from "@/lib/community-poster";
import { isConfirmedCommunityQaAuthorEmail, isConfirmedCommunityQaContent } from "@/lib/community-qa-content";
import { notifyMemberMentions } from "@/lib/mention-notify-server";

function parseMemberPostType(value: unknown): CommunityPost["type"] | null {
  if (value === "prayer" || value === "praise" || value === "general") return value;
  return null;
}

async function resolveEditedPostFields(
  user: NonNullable<Awaited<ReturnType<typeof getUserFromSession>>>,
  post: CommunityPost,
  body: Record<string, unknown>,
) {
  const content = String(body.content ?? "").trim();
  if (!content && !communityPostHasMedia(post)) {
    return { error: "Add a message or keep the attached photo/video." as const };
  }

  const isAdmin = await canManageAsAdmin(user);
  let type = post.type;
  let targetGroupId = post.targetGroupId;
  let targetGroupName = post.targetGroupName;

  if (post.type === "announcement") {
    if (!isAdmin) {
      return { error: "Only Admin Group members can edit church news posts." as const };
    }
    type = "announcement";
    const nextTargetGroupId = body.targetGroupId ? String(body.targetGroupId).trim() : "";
    if (nextTargetGroupId) {
      const groups = await getGroups();
      const group = groups.find((entry) => entry.id === nextTargetGroupId);
      if (!group) {
        return { error: "Target group not found." as const };
      }
      targetGroupId = group.id;
      targetGroupName = group.name;
    } else {
      targetGroupId = undefined;
      targetGroupName = undefined;
    }
  } else {
    const requestedType = parseMemberPostType(body.type);
    if (requestedType) {
      type = requestedType;
    } else if (body.type === "announcement") {
      return { error: "Only Admin Group members can post church news." as const };
    }
    if (post.targetGroupId) {
      targetGroupId = post.targetGroupId;
      targetGroupName = post.targetGroupName;
    } else {
      targetGroupId = undefined;
      targetGroupName = undefined;
    }
  }

  return {
    update: { content, type, targetGroupId, targetGroupName },
  };
}

async function finalizeCommunityPostForViewer(
  post: CommunityPost,
  user: Awaited<ReturnType<typeof getUserFromSession>>,
) {
  const isAdmin = user ? await canManageAsAdmin(user) : false;
  const [enriched] = await enrichCommunityPostsForViewer([post], user?.id);
  const withPostAccess = attachCanManageToPosts([enriched], user, isAdmin)[0];
  return presentCommunityPostForViewer(
    attachCanManageToPostComments([withPostAccess], user, isAdmin)[0],
  );
}

async function viewerCanSeePost(postId: string, userId?: string | null) {
  const post = await getCommunityPostById(postId);
  if (!post || isConfirmedCommunityQaContent(post)) return false;
  return communityPostReadable(post, userId);
}

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const { searchParams } = new URL(request.url);
  const posts = await listCommunityPostsForApi(user, {
    groupId: searchParams.get("groupId") ?? searchParams.get("group") ?? undefined,
    types: searchParams.get("types") ?? undefined,
  });
  return NextResponse.json({ posts });
}

export async function POST(request: Request) {
  if (communityPreviewWritesBlocked()) {
    return NextResponse.json(
      { error: "This preview cannot change community records." },
      { status: 403 },
    );
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  const body = await request.json();
  const authorName = user ? getPublicDisplayName(user) : body.author ?? "Member";

  if (body.action === "comment" || body.action === "reply") {
    const targetPost = await getCommunityPostById(String(body.postId ?? ""));
    if (!targetPost || isConfirmedCommunityQaContent(targetPost) || !(await viewerCanSeePost(targetPost.id, user?.id))) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    const parentCommentId =
      body.action === "reply" ? String(body.parentCommentId ?? body.commentId ?? "").trim() : "";
    if (body.action === "reply" && !parentCommentId) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    const comment = await addCommentToPost(body.postId, {
      id: `c-${Date.now()}`,
      author: authorName,
      authorId: user?.id,
      content: String(body.content ?? "").trim(),
      createdAt: new Date().toISOString(),
      parentId: parentCommentId || undefined,
    });
    if (!comment) {
      const postExists = await getCommunityPostById(String(body.postId ?? ""));
      if (!postExists) {
        return NextResponse.json({ error: "Post not found." }, { status: 404 });
      }
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }
    const post = await finalizeCommunityPostForViewer(comment, user);
    if (user && body.content && !isCovenantCommunityPost(targetPost)) {
      void notifyMemberMentions({
        authorId: user.id,
        authorName,
        content: String(body.content ?? "").trim(),
        url: `/community#post-${String(body.postId ?? "")}`,
        contextLabel: "Community comment",
        preferenceKey: "announcements",
      });
    }
    return NextResponse.json({ post });
  }

  if (body.action === "editComment" || body.action === "deleteComment") {
    if (!user) {
      return NextResponse.json({ error: "Sign in to manage your comment." }, { status: 401 });
    }

    const postId = String(body.postId ?? "").trim();
    const commentId = String(body.commentId ?? "").trim();
    if (!postId || !commentId || !(await viewerCanSeePost(postId, user.id))) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    const existing = await getCommentOnPost(postId, commentId);
    if (!existing) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    if (!(await canManageCommunityComment(user, existing))) {
      return NextResponse.json(
        { error: "You can only edit or delete your own comments." },
        { status: 403 },
      );
    }

    if (body.action === "deleteComment") {
      const updated = await deleteCommentFromPost(postId, commentId);
      if (!updated) {
        return NextResponse.json({ error: "Comment not found." }, { status: 404 });
      }
      const post = await finalizeCommunityPostForViewer(updated, user);
      return NextResponse.json({ post });
    }

    const content = String(body.content ?? "").trim();
    if (!content) {
      return NextResponse.json({ error: "Add a message." }, { status: 400 });
    }

    const updated = await updateCommentOnPost(postId, commentId, content);
    if (!updated) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }
    const post = await finalizeCommunityPostForViewer(updated, user);
    return NextResponse.json({ post });
  }

  if (body.action === "reactComment") {
    const commentId = String(body.commentId ?? "").trim();
    const kind = String(body.kind ?? "").trim();

    if (!user) {
      return NextResponse.json({ error: "Sign in to react to comments." }, { status: 401 });
    }

    if (!commentId) {
      return NextResponse.json({ error: "Comment not found." }, { status: 404 });
    }

    if (!isPostReactionKind(kind)) {
      return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
    }

    const commentPostId = String(body.postId ?? "").trim();
    if (!commentPostId || !(await viewerCanSeePost(commentPostId, user.id))) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    try {
      await toggleCommunityCommentReaction({ commentId, userId: user.id, kind });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not react.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const postId = String(body.postId ?? "").trim();
    if (!postId) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    const refreshed = await getCommunityPostById(postId);
    if (!refreshed) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    const enrichedPost = await finalizeCommunityPostForViewer(refreshed, user);
    return NextResponse.json({ post: enrichedPost });
  }

  if (body.action === "react") {
    const postId = String(body.postId ?? "").trim();
    const targetPost = postId ? await getCommunityPostById(postId) : null;
    if (!targetPost || isConfirmedCommunityQaContent(targetPost) || !(await viewerCanSeePost(targetPost.id, user?.id))) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    const kind = String(body.kind ?? "").trim();

    if (!user) {
      return NextResponse.json({ error: "Sign in to react to posts." }, { status: 401 });
    }

    if (!postId) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    if (!isPostReactionKind(kind)) {
      return NextResponse.json({ error: "Invalid reaction." }, { status: 400 });
    }

    try {
      await toggleCommunityPostReaction({ postId, userId: user.id, kind });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not react.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const refreshed = await getCommunityPostById(postId);
    if (!refreshed) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    const enrichedPost = await finalizeCommunityPostForViewer(refreshed, user);
    return NextResponse.json({ post: enrichedPost });
  }

  if (body.action === "edit" || body.action === "delete") {
    if (!user) {
      return NextResponse.json({ error: "Sign in to manage your post." }, { status: 401 });
    }

    const postId = String(body.postId ?? "").trim();
    if (!postId) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    const post = await getCommunityPostById(postId);
    if (!post || !(await viewerCanSeePost(postId, user.id))) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    if (!(await canManageCommunityPost(user, post))) {
      return NextResponse.json(
        { error: "You can only edit or delete your own posts." },
        { status: 403 },
      );
    }

    if (body.action === "delete") {
      const deleted = await deleteCommunityPost(postId);
      if (!deleted) {
        return NextResponse.json({ error: "Post not found." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, postId });
    }

    const resolved = await resolveEditedPostFields(user, post, body);
    if ("error" in resolved) {
      return NextResponse.json({ error: resolved.error }, { status: 400 });
    }

    const updated = await updateCommunityPost(postId, {
      ...resolved.update,
      authorId: post.authorId ?? user.id,
      author: post.author || getPublicDisplayName(user),
    });
    if (!updated) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    return NextResponse.json({
      post: presentCommunityPostForViewer({ ...updated, canManage: true }),
    });
  }

  const content = String(body.content ?? "").trim();
  const mediaItems = parseCommunityPostMediaInput(body);

  if (!content && mediaItems.length === 0) {
    return NextResponse.json({ error: "Add a message, photo, or video." }, { status: 400 });
  }

  if (mediaItems.length > COMMUNITY_POST_MAX_MEDIA) {
    return NextResponse.json(
      { error: `You can attach up to ${COMMUNITY_POST_MAX_MEDIA} photos or videos.` },
      { status: 400 },
    );
  }

  const mediaUrl = mediaItems[0]?.url;
  const mediaType = mediaItems[0]?.type as CommunityPost["mediaType"] | undefined;

  if (!user) {
    return NextResponse.json({ error: "Sign in to post." }, { status: 401 });
  }

  if (process.env.VERCEL_ENV === "production" && isConfirmedCommunityQaAuthorEmail(user.email)) {
    return NextResponse.json(
      { error: "This account cannot post on the live community." },
      { status: 403 },
    );
  }

  const rawType = body.type;
  let postType: CommunityPost["type"] = "prayer";
  if (rawType === "announcement") {
    postType = "announcement";
  } else {
    postType = parseMemberPostType(rawType) ?? "prayer";
  }

  if (postType === "announcement") {
    if (!(await canManageAsAdmin(user))) {
      return NextResponse.json(
        { error: "Only Admin Group members can post church announcements." },
        { status: 403 },
      );
    }
  }

  let targetGroupId = body.targetGroupId ? String(body.targetGroupId).trim() : undefined;
  let targetGroupName = body.targetGroupName ? String(body.targetGroupName).trim() : undefined;
  if (isCovenantCommunityPost({ targetGroupId }) && !(await canAccessCovenantCommunity(user.id))) {
    return NextResponse.json({ error: "This community is private." }, { status: 403 });
  }

  if (postType === "announcement" && targetGroupId) {
    const groups = await getGroups();
    const group = groups.find((entry) => entry.id === targetGroupId);
    if (!group) {
      return NextResponse.json({ error: "Target group not found." }, { status: 404 });
    }
    targetGroupName = group.name;
  } else if (postType !== "announcement" && targetGroupId) {
    try {
      const target = await resolveMinistryHubCommunityTarget(user, targetGroupId);
      targetGroupId = target.targetGroupId;
      targetGroupName = target.targetGroupName;
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Invalid group target." },
        { status: 400 },
      );
    }
  } else if (postType !== "announcement") {
    targetGroupId = undefined;
    targetGroupName = undefined;
  }

  const post = await addCommunityPost({
    id: String(Date.now()),
    author: authorName,
    authorId: user.id,
    campusId: body.campusId ?? user.campusId ?? "colorado",
    content: content || "",
    mediaUrl,
    mediaType,
    mediaItems: mediaItems.length ? mediaItems : undefined,
    timeAgo: "Just now",
    type: postType,
    reactions: 0,
    targetGroupId,
    targetGroupName,
    comments: [],
    createdAt: new Date().toISOString(),
  });

  if (!isCovenantCommunityPost({ targetGroupId })) {
    await notifyCommunityPost({
      authorId: user.id,
      authorName,
      content: content || communityPostMediaSummary(mediaItems),
      type: postType,
      targetGroupId,
      targetGroupName,
    });
  }

  if (content && !isCovenantCommunityPost({ targetGroupId })) {
    void notifyMemberMentions({
      authorId: user.id,
      authorName,
      content,
      url: `/community#post-${post.id}`,
      contextLabel: "Community post",
      preferenceKey: "announcements",
    });
  }

  return NextResponse.json({ post: presentCommunityPostForViewer(post) }, { status: 201 });
}
