"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/components/app/AppProvider";
import { useAuth } from "@/components/auth/AuthProvider";
import { getPublicDisplayFirstName, getPublicDisplayName } from "@/lib/member-display-name";
import { CommunityAvatar } from "@/components/community/CommunityAvatar";
import { CommunityMediaPreviewCarousel } from "@/components/community/CommunityMediaCarousel";
import {
  uploadCommunityMediaClient,
  validateCommunityPostMediaFile,
} from "@/lib/community-media-client";
import { captureCommunityVideoPosterFile } from "@/lib/community-video-poster-client";
import { COMMUNITY_POST_MAX_MEDIA } from "@/lib/community-post-media";
import {
  COMMUNITY_SHARE_POST_TYPES,
  type CommunityMemberPostType,
} from "@/lib/community-ui-utils";
import { COUPLES_DISCUSSION_CATEGORIES } from "@/lib/couple-community-ui";
import type { SignupGroupOption } from "@/lib/group-types";
import { openCommunityGalleryPicker } from "@/lib/native-media-picker";
import { MentionTextarea } from "@/components/mentions/MentionField";

type ComposerMode = "share" | "announcement";

type PendingMedia = {
  id: string;
  file?: File;
  mediaUrl?: string;
  posterUrl?: string;
  mediaType: "image" | "video";
  previewUrl: string;
  uploading: boolean;
  progress?: number;
  error?: string;
};

type CommunityComposerProps = {
  onLocalPost: (post: import("@/lib/member-types").CommunityPost) => void;
  mentionMembers?: import("@/lib/mentions").MentionMember[];
  defaultTargetGroupId?: string;
  defaultTargetGroupName?: string;
  hideInlineBar?: boolean;
  composeOpen?: boolean;
  onComposeOpenChange?: (open: boolean) => void;
  composerPreset?: "default" | "couples";
  barVariant?: "default" | "v6";
};

function PhotoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5 fill-clay-500">
      <path d="M6.5 4.5h11A2 2 0 0 1 19.5 6.5v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Zm0 2v9.086l2.793-2.793a1 1 0 0 1 1.414 0L15.5 17.5l2-2a1 1 0 0 1 1.414 0L18.5 17.5V6.5h-12Zm3 1.5a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5Z" />
    </svg>
  );
}

function PrayerIcon() {
  return <span className="text-lg leading-none">🙏</span>;
}

function PraiseIcon() {
  return <span className="text-lg leading-none">✨</span>;
}

function UpdateIcon() {
  return <span className="text-lg leading-none">💬</span>;
}

