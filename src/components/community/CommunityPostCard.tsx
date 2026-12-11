"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/auth/AuthProvider";
import { getCampus } from "@/lib/site";
import type { Comment, CommunityPost } from "@/lib/member-types";
import { totalCommentCount } from "@/lib/community-comments";
import { prepareCommunityPostDisplay } from "@/lib/community-post-display";
import {
  COMMUNITY_SHARE_POST_TYPES,
  formatCommunityTimeAgo,
  postTypeLabel,
  reactionEmoji,
} from "@/lib/community-ui-utils";
import { CommunityPostActionsRow } from "@/components/community/CommunityPostActionsRow";
import { CommunityPostTypeBadge } from "@/components/community/CommunityPostTypeBadge";
import {
  postReactionButtons,
  topPostReactionEmojis,
  totalPostReactionCount,
  type CommunityPostReactionKind,
} from "@/lib/community-post-reactions";
import { CommunityCommentsSheet } from "@/components/community/CommunityCommentsSheet";
import { CommunityPostReactionsSheet } from "@/components/community/CommunityPostReactionsSheet";
import {
  IgCommentIcon,
  IgHeartIcon,
  IgShareIcon,
} from "@/components/community/CommunityPostIcons";
import { CommunityAvatar } from "@/components/community/CommunityAvatar";
import { BirthdayCelebrationCard } from "@/components/birthday/BirthdayCelebrationCard";
import { birthdayCelebrationMemberId, isBirthdayCelebrationPost, parseBirthdayCelebration } from "@/lib/birthday-center";
import { CommunityMediaCarousel } from "@/components/community/CommunityMediaCarousel";
import { CommunityPostShareSheet } from "@/components/community/CommunityPostShareSheet";
import { canManageCommunityPostClient } from "@/lib/community-post-access";
import { getPublicDisplayName } from "@/lib/member-display-name";
import { isUrgentAlertCommunityPostId } from "@/lib/urgent-alert-utils";
import { canManageCommunityComment } from "@/lib/community-comment-access";
import { MentionText } from "@/components/mentions/MentionText";
import type { MentionMember } from "@/lib/mentions";
import { communityPostHasMedia, communityPostMediaItems } from "@/lib/community-post-media";
import { couplesCommunityTopicForPost } from "@/lib/couple-community-ui";

function CommentIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-[18px] w-[18px] fill-none stroke-current" strokeWidth={1.8}>
      <path d="M12 20.25c4.97 0 9-3.694 9-8.25S16.97 3.75 12 3.75 3 7.444 3 12c0 2.104.859 4.023 2.273 5.484L4.5 20.25l3.75-.75Z" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-[18px] w-[18px] fill-none stroke-current" strokeWidth={1.8}>
      <path d="M16.5 8.25 12 3.75 7.5 8.25" />
      <path d="M12 4.5v10.5" />
      <path d="M6 12.75v4.125A2.625 2.625 0 0 0 8.625 19.5h6.75A2.625 2.625 0 0 0 18 16.875V12.75" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5 fill-current opacity-70">
      <path d="M8 1.5a3.25 3.25 0 0 0-3.25 3.25V7H4a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 4 15h8a1.5 1.5 0 0 0 1.5-1.5v-5A1.5 1.5 0 0 0 12 7h-.75V4.75A3.25 3.25 0 0 0 8 1.5Zm-1.75 3.25a1.75 1.75 0 1 1 3.5 0V7h-3.5V4.75Z" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5 fill-current opacity-60">
      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm5.02 3h-2.36a10.7 10.7 0 0 0-1.12-2.4A5.48 5.48 0 0 1 13.02 4.5ZM8 2.57c.58.74 1.08 1.74 1.42 2.93H6.58C6.92 4.31 7.42 3.31 8 2.57ZM5.46 4.5a10.7 10.7 0 0 0-1.12 2.4H1.98a5.48 5.48 0 0 1 3.48-2.4ZM1.98 7.5h2.36c.08.83.22 1.62.4 2.36H2.38A5.48 5.48 0 0 1 1.98 7.5Zm.4 3.14h2.36c.28.84.64 1.6 1.06 2.26H3.46A5.48 5.48 0 0 1 2.38 10.64Zm2.96 3.76c.42-.66.78-1.42 1.06-2.26h2.36c-.38 1.19-.88 2.19-1.46 2.93-1.02-.2-1.96-.52-2.96-.67Zm4.08.67c-.58-.74-1.08-1.74-1.42-2.93h2.84c-.34 1.19-.84 2.19-1.42 2.93ZM10.54 11.5c.18-.74.32-1.53.4-2.36h2.36a5.48 5.48 0 0 1-2.76 2.36c-.42-.66-.78-1.42-1.06-2.26Zm1.06-5.64c-.18-.74-.32-1.53-.4-2.36h2.36a5.48 5.48 0 0 1 2.76 2.36h-2.36c-.08.83-.22 1.62-.4 2.36Z" />
    </svg>
  );
}

function CouplesSparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 text-[var(--couples-muted)]">
      <path
        fill="currentColor"
        d="M12 2l1.2 4.2L17.5 7.5 13.2 8.7 12 13l-1.2-4.3L6.5 7.5l4.3-1.3L12 2Zm7 9 0.8 2.8L22.5 15l-2.7 0.8L19 18.5l-0.8-2.7L15.5 15l2.7-0.8L19 11Zm-14 0 0.8 2.8L8.5 15l-2.7 0.8L5 18.5l-0.8-2.7L1.5 15l2.7-0.8L5 11Z"
      />
    </svg>
  );
}

function BookmarkIcon({ filled }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-[18px] w-[18px] fill-none stroke-current" strokeWidth={1.8}>
      <path
        d="M6 4.5h12v16l-4.5-3-4.5 3v-16Z"
        className={filled ? "fill-current" : undefined}
      />
    </svg>
  );
}

type CommunityPostCardProps = {
  post: CommunityPost;
  onUpdate: (post: CommunityPost) => void;
  onDelete?: (postId: string) => void;
  compact?: boolean;
  mentionMembers?: MentionMember[];
  variant?: "default" | "couples";
  bookmarked?: boolean;
  onToggleBookmark?: () => void;
  feedLayout?: "default" | "social";
};

type PostCommentRowProps = {
  comment: Comment;
  depth?: number;
  layout?: "bubble" | "instagram";
  postId: string;
  reactionButtons: ReturnType<typeof postReactionButtons>;
  reactionBusy: boolean;
  manageBusy: boolean;
  canManageForComment: (comment: Comment) => boolean;
  onReact: (commentId: string, kind: CommunityPostReactionKind) => void;
  onReply: (comment: Comment) => void;
  onEdit: (commentId: string, content: string) => Promise<boolean>;
  onDelete: (commentId: string) => void;
};

function PostCommentRow({
  comment,
  depth = 0,
  layout = "bubble",
  postId,
  reactionButtons,
  reactionBusy,
  manageBusy,
  canManageForComment,
  onReact,
  onReply,
  onEdit,
  onDelete,
}: PostCommentRowProps) {
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(comment.content);
  const [editError, setEditError] = useState("");

  useEffect(() => {
    if (!editing) {
      setEditDraft(comment.content);
      setEditError("");
    }
  }, [comment.content, editing]);

  const reactionTotal = totalPostReactionCount(comment.reactionCounts);
  const reactionSummaryEmojis =
    reactionTotal > 0 ? topPostReactionEmojis(comment.reactionCounts) : [];

  const canManageComment = canManageForComment(comment);

  function startEdit() {
    setEditDraft(comment.content);
    setEditError("");
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setEditDraft(comment.content);
    setEditError("");
  }

  function saveEdit() {
    const next = editDraft.trim();
    if (!next) {
      setEditError("Add a message.");
      return;
    }
    void (async () => {
      const saved = await onEdit(comment.id, next);
      if (saved) {
        setEditing(false);
      }
    })();
  }

  const commentHeartActive = comment.viewerReactions?.includes("heart");

  if (layout === "instagram" && !editing) {
    return (
      <div className={depth > 0 ? "community-comment-thread-reply" : ""}>
        <div className="flex items-start gap-3 py-2">
          <CommunityAvatar name={comment.author} authorId={comment.authorId} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-snug text-night-900 dark:text-sand-100">
              <span className="font-semibold">{comment.author}</span>{" "}
              <MentionText text={comment.content} className="font-normal inline" />
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-night-500">
              <span>{formatCommunityTimeAgo(comment.createdAt)}</span>
              <button type="button" onClick={() => onReply(comment)} className="font-semibold">
                Reply
              </button>
              {canManageComment ? (
                <>
                  <button type="button" onClick={startEdit} disabled={manageBusy} className="font-semibold">
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(comment.id)}
                    disabled={manageBusy}
                    className="font-semibold text-rose-600"
                  >
                    Delete
                  </button>
                </>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            disabled={reactionBusy}
            onClick={() => onReact(comment.id, "heart")}
            className={`shrink-0 p-1 ${commentHeartActive ? "text-red-600" : "text-night-700 dark:text-sand-200"}`}
            aria-label="Like comment"
            aria-pressed={commentHeartActive}
          >
            <IgHeartIcon filled={commentHeartActive} />
          </button>
        </div>
        {comment.replies?.length ? (
          <div className="community-comment-replies">
            {comment.replies.map((reply) => (
              <PostCommentRow
                key={reply.id}
                comment={reply}
                depth={depth + 1}
                layout={layout}
                postId={postId}
                reactionButtons={reactionButtons}
                reactionBusy={reactionBusy}
                manageBusy={manageBusy}
                canManageForComment={canManageForComment}
                onReact={onReact}
                onReply={onReply}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={depth > 0 ? "mt-2 border-l-2 border-night-900/8 pl-2 dark:border-sand-100/10" : ""}>
      <div className="flex items-start gap-2">
        <CommunityAvatar name={comment.author} size="sm" />
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="space-y-2">
              <textarea
                value={editDraft}
                onChange={(event) => setEditDraft(event.target.value)}
                rows={2}
                className="w-full rounded-2xl border border-night-900/12 bg-sand-100 px-3 py-2 text-[15px] text-night-900 outline-none focus:border-clay-500 dark:border-white/15 dark:bg-night-900 dark:text-sand-100"
              />
              {editError ? <p className="text-xs text-red-600">{editError}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={manageBusy}
                  onClick={saveEdit}
                  className="rounded-lg bg-clay-500 px-3 py-1.5 text-xs font-semibold text-sand-50 disabled:opacity-60"
                >
                  {manageBusy ? "Saving..." : "Save"}
                </button>
                <button
                  type="button"
                  disabled={manageBusy}
                  onClick={cancelEdit}
                  className="rounded-lg bg-sand-200 px-3 py-1.5 text-xs font-semibold text-night-900 disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="community-comment-bubble">
                <p className="text-[13px] font-semibold leading-tight text-night-900 dark:text-sand-100">
                  {comment.author}
                </p>
                <p className="community-post-content mt-0.5 text-[15px] leading-snug text-night-900 dark:text-sand-100">
                  <MentionText text={comment.content} />
                </p>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
                <span className="text-[11px] font-semibold text-night-600">
                  {formatCommunityTimeAgo(comment.createdAt)}
                </span>
                {reactionTotal > 0 ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-night-600">
                    <span className="inline-flex items-center -space-x-0.5">
                      {reactionSummaryEmojis.map((emoji, index) => (
                        <span key={`${comment.id}-rx-${index}`} className="text-[11px]">
                          {emoji}
                        </span>
                      ))}
                    </span>
                    {reactionTotal}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => onReply(comment)}
                  className="text-[11px] font-semibold text-night-600 hover:text-clay-600"
                >
                  Reply
                </button>
                {canManageComment ? (
                  <>
                    <button
                      type="button"
                      onClick={startEdit}
                      disabled={manageBusy}
                      className="text-[11px] font-semibold text-night-600 hover:text-clay-600 disabled:opacity-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(comment.id)}
                      disabled={manageBusy}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </>
                ) : null}
              </div>
              <div
                className="community-comment-reactions mt-1 flex flex-wrap gap-0.5 px-0.5"
                role="toolbar"
                aria-label={`React to ${comment.author}'s comment`}
              >
                {reactionButtons.map((button) => {
                  const active = comment.viewerReactions?.includes(button.kind);
                  return (
                    <button
                      key={`${comment.id}-${button.kind}`}
                      type="button"
                      disabled={reactionBusy}
                      onClick={() => onReact(comment.id, button.kind)}
                      className={`community-comment-reaction-btn ${active ? "community-comment-reaction-btn-active" : ""}`}
                      aria-label={button.label}
                      aria-pressed={active}
                    >
                      <span aria-hidden>{button.emoji}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
      {!editing && comment.replies?.length ? (
        <div className="mt-1 space-y-0">
          {comment.replies.map((reply) => (
            <PostCommentRow
              key={reply.id}
              comment={reply}
              depth={depth + 1}
              postId={postId}
              reactionButtons={reactionButtons}
              reactionBusy={reactionBusy}
              manageBusy={manageBusy}
              canManageForComment={canManageForComment}
              onReact={onReact}
              onReply={onReply}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function CommunityPostCard({
  post,
  onUpdate,
  onDelete,
  compact = false,
  mentionMembers = [],
  variant = "default",
  bookmarked = false,
  onToggleBookmark,
  feedLayout = "default",
}: CommunityPostCardProps) {
  const { user, permissions } = useAuth();
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<Comment | null>(null);
  const [commentReactionBusy, setCommentReactionBusy] = useState(false);
  const [commentManageBusy, setCommentManageBusy] = useState(false);
  const [commentsSheetOpen, setCommentsSheetOpen] = useState(false);
  const [reactionsSheetOpen, setReactionsSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reactionBusy, setReactionBusy] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, right: 16 });
  const [mounted, setMounted] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(post.content);
  const [editType, setEditType] = useState<CommunityPost["type"]>(post.type);
  const [editError, setEditError] = useState("");
  const campus = getCampus(post.campusId);
  const isUrgentNews = isUrgentAlertCommunityPostId(post.id);

  const canManage = Boolean(
    post.canManage || canManageCommunityPostClient(user, post, permissions.canManageAdmin),
  );
  const canChangeType = post.type !== "announcement";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function closeMenu() {
      setMenuOpen(false);
    }
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("resize", closeMenu);
    return () => {
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("resize", closeMenu);
    };
  }, [menuOpen]);

  function openMenu() {
    const button = menuButtonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    setMenuPosition({
      top: rect.bottom + 6,
      right: Math.max(12, window.innerWidth - rect.right),
    });
    setMenuOpen(true);
  }

  useEffect(() => {
    if (!editing) {
      setEditDraft(post.content);
      setEditType(post.type);
      setEditError("");
    }
  }, [post.content, post.type, editing]);

  const comments = post.comments ?? [];
  const commentCount = totalCommentCount(comments);
  const timeLabel = formatCommunityTimeAgo(post.createdAt, post.timeAgo);
  const reactionButtons = postReactionButtons();
  const reactionTotal = totalPostReactionCount(post.reactionCounts, post.reactions);
  const reactionSummaryEmojis =
    post.reactionCounts && reactionTotal > 0
      ? topPostReactionEmojis(post.reactionCounts)
      : post.reactions > 0
        ? [reactionEmoji(post.type)]
        : [];

  function openReactionsSheet() {
    if (reactionTotal <= 0) return;
    setReactionsSheetOpen(true);
  }

  function closeReactionsSheet() {
    setReactionsSheetOpen(false);
  }

  function openCommentsSheet(focusComposer = false) {
    setCommentsSheetOpen(true);
    if (focusComposer) {
      window.setTimeout(() => {
        document.querySelector<HTMLInputElement>(".community-comments-sheet-input")?.focus();
      }, 150);
    }
  }

  function closeCommentsSheet() {
    setCommentsSheetOpen(false);
    setReplyingTo(null);
  }

  const privateAudience = Boolean(post.targetGroupId);
  const audienceLabel = useMemo(() => {
    if (post.targetGroupId === "group-covenant-partners") return "Private · Covenant Partners";
    if (post.targetGroupName) return post.targetGroupName;
    return campus.name;
  }, [campus.name, post.targetGroupId, post.targetGroupName]);

  async function submitComment() {
    if (loading || !commentDraft.trim()) return;
    setLoading(true);
    const isReply = Boolean(replyingTo?.id);
    const response = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: isReply ? "reply" : "comment",
        postId: post.id,
        parentCommentId: replyingTo?.id,
        content: commentDraft.trim(),
      }),
    });
    const data = await response.json();
    setLoading(false);
    if (response.ok) {
      onUpdate(data.post);
      setCommentDraft("");
      setReplyingTo(null);
      setCommentsSheetOpen(true);
    }
  }

  function commentCanManage(comment: Comment) {
    return Boolean(
      comment.canManage ??
        (user && canManageCommunityComment(user, comment, permissions.canManageAdmin)),
    );
  }

  async function editComment(commentId: string, content: string) {
    setCommentManageBusy(true);
    try {
      const response = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "editComment",
          postId: post.id,
          commentId,
          content,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        onUpdate(data.post);
        return true;
      }
      return false;
    } finally {
      setCommentManageBusy(false);
    }
  }

  async function deleteComment(commentId: string) {
    if (!window.confirm("Delete this comment? Replies will be removed too.")) return;
    setCommentManageBusy(true);
    try {
      const response = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deleteComment",
          postId: post.id,
          commentId,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        onUpdate(data.post);
        if (replyingTo?.id === commentId) {
          setReplyingTo(null);
        }
      }
    } finally {
      setCommentManageBusy(false);
    }
  }

  async function toggleCommentReaction(commentId: string, kind: CommunityPostReactionKind) {
    if (commentReactionBusy) return;
    setCommentReactionBusy(true);
    try {
      const response = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reactComment",
          postId: post.id,
          commentId,
          kind,
        }),
      });
      const data = await response.json();
      if (response.ok) {
        onUpdate(data.post);
      }
    } finally {
      setCommentReactionBusy(false);
    }
  }

  function startReply(comment: Comment) {
    setReplyingTo(comment);
    openCommentsSheet(true);
  }

  async function toggleReaction(kind: CommunityPostReactionKind) {
    if (reactionBusy) return;
    setReactionBusy(true);
    try {
      const response = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "react", postId: post.id, kind }),
      });
      const data = await response.json();
      if (response.ok && data.post) {
        onUpdate(data.post);
      }
    } finally {
      setReactionBusy(false);
    }
  }

  function openShareSheet() {
    setShareSheetOpen(true);
  }

  function closeShareSheet() {
    setShareSheetOpen(false);
  }

  function showShareNotice(message: string) {
    setShareMessage(message);
    window.setTimeout(() => setShareMessage(""), 2800);
  }

  async function sharePost() {
    openShareSheet();
  }

  async function saveEdit() {
    if (!editDraft.trim() && !communityPostHasMedia(post)) {
      setEditError("Add a message or keep the attached photo/video.");
      return;
    }

    setLoading(true);
    setEditError("");
    const response = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "edit",
        postId: post.id,
        content: editDraft.trim(),
        type: editType,
      }),
    });
    const data = await response.json();
    setLoading(false);

    if (!response.ok) {
      setEditError(data.error ?? "Could not save your changes.");
      return;
    }

    onUpdate({ ...data.post, canManage: true });
    setEditing(false);
    setMenuOpen(false);
  }

  async function deletePost() {
    if (!window.confirm("Delete this post? This cannot be undone.")) return;

    setLoading(true);
    setEditError("");
    const response = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "delete",
        postId: post.id,
      }),
    });
    const data = await response.json();
    setLoading(false);

    if (!response.ok) {
      setEditError(data.error ?? "Could not delete this post.");
      return;
    }

    onDelete?.(post.id);
    setMenuOpen(false);
  }

  const menu = menuOpen && mounted && canManage && !compact && !editing
    ? createPortal(
        <>
          <button
            type="button"
            className="fixed inset-0 z-[120] cursor-default bg-transparent"
            aria-label="Close post menu"
            onClick={() => setMenuOpen(false)}
          />
          <div
            className="fixed z-[121] min-w-[168px] overflow-hidden rounded-xl border border-night-900/10 bg-white py-1 shadow-lg"
            style={{ top: menuPosition.top, right: menuPosition.right }}
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              className="block w-full px-4 py-3 text-left text-sm font-semibold text-night-900 hover:bg-sand-100"
              onClick={() => {
                setMenuOpen(false);
                setEditing(true);
                setEditDraft(post.content);
                setEditType(post.type);
                setEditError("");
              }}
            >
              Edit post
            </button>
            <button
              type="button"
              role="menuitem"
              className="block w-full px-4 py-3 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
              onClick={() => void deletePost()}
            >
              Delete post
            </button>
          </div>
        </>,
        document.body,
      )
    : null;

  const birthday = isBirthdayCelebrationPost(post);
  const portrait = communityPostMediaItems(post)[0]?.url;
  const mediaItems = birthday ? [] : communityPostMediaItems(post);
  const hasMedia = !editing && mediaItems.length > 0;
  const heartActive = post.viewerReactions?.includes("heart");
  const useStructuredLayout = !compact && variant === "default";
  const socialFeed = feedLayout === "social" && useStructuredLayout;
  const displayContent = useMemo(
    () =>
      prepareCommunityPostDisplay(post.author, post.content, {
        announcement: post.type === "announcement",
      }),
    [post.author, post.content, post.type],
  );

  const commentRowSharedProps = {
    postId: post.id,
    reactionButtons,
    reactionBusy: commentReactionBusy,
    manageBusy: commentManageBusy,
    canManageForComment: commentCanManage,
    onReact: (commentId: string, kind: CommunityPostReactionKind) =>
      void toggleCommentReaction(commentId, kind),
    onReply: startReply,
    onEdit: (commentId: string, content: string) => editComment(commentId, content),
    onDelete: (commentId: string) => void deleteComment(commentId),
  };

  const parsedBirthday = birthday ? parseBirthdayCelebration(post.content) : null;
  const birthdayMemberId = birthday ? birthdayCelebrationMemberId(post.id) : null;
  const bodyBlock = parsedBirthday ? (
    <BirthdayCelebrationCard
      name={parsedBirthday.name}
      message={parsedBirthday.message}
      invitation={parsedBirthday.invitation}
      memberId={birthdayMemberId}
      photoUrl={portrait}
    />
  ) : (
    <div className="community-post-structured-body">
      {displayContent.title ? (
        <h3 className="community-post-title">
          <MentionText text={displayContent.title} />
        </h3>
      ) : null}
      {displayContent.body ? (
        <p className="community-post-content whitespace-pre-wrap text-[15px] leading-relaxed text-night-900 dark:text-sand-100">
          <MentionText text={displayContent.body} />
        </p>
      ) : null}
    </div>
  );

  if (variant === "couples" && !compact && !editing) {
    const topic = couplesCommunityTopicForPost(post.id);
    return (
      <>
        <article id={`post-${post.id}`} className="couples-community-post-card scroll-mt-24">
          <div className="flex items-start gap-3">
            <CommunityAvatar name={post.author} authorId={post.authorId} size="md" />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[0.9375rem] text-[var(--couples-text)]">
                    {topic}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--couples-muted)]">
                    {post.author} · {timeLabel}
                  </p>
                </div>
                {canManage ? (
                  <button
                    ref={menuButtonRef}
                    type="button"
                    aria-label="Post options"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    className="shrink-0 rounded-full p-1"
                    onClick={() => (menuOpen ? setMenuOpen(false) : openMenu())}
                  >
                    <CouplesSparkleIcon />
                  </button>
                ) : (
                  <span className="shrink-0 p-1" aria-hidden>
                    <CouplesSparkleIcon />
                  </span>
                )}
              </div>
            </div>
          </div>

          <p className="mt-3 text-[0.9375rem] leading-relaxed text-[var(--couples-text)]">
            <MentionText text={post.content} />
          </p>

          {hasMedia ? (
            <div className="mt-3 overflow-hidden rounded-xl">
              <CommunityMediaCarousel items={mediaItems} />
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                type="button"
                disabled={reactionBusy}
                onClick={() => void toggleReaction("heart")}
                className={`inline-flex items-center gap-1.5 text-sm font-semibold ${heartActive ? "text-red-600" : "text-[var(--couples-text)]"}`}
                aria-label="Like"
                aria-pressed={heartActive}
              >
                <IgHeartIcon filled={heartActive} />
              </button>
              {reactionTotal > 0 ? (
                <button
                  type="button"
                  onClick={openReactionsSheet}
                  className="inline-flex items-center text-sm font-semibold tabular-nums text-[var(--couples-text)]"
                  aria-label={`See who reacted, ${reactionTotal} reactions`}
                >
                  {reactionTotal}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => openCommentsSheet(true)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--couples-text)]"
                aria-label="Comment"
              >
                <IgCommentIcon />
                {commentCount > 0 ? <span className="tabular-nums">{commentCount}</span> : null}
              </button>
            </div>
            {onToggleBookmark ? (
              <button
                type="button"
                onClick={onToggleBookmark}
                className={`p-1 ${bookmarked ? "text-[var(--couples-gold)]" : "text-[var(--couples-muted)]"}`}
                aria-label={bookmarked ? "Remove bookmark" : "Bookmark"}
                aria-pressed={bookmarked}
              >
                <BookmarkIcon filled={bookmarked} />
              </button>
            ) : null}
          </div>
        </article>

        <CommunityPostReactionsSheet
          open={reactionsSheetOpen && !compact}
          postId={post.id}
          onClose={closeReactionsSheet}
        />
        <CommunityCommentsSheet
          open={commentsSheetOpen && !compact}
          onClose={closeCommentsSheet}
          post={post}
          comments={comments}
          commentDraft={commentDraft}
          onCommentDraftChange={setCommentDraft}
          onSubmitComment={() => void submitComment()}
          submitting={loading}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          sharePost={sharePost}
          onTogglePostReaction={(kind) => void toggleReaction(kind)}
          reactionBusy={reactionBusy}
          mentionMembers={mentionMembers}
          renderComment={(comment) => (
            <PostCommentRow comment={comment} layout="instagram" {...commentRowSharedProps} />
          )}
        />
        {menu}
      </>
    );
  }

  return (
    <article
      id={`post-${post.id}`}
      className={`community-post-card scroll-mt-24 ${isUrgentNews ? "community-post-card-urgent" : ""} ${useStructuredLayout ? "community-post-card--structured" : ""} ${socialFeed ? "community-post-card--social-feed" : ""} ${variant === "couples" ? "community-post-card--couples" : ""}`}
    >
      <header className="community-post-header">
        <CommunityAvatar name={post.author} authorId={post.authorId} size="md" />
        <div className="community-post-header-main min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="community-post-author truncate">{post.author}</p>
              <div className="community-post-header-badges">
                {variant === "couples" && post.type === "announcement" ? (
                  <span className="mt-0.5 inline-flex rounded-full bg-[var(--couples-gold-light,#ead9bf)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--couples-mocha,#744b3a)]">
                    Leader
                  </span>
                ) : useStructuredLayout ? (
                  <CommunityPostTypeBadge post={post} isUrgentAlert={isUrgentNews} />
                ) : null}
              </div>
            </div>
            {canManage && !compact && !editing ? (
              <button
                ref={menuButtonRef}
                type="button"
                aria-label="Post options"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => (menuOpen ? setMenuOpen(false) : openMenu())}
                className="community-post-menu-btn -mr-1 shrink-0 rounded-full px-2 py-1 text-lg font-bold leading-none text-night-600 hover:bg-sand-100 dark:text-sand-300 dark:hover:bg-[var(--color-bg-soft)]"
              >
                •••
              </button>
            ) : null}
          </div>
          <p className="community-post-meta" title={`${timeLabel} · ${audienceLabel}`}>
            {!useStructuredLayout ? (
              <>
                <span className="community-post-meta-type">
                  {isUrgentNews ? "Urgent alert · News" : postTypeLabel(post.type)}
                </span>
                <span className="community-post-meta-dot" aria-hidden>
                  ·
                </span>
              </>
            ) : null}
            <time className="community-post-meta-time">{timeLabel}</time>
            <span className="community-post-meta-dot" aria-hidden>
              ·
            </span>
            <span className="min-w-0 truncate">{audienceLabel}</span>
            <span aria-label={privateAudience ? "Private community" : "Public community"}>
              {privateAudience ? <LockIcon /> : <GlobeIcon />}
            </span>
          </p>
        </div>
      </header>

      {useStructuredLayout && !editing && (!hasMedia || socialFeed) ? bodyBlock : null}

      {editing ? (
        <div className="community-post-edit-panel space-y-3">
          {canChangeType ? (
            <div className="flex flex-wrap gap-2">
              {COMMUNITY_SHARE_POST_TYPES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setEditType(option.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    editType === option.id
                      ? "bg-clay-500 text-sand-50"
                      : "bg-sand-100 text-night-900"
                  }`}
                >
                  {postTypeLabel(option.id)}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs font-semibold text-night-600">
              Church news posts keep the News label. Edit the message below.
            </p>
          )}
          <textarea
            value={editDraft}
            onChange={(event) => setEditDraft(event.target.value)}
            rows={4}
            className="w-full rounded-2xl border border-night-900/12 bg-sand-100 px-3 py-2 text-[15px] text-night-900 outline-none focus:border-clay-500"
          />
          {editError ? <p className="text-sm text-red-600">{editError}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveEdit()}
              disabled={loading}
              className="rounded-lg bg-clay-500 px-4 py-2 text-sm font-semibold text-sand-50 disabled:opacity-60"
            >
              {loading ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setEditDraft(post.content);
                setEditType(post.type);
                setEditError("");
              }}
              disabled={loading}
              className="rounded-lg bg-sand-200 px-4 py-2 text-sm font-semibold text-night-900 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {hasMedia ? (
        <div className="community-post-media">
          <CommunityMediaCarousel
            items={mediaItems}
            imageFit={socialFeed && !isUrgentNews && post.type !== "announcement" ? "cover" : "contain"}
            flyerLayout={isUrgentNews || post.type === "announcement"}
            socialFeedMedia={socialFeed && !isUrgentNews && post.type !== "announcement"}
          />
          {!editing && mediaItems.some((item) => item.type === "image") ? (
            <div className="flex flex-wrap gap-2 border-t border-night-900/8 px-3 py-2 dark:border-white/10">
              <button
                type="button"
                onClick={openShareSheet}
                className="text-xs font-semibold text-night-700 underline decoration-night-900/20 underline-offset-2 dark:text-sand-200"
              >
                Share or save photo
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {useStructuredLayout && !editing ? (
        <>
          {hasMedia && !socialFeed ? bodyBlock : null}

          {socialFeed && (reactionTotal > 0 || commentCount > 0) ? (
            <div className="community-post-engagement-stats">
              {reactionTotal > 0 ? (
                <button
                  type="button"
                  onClick={openReactionsSheet}
                  className="community-post-engagement-stats__reactions"
                  aria-label={`${reactionTotal} reactions`}
                >
                  {reactionSummaryEmojis.length > 0 ? (
                    <span className="community-post-engagement-stats__emojis" aria-hidden>
                      {reactionSummaryEmojis.slice(0, 3).join("")}
                    </span>
                  ) : null}
                  <span className="tabular-nums">{reactionTotal.toLocaleString()}</span>
                </button>
              ) : (
                <span />
              )}
              <div className="community-post-engagement-stats__counts">
                {commentCount > 0 ? (
                  <button type="button" onClick={() => openCommentsSheet(false)}>
                    {commentCount.toLocaleString()} comment{commentCount === 1 ? "" : "s"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <CommunityPostActionsRow
            heartActive={Boolean(heartActive)}
            reactionBusy={reactionBusy}
            reactionTotal={reactionTotal}
            reactionSummaryEmojis={reactionSummaryEmojis}
            commentCount={commentCount}
            onToggleHeart={() => void toggleReaction("heart")}
            onOpenReactions={openReactionsSheet}
            onOpenComments={openCommentsSheet}
            onShare={sharePost}
            hideReactionSummary={socialFeed}
            layout={socialFeed ? "social" : "default"}
          />

          {commentCount > 0 ? (
            <button
              type="button"
              onClick={() => openCommentsSheet(false)}
              className="community-post-view-comments"
            >
              View all {commentCount} comment{commentCount === 1 ? "" : "s"}
            </button>
          ) : null}

          {user ? (
            <div className="community-post-inline-comment">
              <CommunityAvatar
                name={getPublicDisplayName(user)}
                authorId={user.id}
                size="sm"
              />
              <input
                type="text"
                value={commentDraft}
                onChange={(event) => setCommentDraft(event.target.value)}
                onFocus={() => openCommentsSheet(true)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void submitComment();
                  }
                }}
                placeholder={parsedBirthday ? "Leave a birthday wish" : "Write a comment…"}
                className="community-post-inline-comment-input"
                aria-label="Write a comment"
              />
              <button
                type="button"
                disabled={loading || !commentDraft.trim()}
                onClick={() => void submitComment()}
                className="community-post-inline-comment-submit"
              >
                {loading ? "…" : "Post"}
              </button>
            </div>
          ) : null}
        </>
      ) : !editing ? (
        <>
          {parsedBirthday ? (
            <BirthdayCelebrationCard
              name={parsedBirthday.name}
              message={parsedBirthday.message}
              invitation={parsedBirthday.invitation}
              memberId={birthdayMemberId}
              photoUrl={portrait}
            />
          ) : (
          <div className={`community-post-body ${compact ? "community-post-body-compact" : ""}`}>
            {displayContent.title ? (
              <h3 className="community-post-title text-base font-semibold text-night-900 dark:text-sand-100">
                <MentionText text={displayContent.title} />
              </h3>
            ) : null}
            <p className="community-post-content whitespace-pre-wrap text-night-900 dark:text-sand-100">
              <MentionText
                text={
                  displayContent.title
                    ? displayContent.body
                    : displayContent.body || post.content
                }
              />
            </p>
          </div>
          )}
          {(reactionTotal > 0 || commentCount > 0) && (
            <div className="community-post-stats flex items-center justify-between text-xs text-night-600">
              <div className="inline-flex items-center gap-1.5">
                {reactionTotal > 0 ? (
                  <button
                    type="button"
                    onClick={openReactionsSheet}
                    className="inline-flex items-center gap-1.5 hover:underline"
                    aria-label={`See who reacted, ${reactionTotal}`}
                  >
                    <span className="inline-flex items-center -space-x-1">
                      {reactionSummaryEmojis.map((emoji, index) => (
                        <span
                          key={`${emoji}-${index}`}
                          className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full bg-clay-500 text-[10px] text-sand-50 ring-2 ring-white dark:ring-[var(--color-surface)]"
                        >
                          {emoji}
                        </span>
                      ))}
                    </span>
                    <span>{reactionTotal}</span>
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </>
      ) : null}

      <CommunityPostShareSheet
        open={shareSheetOpen}
        onClose={closeShareSheet}
        post={post}
        onNotice={showShareNotice}
      />
      {shareMessage ? (
        <p
          className="pointer-events-none fixed bottom-24 left-1/2 z-[140] max-w-[min(92vw,22rem)] -translate-x-1/2 rounded-full bg-night-900 px-4 py-2 text-center text-xs font-semibold text-white shadow-lg dark:bg-sand-100 dark:text-night-900"
          role="status"
        >
          {shareMessage}
        </p>
      ) : null}
      <CommunityPostReactionsSheet
        open={reactionsSheetOpen}
        postId={post.id}
        onClose={closeReactionsSheet}
      />
      <CommunityCommentsSheet
        open={commentsSheetOpen && !compact}
        onClose={closeCommentsSheet}
        post={post}
        comments={comments}
        commentDraft={commentDraft}
        onCommentDraftChange={setCommentDraft}
        onSubmitComment={() => void submitComment()}
        submitting={loading}
        replyingTo={replyingTo}
        onCancelReply={() => setReplyingTo(null)}
        sharePost={sharePost}
        onTogglePostReaction={(kind) => void toggleReaction(kind)}
        reactionBusy={reactionBusy}
        mentionMembers={mentionMembers}
        renderComment={(comment) => (
          <PostCommentRow comment={comment} layout="instagram" {...commentRowSharedProps} />
        )}
      />
      {menu}
    </article>
  );
}