export function CommunityComposer({
  onLocalPost,
  mentionMembers = [],
  defaultTargetGroupId = "",
  defaultTargetGroupName = "",
  hideInlineBar = false,
  composeOpen,
  onComposeOpenChange,
  composerPreset = "default",
  barVariant = "default",
}: CommunityComposerProps) {
  const { campus } = useApp();
  const { user, permissions } = useAuth();
  const canAnnounce = permissions.canManageAdmin;
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [couplesCategoryId, setCouplesCategoryId] = useState(
    COUPLES_DISCUSSION_CATEGORIES[0].id,
  );
  const couplesCategory =
    COUPLES_DISCUSSION_CATEGORIES.find((entry) => entry.id === couplesCategoryId) ??
    COUPLES_DISCUSSION_CATEGORIES[0];
  const isOpen = composeOpen ?? open;
  const setComposerOpen = (next: boolean) => {
    setOpen(next);
    onComposeOpenChange?.(next);
  };
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<ComposerMode>("share");
  const [postType, setPostType] = useState<CommunityMemberPostType>("prayer");
  const [draft, setDraft] = useState("");
  const [announcementDraft, setAnnouncementDraft] = useState("");
  const [targetGroupId, setTargetGroupId] = useState("");
  const [targetGroups, setTargetGroups] = useState<SignupGroupOption[]>([]);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [shareAsTestimony, setShareAsTestimony] = useState(false);

  const draftReady = useRef(false);
  useEffect(() => {
    setMounted(true);
    if (composerPreset === "couples") {
      draftReady.current = true;
      return;
    }
    try {
      const saved = sessionStorage.getItem("shanah-community-composer-draft");
      if (saved) setDraft(saved);
    } catch {
      /* private mode */
    }
    draftReady.current = true;
  }, [composerPreset]);

  useEffect(() => {
    if (!draftReady.current || composerPreset === "couples") return;
    try {
      if (draft) sessionStorage.setItem("shanah-community-composer-draft", draft);
      else sessionStorage.removeItem("shanah-community-composer-draft");
    } catch {
      /* private mode */
    }
  }, [draft, composerPreset]);

  useEffect(() => {
    if (defaultTargetGroupId) {
      setTargetGroupId(defaultTargetGroupId);
    }
  }, [defaultTargetGroupId]);

  useEffect(() => {
    if (!canAnnounce || !isOpen) return;
    fetch("/api/groups/signup-options")
      .then((response) => response.json())
      .then((data) => setTargetGroups(data.groups ?? []))
      .catch(() => setTargetGroups([]));
  }, [canAnnounce, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || composerPreset !== "couples") return;
    setMode("share");
    setPostType(couplesCategory.postType);
  }, [isOpen, composerPreset, couplesCategory.postType]);

  const mediaBusy = pendingMedia.some((item) => item.uploading);
  const uploadedMedia = pendingMedia.filter((item) => item.mediaUrl);

  function clearPendingMedia() {
    for (const item of pendingMedia) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    }
    setPendingMedia([]);
  }

  function closeComposer() {
    setComposerOpen(false);
    setError("");
    setShareAsTestimony(false);
  }

  function openComposer() {
    if (composerPreset === "couples") {
      setMode("share");
      setPostType(couplesCategory.postType);
    }
    setComposerOpen(true);
  }

  function removePendingMedia(id: string) {
    setPendingMedia((current) => {
      const target = current.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return current.filter((item) => item.id !== id);
    });
  }

  async function uploadSinglePendingMedia(id: string, file: File) {
    setPendingMedia((current) =>
      current.map((item) => (item.id === id ? { ...item, uploading: true, error: undefined, progress: 0 } : item)),
    );
    try {
      const { mediaUrl, mediaType } = await uploadCommunityMediaClient(file, {
        onProgress: (percent) => {
          setPendingMedia((current) =>
            current.map((item) => (item.id === id ? { ...item, progress: percent } : item)),
          );
        },
      });
      if (mediaType !== "image" && mediaType !== "video") {
        throw new Error("For audio, use Moments (+ on Stories).");
      }
      const postMediaType = mediaType as "image" | "video";
      let posterUrl: string | undefined;
      if (postMediaType === "video") {
        const poster = await captureCommunityVideoPosterFile(file);
        if (poster) {
          try {
            const uploaded = await uploadCommunityMediaClient(poster, { purpose: "poster" });
            if (uploaded.mediaType === "image") posterUrl = uploaded.mediaUrl;
          } catch {
            posterUrl = undefined;
          }
        }
      }
      setPendingMedia((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                mediaUrl,
                posterUrl,
                mediaType: postMediaType,
                uploading: false,
                progress: 100,
                error: undefined,
              }
            : item,
        ),
      );
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : "Could not upload media.";
      setPendingMedia((current) =>
        current.map((item) => (item.id === id ? { ...item, uploading: false, error: message } : item)),
      );
      setError(message);
    }
  }

  async function addPostMediaFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const availableSlots = COMMUNITY_POST_MAX_MEDIA - pendingMedia.length;
    if (availableSlots <= 0) {
      setError(`You can attach up to ${COMMUNITY_POST_MAX_MEDIA} photos or videos.`);
      return;
    }

    const chosen = files.slice(0, availableSlots);
    setError("");

    for (const file of chosen) {
      const validationError = validateCommunityPostMediaFile(file);
      if (validationError) {
        setError(validationError);
        continue;
      }

      const id = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const mediaType = file.type.startsWith("video/") || /\.(mp4|mov|webm|m4v|3gp)$/i.test(file.name)
        ? "video"
        : "image";

      setPendingMedia((current) => [
        ...current,
        {
          id,
          mediaType,
          file,
          previewUrl: URL.createObjectURL(file),
          uploading: true,
          progress: 0,
        },
      ]);

      void uploadSinglePendingMedia(id, file);
    }
  }

  async function submitSharePost() {
    if (!draft.trim() && uploadedMedia.length === 0) return;
    if (mediaBusy) return;

    setSubmitting(true);
    setError("");
    const trimmedDraft = draft.trim();
    const testimonyPrefix =
      shareAsTestimony && postType === "praise" && trimmedDraft
        ? "[testimony] "
        : "";
    const response = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campusId: campus.id,
        content: `${testimonyPrefix}${trimmedDraft}`,
        type: postType,
        targetGroupId: defaultTargetGroupId || undefined,
        targetGroupName: defaultTargetGroupName || undefined,
        mediaItems: uploadedMedia.map((item) => ({
          url: item.mediaUrl,
          type: item.mediaType,
          ...(item.posterUrl ? { posterUrl: item.posterUrl } : {}),
        })),
      }),
    });
    const data = await response.json();
    setSubmitting(false);
    if (!response.ok) {
      setError(data.error ?? "Could not post.");
      return;
    }
    onLocalPost(data.post);
    setDraft("");
    clearPendingMedia();
    closeComposer();
  }

  async function submitAnnouncement() {
    if (!announcementDraft.trim()) return;
    setSubmitting(true);
    setError("");
    const selectedGroup = targetGroups.find((group) => group.id === targetGroupId);
    const response = await fetch("/api/community", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campusId: campus.id,
        content: announcementDraft.trim(),
        type: "announcement",
        targetGroupId: targetGroupId || undefined,
        targetGroupName: selectedGroup?.name,
      }),
    });
    const data = await response.json();
    setSubmitting(false);
    if (!response.ok) {
      setError(data.error ?? "Could not post announcement.");
      return;
    }
    onLocalPost(data.post);
    setAnnouncementDraft("");
    setTargetGroupId("");
    closeComposer();
  }

  const composerName = user ? getPublicDisplayName(user) : "friend";
  const composerFirstName = user ? getPublicDisplayFirstName(user) : "friend";

  const modal = isOpen && mounted ? (
    createPortal(
      <div
        className={`community-composer-modal ${composerPreset === "couples" ? "community-composer-modal--couples" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={composerPreset === "couples" ? "Start a discussion" : "Create post"}
      >
        <button type="button" className="community-composer-backdrop" onClick={closeComposer} aria-label="Close" />
        <div className="community-composer-dialog">
          <div className="flex items-center justify-between border-b border-night-900/10 px-4 py-3">
            <h2 className="flex-1 text-center font-display text-[17px] font-bold text-night-900">
              {composerPreset === "couples" ? "Start a discussion" : "Create post"}
            </h2>
            <button
              type="button"
              onClick={closeComposer}
              className="rounded-full p-2 text-night-600 hover:bg-sand-100"
              aria-label="Close composer"
            >
              ✕
            </button>
          </div>

          {composerPreset === "couples" ? (
            <div className="border-b border-night-900/10 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-night-500">Category</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {COUPLES_DISCUSSION_CATEGORIES.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setCouplesCategoryId(option.id);
                      setPostType(option.postType);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                      couplesCategoryId === option.id
                        ? "bg-[var(--couples-midnight,#17191c)] text-white"
                        : "bg-sand-100 text-night-700"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {defaultTargetGroupName ? (
                <p className="mt-2 text-xs text-night-600">
                  Posting to <span className="font-semibold">{defaultTargetGroupName}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          {canAnnounce && composerPreset !== "couples" ? (
            <div className="flex gap-2 border-b border-night-900/10 px-4 py-2">
              <button
                type="button"
                onClick={() => setMode("share")}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  mode === "share" ? "bg-clay-500/10 text-clay-600" : "text-night-600 hover:bg-sand-100"
                }`}
              >
                Share
              </button>
              <button
                type="button"
                onClick={() => setMode("announcement")}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  mode === "announcement"
                    ? "bg-clay-500/10 text-clay-600"
                    : "text-night-600 hover:bg-sand-100"
                }`}
              >
                Announcement
              </button>
            </div>
          ) : null}

          <div className="max-h-[70vh] overflow-y-auto px-4 py-3">
            <div className="flex items-center gap-2.5">
              <CommunityAvatar name={composerName} authorId={user?.id} size="md" />
              <div>
                <p className="text-[15px] font-semibold text-night-900">{composerName}</p>
                {mode === "share" && composerPreset !== "couples" ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {COMMUNITY_SHARE_POST_TYPES.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setPostType(option.id)}
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                          postType === option.id
                            ? "bg-clay-500/10 text-clay-600"
                            : "bg-sand-100 text-night-600"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                ) : mode !== "share" ? (
                  <p className="text-xs text-night-600">Admin announcement</p>
                ) : null}
              </div>
            </div>

            {mode === "share" ? (
              <>
                <MentionTextarea
                  value={draft}
                  onChange={setDraft}
                  members={mentionMembers}
                  allowAll
                  placeholder={
                    composerPreset === "couples"
                      ? couplesCategory.placeholder
                      : `What's on your mind, ${composerFirstName}? Type @ to tag someone`
                  }
                  rows={5}
                  autoFocus
                  className="mt-3 w-full resize-none border-0 bg-transparent text-base leading-relaxed text-night-900 outline-none placeholder:text-night-600"
                />
                <CommunityMediaPreviewCarousel
                  items={pendingMedia}
                  onRemove={removePendingMedia}
                />
                {pendingMedia.some((item) => item.uploading) ? (
                  <p className="mt-2 text-sm text-night-600">
                    Uploading{" "}
                    {Math.max(...pendingMedia.map((item) => item.progress ?? 0))}%
                  </p>
                ) : null}
                {pendingMedia.some((item) => item.error && item.file) ? (
                  <button
                    type="button"
                    className="mt-2 text-sm font-semibold text-clay-600"
                    onClick={() => {
                      for (const item of pendingMedia) {
                        if (item.error && item.file) void uploadSinglePendingMedia(item.id, item.file);
                      }
                    }}
                  >
                    Try upload again
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <select
                  value={targetGroupId}
                  onChange={(event) => setTargetGroupId(event.target.value)}
                  className="mt-3 w-full rounded-lg border border-night-900/12 bg-sand-100 px-3 py-2.5 text-sm outline-none focus:border-clay-500"
                >
                  <option value="">All church members</option>
                  {targetGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name} only
                    </option>
                  ))}
                </select>
                <MentionTextarea
                  value={announcementDraft}
                  onChange={setAnnouncementDraft}
                  members={mentionMembers}
                  allowAll
                  placeholder="Service update, event reminder, campus news… Type @ to tag"
                  rows={5}
                  autoFocus
                  className="mt-3 w-full resize-none rounded-lg border border-night-900/12 bg-sand-100 px-3 py-2.5 text-[15px] text-night-900 outline-none focus:border-clay-500"
                />
              </>
            )}

            {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
          </div>

          <div className="border-t border-night-900/10 px-4 py-3">
            {mode === "share" ? (
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[15px] font-semibold text-night-900">Add to your post</span>
                  <p className="text-xs text-night-600">
                    Up to {COMMUNITY_POST_MAX_MEDIA} photos or videos
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCommunityGalleryPicker(fileRef.current, (files) => void addPostMediaFiles(files))
                  }
                  disabled={mediaBusy || pendingMedia.length >= COMMUNITY_POST_MAX_MEDIA}
                  className="rounded-lg p-2 hover:bg-sand-100 disabled:opacity-50"
                  aria-label="Add photo or video"
                >
                  <PhotoIcon />
                </button>
              </div>
            ) : null}

            <button
              type="button"
              onClick={mode === "share" ? submitSharePost : submitAnnouncement}
              disabled={
                submitting ||
                mediaBusy ||
                (mode === "share"
                  ? !draft.trim() && uploadedMedia.length === 0
                  : !announcementDraft.trim())
              }
              className="w-full rounded-lg bg-clay-500 px-4 py-2.5 text-[15px] font-semibold text-sand-50 disabled:cursor-not-allowed disabled:bg-sand-200 disabled:text-night-400"
            >
              {submitting
                ? "Posting…"
                : mediaBusy
                  ? "Uploading…"
                  : composerPreset === "couples"
                    ? "Publish"
                    : "Post"}
            </button>
          </div>
        </div>
      </div>,
      document.body,
    )
  ) : null;

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      multiple
      accept="image/*,video/*,.heic,.heif,.3gp,.mp4,.mov,.webm"
      className="hidden"
    />
  );

  if (!user) {
    if (hideInlineBar) {
      return null;
    }
    return (
      <div className="community-feed-card community-composer-bar">
        <button
          type="button"
          onClick={() => {
            window.location.href = "/sign-in?next=/community";
          }}
          className="community-composer-trigger"
        >
          <CommunityAvatar name="Guest" size="md" />
          <span className="community-composer-placeholder">Sign in to share with the community</span>
        </button>
      </div>
    );
  }

  if (hideInlineBar) {
    return (
      <>
        {modal}
        {fileInput}
      </>
    );
  }

  const openStoryStripShortcut = () => {
    const reel = document.querySelector<HTMLButtonElement>(".community-portrait-story-card--reel");
    if (reel) {
      reel.click();
      return;
    }
    document.querySelector<HTMLButtonElement>(".community-portrait-story-card--create")?.click();
  };

  if (barVariant === "v6") {
    return (
      <>
        <div className="community-v6-composer">
          <div className="community-feed-card community-composer-bar">
            <button type="button" onClick={openComposer} className="community-composer-trigger">
              <CommunityAvatar name={composerName} authorId={user.id} size="md" />
              <span className="community-composer-placeholder community-composer-placeholder--v6">
                What&apos;s on your mind?
              </span>
            </button>
          </div>
          <div className="community-v6-composer__quick" aria-label="Quick share">
            <button
              type="button"
              className="community-v6-composer__icon-btn"
              aria-label="Add photo"
              onClick={() => {
                setMode("share");
                setPostType("general");
                openComposer();
                window.setTimeout(
                  () =>
                    openCommunityGalleryPicker(fileRef.current, (files) =>
                      void addPostMediaFiles(files),
                    ),
                  120,
                );
              }}
            >
              <PhotoIcon />
            </button>
            <button
              type="button"
              className="community-v6-composer__icon-btn"
              aria-label="Add video"
              onClick={() => {
                setMode("share");
                setPostType("general");
                openComposer();
                window.setTimeout(() => {
                  if (fileRef.current) {
                    fileRef.current.accept = "video/*,.mp4,.mov,.webm";
                    fileRef.current.click();
                  }
                }, 120);
              }}
            >
              <svg viewBox="0 0 24 24" className="stroke-current fill-none" aria-hidden>
                <rect x="3" y="6" width="18" height="13" rx="2.5" strokeWidth="1.75" />
                <path d="M10 10l5 3-5 3v-6Z" fill="currentColor" stroke="none" />
              </svg>
            </button>
            <button
              type="button"
              className="community-v6-composer__icon-btn"
              aria-label="Story or live"
              onClick={openStoryStripShortcut}
            >
              <svg viewBox="0 0 24 24" className="stroke-current fill-none" aria-hidden>
                <circle cx="12" cy="12" r="8.5" strokeWidth="1.75" />
                <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </div>
        </div>
        {modal}
        {fileInput}
      </>
    );
  }

  return (
    <>
      <div className="community-feed-card community-composer-bar">
        <button type="button" onClick={openComposer} className="community-composer-trigger">
          <CommunityAvatar name={composerName} authorId={user.id} size="md" />
          <span className="community-composer-placeholder">
            What&apos;s on your mind, {composerFirstName}?
          </span>
        </button>

        <div className="community-composer-actions">
          <button
            type="button"
            onClick={() => {
              setMode("share");
              setPostType("general");
              setShareAsTestimony(false);
              openComposer();
            }}
            className="community-composer-action"
          >
            <UpdateIcon />
            <span className="community-composer-action-label community-composer-action-label--long">
              Share an update
            </span>
            <span className="community-composer-action-label community-composer-action-label--short">
              Update
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("share");
              setPostType("prayer");
              setShareAsTestimony(false);
              openComposer();
            }}
            className="community-composer-action"
          >
            <PrayerIcon />
            <span className="community-composer-action-label community-composer-action-label--long">
              Ask for prayer
            </span>
            <span className="community-composer-action-label community-composer-action-label--short">
              Prayer
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("share");
              setPostType("praise");
              setShareAsTestimony(true);
              openComposer();
            }}
            className="community-composer-action"
          >
            <span className="text-lg leading-none" aria-hidden>
              📖
            </span>
            <span className="community-composer-action-label community-composer-action-label--long">
              Share testimony
            </span>
            <span className="community-composer-action-label community-composer-action-label--short">
              Testimony
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("share");
              setPostType("praise");
              setShareAsTestimony(false);
              openComposer();
            }}
            className="community-composer-action"
          >
            <PraiseIcon />
            <span className="community-composer-action-label community-composer-action-label--long">
              Post praise
            </span>
            <span className="community-composer-action-label community-composer-action-label--short">
              Praise
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("share");
              setPostType("general");
              openComposer();
              window.setTimeout(
                () =>
                  openCommunityGalleryPicker(fileRef.current, (files) =>
                    void addPostMediaFiles(files),
                  ),
                120,
              );
            }}
            className="community-composer-action"
          >
            <PhotoIcon />
            <span className="community-composer-action-label community-composer-action-label--long">
              Upload photo
            </span>
            <span className="community-composer-action-label community-composer-action-label--short">
              Photo
            </span>
          </button>
        </div>
      </div>

      {modal}
      {fileInput}
    </>
  );
}
