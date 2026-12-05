"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { getPublicDisplayName } from "@/lib/member-display-name";
import { CommunityStoryRing } from "@/components/community/CommunityStoryRing";
import { CommunityPortraitStoryCard } from "@/components/community/CommunityPortraitStoryCard";
import { CommunityStoryViewer } from "@/components/community/CommunityStoryViewer";
import { CommunityStoryViewerBoundary } from "@/components/community/CommunityStoryViewerBoundary";
import type { CommunityStatus, CommunityStatusStoryKind } from "@/lib/member-types";
import {
  defaultServiceInviteCaption,
  getNextWorshipService,
} from "@/lib/community-worship-service";
import {
  uploadCommunityMediaClient,
  validateCommunityStoryFile,
} from "@/lib/community-media-client";
import { validateCommunityStoryVideoFile } from "@/lib/community-story-video-client";
import { isCommunityVideoFile } from "@/lib/community-media-shared";
import { openCommunityGalleryPicker } from "@/lib/native-media-picker";
import { useOnAppRefresh } from "@/hooks/useOnAppRefresh";
import { readJsonResponse } from "@/lib/read-json-response";
import {
  buildStoryDecks,
  COMMUNITY_STORY_MAX_MEDIA,
  findDeckIndex,
  loadSeenStoryIds,
  markStoriesSeen,
  storyDeckRingPreview,
} from "@/lib/community-story-utils";
import { normalizeStorySocialLink } from "@/lib/community-story-link-shared";
import { CommunityStorySoundtrackPicker } from "@/components/community/CommunityStorySoundtrackPicker";
import { groupStoryAuthorId } from "@/lib/group-community-story-ids";
import type { CommunityStoryMusicTrack } from "@/lib/community-story-music";
import {
  storyMusicClipDurationSelectable,
  storyMusicClipPublishable,
} from "@/lib/story-music/story-music-clip";
import type { StoryMusicClipTimelineProbeState } from "@/lib/story-music/story-music-clip-timeline";
import { MentionTextarea } from "@/components/mentions/MentionField";
import { useMentionMembers } from "@/components/mentions/useMentionAutocomplete";

type CommunityStatusRowProps = {
  variant?: "feed" | "home";
  /** Circle rings (legacy) or Facebook-style portrait cards. */
  presentation?: "rings" | "portrait" | "v6";
};

type ComposeMode = "media" | "text" | "service" | "link";

export function CommunityStatusRow({
  variant = "feed",
  presentation = "rings",
}: CommunityStatusRowProps) {
  const { user } = useAuth();
  const { members: mentionMembers } = useMentionMembers();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [statuses, setStatuses] = useState<CommunityStatus[]>([]);
  const [statusesLoaded, setStatusesLoaded] = useState(false);
  const deepLinkHandled = useRef(false);
  const [priorityAuthorIds, setPriorityAuthorIds] = useState<string[]>([]);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenStoryIds());
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerStart, setViewerStart] = useState({ deckIndex: 0, slideIndex: 0 });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [captionOpen, setCaptionOpen] = useState(false);
  const [composeMode, setComposeMode] = useState<ComposeMode>("media");
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [captionDraft, setCaptionDraft] = useState("");
  const [linkDraft, setLinkDraft] = useState("");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [mounted, setMounted] = useState(false);
  const [groupStoryOptions, setGroupStoryOptions] = useState<
    Array<{ id: string; name: string; category: string }>
  >([]);
  const [composeAsGroupId, setComposeAsGroupId] = useState<string | null>(null);
  const [selectedMusicTrack, setSelectedMusicTrack] = useState<CommunityStoryMusicTrack | null>(
    null,
  );
  const [musicClipStartSeconds, setMusicClipStartSeconds] = useState(0);
  const [musicClipDurationSec, setMusicClipDurationSec] = useState<30 | 60>(30);
  const [musicTrackDurationSec, setMusicTrackDurationSec] = useState<number | null>(null);
  const [musicClipDurationProbe, setMusicClipDurationProbe] =
    useState<StoryMusicClipTimelineProbeState>("loading");
  const [memberStoryAudioUrl, setMemberStoryAudioUrl] = useState<string | null>(null);
  const [memberAudioRightsAck, setMemberAudioRightsAck] = useState(false);
  const [soundtrackError, setSoundtrackError] = useState("");
  const nextService = useMemo(() => getNextWorshipService(), []);

  const allowMemberStoryOverlay = useMemo(() => {
    if (composeMode === "media" && pendingFiles.some((file) => isCommunityVideoFile(file))) {
      return false;
    }
    return composeMode === "text" || composeMode === "media" || composeMode === "link";
  }, [composeMode, pendingFiles]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadStatuses = useCallback(async () => {
    try {
      const response = await fetch("/api/community/statuses", { cache: "no-store" });
      const data = await readJsonResponse<{
        error?: string;
        statuses?: CommunityStatus[];
        priorityAuthorIds?: string[];
      }>(response);
      if (data.error) {
        setError(data.error);
        setStatuses([]);
        setPriorityAuthorIds([]);
        setStatusesLoaded(true);
        return;
      }
      setError("");
      setStatuses(data.statuses ?? []);
      setPriorityAuthorIds(data.priorityAuthorIds ?? []);
      setStatusesLoaded(true);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Stories are unavailable right now.",
      );
      setStatuses([]);
      setStatusesLoaded(true);
    }
  }, []);

  useEffect(() => {
    setSeenIds(loadSeenStoryIds());
  }, []);

  useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  useEffect(() => {
    if (!user) {
      setGroupStoryOptions([]);
      return;
    }
    fetch("/api/community/group-stories/options")
      .then((response) => response.json())
      .then((data) => setGroupStoryOptions(data.groups ?? []))
      .catch(() => setGroupStoryOptions([]));
  }, [user]);

  useOnAppRefresh(() => {
    void loadStatuses();
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadStatuses();
    }, 12000);
    return () => window.clearInterval(timer);
  }, [loadStatuses]);

  const decks = useMemo(
    () => buildStoryDecks(statuses, seenIds, user?.id, priorityAuthorIds),
    [seenIds, statuses, user?.id, priorityAuthorIds],
  );

  useEffect(() => {
    if (!statusesLoaded || !user || deepLinkHandled.current) return;
    const storyId = new URLSearchParams(window.location.search).get("story");
    if (!storyId) return;
    deepLinkHandled.current = true;
    const deckIndex = decks.findIndex(deck => deck.items.some(item => item.id === storyId));
    if (deckIndex === -1) {
      setError("This story has expired or is no longer available.");
      return;
    }
    const slideIndex = decks[deckIndex].items.findIndex(item => item.id === storyId);
    setViewerStart({ deckIndex, slideIndex });
    setViewerOpen(true);
  }, [decks, statusesLoaded, user]);

  const myDeck = useMemo(
    () => (user ? decks.find((deck) => deck.authorId === user.id) ?? null : null),
    [decks, user],
  );

  const otherDecks = useMemo(
    () => decks.filter((deck) => deck.authorId !== user?.id),
    [decks, user?.id],
  );

  function openShareMenu() {
    setError("");
    setShareMenuOpen(true);
  }

  function closeShareMenu() {
    setShareMenuOpen(false);
  }

  function openMediaPicker(options?: { videoOnly?: boolean }) {
    closeShareMenu();
    setComposeAsGroupId(null);
    const videoOnly = options?.videoOnly ?? false;
    openCommunityGalleryPicker(
      fileRef.current,
      (files) => {
        let picked = files;
        if (videoOnly) {
          picked = files.filter((file) => isCommunityVideoFile(file));
        }
        if (picked.length === 0) return;
        setComposeMode("media");
        setPendingFiles(picked);
        setCaptionDraft("");
        setCaptionOpen(true);
      },
      { preferNativePhotoPicker: !videoOnly },
    );
  }

  function openTextComposer() {
    closeShareMenu();
    setComposeAsGroupId(null);
    setComposeMode("text");
    setPendingFiles([]);
    setCaptionDraft("");
    setCaptionOpen(true);
  }

  function openServiceComposer() {
    closeShareMenu();
    setComposeMode("service");
    setPendingFiles([]);
    setLinkDraft("");
    setCaptionDraft(defaultServiceInviteCaption());
    setCaptionOpen(true);
  }

  function openLinkComposer() {
    closeShareMenu();
    setComposeMode("link");
    setPendingFiles([]);
    setCaptionDraft("");
    setLinkDraft("");
    setCaptionOpen(true);
  }

  function openLiveHost() {
    closeShareMenu();
    router.push("/community/live/host");
  }

  function closeComposeDialog() {
    setCaptionOpen(false);
    setPendingFiles([]);
    setCaptionDraft("");
    setLinkDraft("");
    setComposeMode("media");
    setComposeAsGroupId(null);
    setSelectedMusicTrack(null);
    setMusicClipStartSeconds(0);
    setMusicClipDurationSec(30);
    setMusicTrackDurationSec(null);
    setMusicClipDurationProbe("loading");
    setMemberStoryAudioUrl(null);
    setMemberAudioRightsAck(false);
    setSoundtrackError("");
    setError("");
  }

  function validateSoundtrackBeforeShare() {
    if (memberStoryAudioUrl && !memberAudioRightsAck) {
      return "Confirm you have permission to post your audio.";
    }
    if (memberStoryAudioUrl && selectedMusicTrack) {
      return "Choose either YouTube gospel music or your own recording.";
    }
    if (selectedMusicTrack) {
      // iPhone Safari can remain in "loading" without reporting audio.duration.
      // A conservative opening 30-second clip can still be submitted; the server
      // verifies track authorization, and native playback ends if the song is shorter.
      // Keep explicit clip-bound checks when the real duration is known.
      if (
        (musicClipDurationProbe === "loading" || musicClipDurationProbe === "estimated") &&
        !selectedMusicTrack.youtubeVideoId?.trim() &&
        (musicClipStartSeconds > 0 || musicClipDurationSec !== 30)
      ) {
        return "This device hasn't confirmed the song length. Try a 30-second clip starting at 0:00, or wait for the duration to load.";
      }
      if (musicClipDurationProbe === "unavailable" && !selectedMusicTrack.youtubeVideoId?.trim()) {
        return "Could not verify this song length for clip bounds — remove music or pick another track.";
      }
      if (musicTrackDurationSec != null && musicTrackDurationSec > 0) {
        if (
          !storyMusicClipPublishable(musicClipStartSeconds, musicClipDurationSec, musicTrackDurationSec)
        ) {
          return "This song is too short to attach as background music. Choose another track.";
        }
        if (
          musicClipDurationSec === 60 &&
          !storyMusicClipDurationSelectable(60, musicTrackDurationSec)
        ) {
          return "This song is shorter than 60 seconds — switch to the 30 second clip option.";
        }
      }
    }
    return null;
  }

  function openGroupStoryComposer(groupId: string) {
    closeShareMenu();
    setComposeAsGroupId(groupId);
    openCommunityGalleryPicker(
      fileRef.current,
      (files) => {
        if (files.length === 0) return;
        setComposeMode("media");
        setPendingFiles(files);
        setCaptionDraft("");
        setCaptionOpen(true);
      },
      { preferNativePhotoPicker: true },
    );
  }

  function openGroupTextStoryComposer(groupId: string) {
    closeShareMenu();
    setComposeAsGroupId(groupId);
    setComposeMode("text");
    setPendingFiles([]);
    setCaptionDraft("");
    setLinkDraft("");
    setCaptionOpen(true);
  }

  function storyPostPayload(extra: Record<string, unknown> = {}) {
    return {
      ...extra,
      ...(composeAsGroupId ? { groupId: composeAsGroupId } : {}),
      ...(selectedMusicTrack ? {
        musicTrackId: selectedMusicTrack.id,
        musicClipStartSeconds,
        musicClipDurationSec,
      } : {}),
      ...(memberStoryAudioUrl && memberAudioRightsAck
        ? { memberStoryAudioUrl, memberAudioRightsAck: true }
        : {}),
    };
  }

  function confirmComposeAndShare() {
    if (uploading) return;
    setError("");
    const soundtrackValidation = validateSoundtrackBeforeShare();
    if (soundtrackValidation) {
      setError(soundtrackValidation);
      return;
    }

    // Snapshot before closeComposeDialog resets the selected soundtrack and group.
    // Every async upload/post must use this immutable payload rather than cleared React state.
    const attachment = storyPostPayload();
    if (composeMode === "media") {
      const files = pendingFiles;
      const caption = captionDraft.trim();
      closeComposeDialog();
      void uploadStatuses(files, caption || undefined, attachment);
      return;
    }

    if (composeMode === "link") {
      const rawLink = linkDraft.trim();
      if (!rawLink) {
        setError("Paste the link from Instagram or another social app.");
        return;
      }
      try {
        normalizeStorySocialLink(rawLink);
      } catch (linkError) {
        setError(linkError instanceof Error ? linkError.message : "Invalid link.");
        return;
      }
      const note = captionDraft.trim();
      closeComposeDialog();
      void postLinkMoment({ linkUrl: rawLink, caption: note || undefined }, attachment);
      return;
    }

    const caption = captionDraft.trim() || (composeMode === "text" && selectedMusicTrack
      ? `🎵 ${selectedMusicTrack.title}` : "");
    if (!caption) {
      setError(composeMode === "text" ? "Write something for your moment." : "Add a note for your invite.");
      return;
    }

    const storyKind: CommunityStatusStoryKind =
      composeMode === "service" ? "service_invite" : "default";
    closeComposeDialog();
    void postWrittenMoment({ caption, storyKind }, attachment);
  }

  function openViewer(deckIndex: number, slideIndex = 0) {
    setViewerStart({ deckIndex, slideIndex });
    setViewerOpen(true);
  }

  async function postLinkMoment(input: { linkUrl: string; caption?: string }, attachment: Record<string, unknown>) {
    if (!user) return;

    setUploading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/community/statuses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          {
            ...attachment,
            mediaType: "link",
            linkUrl: input.linkUrl,
            caption: input.caption,
          },
        ),
      });
      const data = await readJsonResponse<{ status?: CommunityStatus; error?: string }>(response);
      if (!response.ok || !data.status) {
        setError(data.error ?? "Could not share link.");
        return;
      }
      applySavedStatuses([data.status]);
    } catch (postError) {
      setError(postError instanceof Error ? postError.message : "Could not share link.");
    } finally {
      setUploading(false);
    }
  }

  async function postWrittenMoment(input: {
    caption: string;
    storyKind?: CommunityStatusStoryKind;
  }, attachment: Record<string, unknown>) {
    if (!user) return;

    setUploading(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/community/statuses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          {
            ...attachment,
            mediaType: "text",
            caption: input.caption,
            storyKind: input.storyKind ?? "default",
          },
        ),
      });
      const data = await readJsonResponse<{ status?: CommunityStatus; error?: string }>(response);
      if (!response.ok || !data.status) {
        setError(data.error ?? "Could not share story.");
        return;
      }
      applySavedStatuses([data.status]);
    } catch (postError) {
      setError(postError instanceof Error ? postError.message : "Could not share story.");
    } finally {
      setUploading(false);
    }
  }

  function applySavedStatuses(savedStatuses: CommunityStatus[]) {
    if (!user || savedStatuses.length === 0) return;

    const firstSaved = savedStatuses[0];
    const deckAuthorId = firstSaved.groupId
      ? groupStoryAuthorId(firstSaved.groupId)
      : user.id;
    const next = [...savedStatuses.toReversed(), ...statuses];
    const nextDecks = buildStoryDecks(next, seenIds, user.id, priorityAuthorIds);
    const myDeckIndex = findDeckIndex(nextDecks, deckAuthorId);
    const myDeckItems = nextDecks[myDeckIndex]?.items ?? [];
    const slideIndex = Math.max(0, myDeckItems.findIndex((item) => item.id === firstSaved.id));

    setStatuses(next);
    setViewerStart({ deckIndex: Math.max(0, myDeckIndex), slideIndex });
    setViewerOpen(true);
  }

  async function uploadStatuses(fileList: File[], caption?: string, attachment: Record<string, unknown> = {}) {
    if (!user || fileList.length === 0) return;

    const files = fileList.slice(0, COMMUNITY_STORY_MAX_MEDIA);
    if (fileList.length > COMMUNITY_STORY_MAX_MEDIA) {
      setNotice(`Only the first ${COMMUNITY_STORY_MAX_MEDIA} files were added.`);
    }

    setUploading(true);
    setUploadProgress({ current: 0, total: files.length });
    setError("");
    if (fileList.length <= COMMUNITY_STORY_MAX_MEDIA) {
      setNotice("");
    }

    const savedStatuses: CommunityStatus[] = [];
    let lastError = "";

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      setUploadProgress({ current: index + 1, total: files.length });

      const validationError = isCommunityVideoFile(file)
        ? await validateCommunityStoryVideoFile(file)
        : validateCommunityStoryFile(file);
      if (validationError) {
        lastError = validationError;
        continue;
      }

      try {
        const { mediaUrl, mediaType } = await uploadCommunityMediaClient(file);
        const statusCaption = index === 0 ? caption : undefined;
        const response = await fetch("/api/community/statuses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            { ...attachment, mediaUrl, mediaType, caption: statusCaption },
          ),
        });
        const data = await readJsonResponse<{ status?: CommunityStatus; error?: string }>(response);
        if (!response.ok || !data.status) {
          lastError = data.error ?? "Could not share story.";
          break;
        }
        savedStatuses.push(data.status);
      } catch (uploadError) {
        lastError =
          uploadError instanceof Error ? uploadError.message : "Could not share story.";
        break;
      }
    }

    setUploading(false);
    setUploadProgress(null);

    if (savedStatuses.length === 0) {
      setError(lastError || "Could not share story.");
      return;
    }

    if (lastError) {
      setError(
        savedStatuses.length === 1
          ? lastError
          : `${savedStatuses.length} stories shared, then upload stopped: ${lastError}`,
      );
    } else if (savedStatuses.length > 1) {
      setNotice(`${savedStatuses.length} stories shared.`);
      window.setTimeout(() => setNotice(""), 4000);
    }

    applySavedStatuses(savedStatuses);
  }

  if (!user) return null;

  const uploadLabel =
    uploadProgress && uploadProgress.total > 1
      ? `Uploading ${uploadProgress.current} of ${uploadProgress.total}…`
      : "Uploading…";

  const cardClass = [
    variant === "home"
      ? "community-stories-strip community-stories-strip-home"
      : "community-stories-strip",
    presentation === "portrait" ? "community-stories-strip--portrait" : "",
    presentation === "v6" ? "community-stories-strip--v6" : "",
    statusesLoaded && statuses.length === 0 ? "community-stories-strip--quiet" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const composeDialogOpen =
    captionOpen &&
    mounted &&
    (composeMode === "link" ||
      composeMode === "text" ||
      composeMode === "service" ||
      (composeMode === "media" && pendingFiles.length > 0));

  const shareMenu =
    shareMenuOpen && mounted
      ? createPortal(
          <div
            className="community-composer-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Share a moment"
          >
            <button
              type="button"
              className="community-composer-backdrop"
              onClick={closeShareMenu}
              aria-label="Close"
            />
            <div className="community-composer-dialog community-story-share-menu">
              <div className="relative border-b border-night-900/10 px-4 py-3 pr-16 dark:border-white/10">
                <h2 className="text-center font-display text-[17px] font-bold text-night-900 dark:text-sand-100">
                  Share a moment
                </h2>
                <button type="button" onClick={closeShareMenu} aria-label="Close Share a moment" className="absolute right-3 top-2 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-night-900/15 bg-white text-xl font-semibold text-night-900 hover:bg-sand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-clay-600 dark:border-white/20 dark:bg-night-900 dark:text-sand-100">×</button>
                <p className="mt-1 text-center text-xs text-night-600 dark:text-sand-300">
                  Visible to the whole church family · gone in 24 hours
                </p>
              </div>
              <div className="flex flex-col gap-2 px-4 py-3">
                <button
                  type="button"
                  onClick={() => openMediaPicker()}
                  className="rounded-xl border border-night-900/10 px-4 py-3 text-left hover:bg-sand-50 dark:border-white/10 dark:hover:bg-white/5"
                >
                  <p className="font-semibold text-night-900 dark:text-sand-100">Photo, video, or audio</p>
                  <p className="text-xs text-night-600 dark:text-sand-400">
                    Worship clip, voice note, music snippet (MP3, M4A…)
                  </p>
                </button>
                <button
                  type="button"
                  onClick={openTextComposer}
                  className="rounded-xl border border-night-900/10 px-4 py-3 text-left hover:bg-sand-50 dark:border-white/10 dark:hover:bg-white/5"
                >
                  <p className="font-semibold text-night-900 dark:text-sand-100">Text moment</p>
                  <p className="text-xs text-night-600 dark:text-sand-400">Prayer ask, verse, “on my way”…</p>
                </button>
                <button
                  type="button"
                  onClick={openServiceComposer}
                  className="rounded-xl border border-clay-500/30 bg-clay-500/5 px-4 py-3 text-left hover:bg-clay-500/10"
                >
                  <p className="font-semibold text-night-900 dark:text-sand-100">
                    Who&apos;s going to {nextService.title.toLowerCase()}?
                  </p>
                  <p className="text-xs text-night-600 dark:text-sand-400">
                    Next up: {nextService.scheduleLabel} · friends tap &quot;I&apos;m going&quot;
                  </p>
                </button>
                <button
                  type="button"
                  onClick={openLinkComposer}
                  className="rounded-xl border border-night-900/10 px-4 py-3 text-left hover:bg-sand-50 dark:border-white/10 dark:hover:bg-white/5"
                >
                  <p className="font-semibold text-night-900 dark:text-sand-100">Social link</p>
                  <p className="text-xs text-night-600 dark:text-sand-400">
                    Instagram, TikTok, Facebook, YouTube — plays here when possible
                  </p>
                </button>
                <button
                  type="button"
                  onClick={openLiveHost}
                  className="rounded-xl border border-red-500/35 bg-red-500/8 px-4 py-3 text-left hover:bg-red-500/12"
                >
                  <p className="font-semibold text-night-900 dark:text-sand-100">Go live</p>
                  <p className="text-xs text-night-600 dark:text-sand-400">
                    Stream to your story · church family can watch in real time
                  </p>
                </button>
                {groupStoryOptions.length > 0 ? (
                  <div className="border-t border-night-900/10 pt-2 dark:border-white/10">
                    <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-night-500 dark:text-sand-400">
                      Group stories (leaders)
                    </p>
                    {groupStoryOptions.map((group) => (
                      <div key={group.id} className="mb-2 space-y-1.5 last:mb-0">
                        <button
                          type="button"
                          onClick={() => openGroupStoryComposer(group.id)}
                          className="w-full rounded-xl border border-violet-500/25 bg-violet-500/5 px-4 py-3 text-left hover:bg-violet-500/10"
                        >
                          <p className="font-semibold text-night-900 dark:text-sand-100">
                            Photo or video · {group.name}
                          </p>
                          <p className="text-xs text-night-600 dark:text-sand-400">
                            Shows on community as the {group.name} story ring
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => openGroupTextStoryComposer(group.id)}
                          className="w-full rounded-xl border border-night-900/10 px-4 py-2.5 text-left text-sm font-semibold text-night-800 hover:bg-sand-50 dark:border-white/10 dark:text-sand-200 dark:hover:bg-white/5"
                        >
                          Text update · {group.name}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
                <button type="button" onClick={closeShareMenu} className="w-full rounded-xl border border-night-900/15 bg-white px-4 py-3 text-sm font-bold text-night-900 hover:bg-sand-50 dark:border-white/15 dark:bg-night-900 dark:text-sand-100">Cancel · Back to Community</button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  const captionDialog = composeDialogOpen
      ? createPortal(
          <div
            className="community-composer-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Share moment"
          >
            <button
              type="button"
              className="community-composer-backdrop"
              onClick={closeComposeDialog}
              aria-label="Close"
            />
            <div className="community-composer-dialog community-story-caption-dialog">
              <div className="flex items-center justify-between border-b border-night-900/10 px-4 py-3 dark:border-white/10">
                <h2 className="flex-1 text-center font-display text-[17px] font-bold text-night-900 dark:text-sand-100">
                  {composeMode === "service"
                    ? "Service invite"
                    : composeMode === "text"
                      ? "Text moment"
                      : composeMode === "link"
                        ? "Social link"
                        : "Share moment"}
                </h2>
                <button
                  type="button"
                  onClick={closeComposeDialog}
                  className="rounded-full p-2 text-night-600 hover:bg-sand-100 dark:text-sand-300 dark:hover:bg-white/10"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <div className="community-story-caption-dialog-body px-4 py-3">
                {composeMode !== "service" ? (
                  <>
                    <CommunityStorySoundtrackPicker
                      allowMemberOverlay={allowMemberStoryOverlay}
                      selectedMusicTrackId={selectedMusicTrack?.id ?? null}
                      onSelectMusic={(track) => {
                        setSelectedMusicTrack(track);
                        setMusicClipStartSeconds(track?.startSeconds ?? 0);
                        setMusicClipDurationSec(30);
                        setMusicTrackDurationSec(null);
                        setMusicClipDurationProbe("loading");
                      }}
                      musicClipStartSeconds={musicClipStartSeconds}
                      onMusicClipStartSeconds={setMusicClipStartSeconds}
                      musicClipDurationSec={musicClipDurationSec}
                      onMusicClipDurationSec={setMusicClipDurationSec}
                      onMusicTrackDurationSec={setMusicTrackDurationSec}
                      onMusicClipDurationProbe={setMusicClipDurationProbe}
                      memberAudioUrl={memberStoryAudioUrl}
                      onMemberAudioUrl={setMemberStoryAudioUrl}
                      memberRightsAck={memberAudioRightsAck}
                      onMemberRightsAck={setMemberAudioRightsAck}
                      onSoundtrackError={setSoundtrackError}
                    />
                    {soundtrackError ? (
                      <p className="mt-2 text-xs text-amber-800 dark:text-amber-200">{soundtrackError}</p>
                    ) : null}
                  </>
                ) : null}
                {composeMode === "media" ? (
                  <p className="mt-3 text-sm text-night-600 dark:text-sand-300">
                    {pendingFiles.length === 1
                      ? "Add an optional caption (shown on your story and in push previews)."
                      : `Sharing ${Math.min(pendingFiles.length, COMMUNITY_STORY_MAX_MEDIA)} items — caption applies to the first only.`}
                  </p>
                ) : composeMode === "service" ? (
                  <p className="text-sm text-night-600 dark:text-sand-300">
                    Invite the church family to {nextService.scheduleLabel}. People can tap
                    &quot;I&apos;m going&quot; on your moment.
                  </p>
                ) : composeMode === "link" ? (
                  <p className="text-sm text-night-600 dark:text-sand-300">
                    Paste a share link from <strong>Instagram</strong>, <strong>TikTok</strong>,{" "}
                    <strong>Facebook</strong>, or <strong>YouTube</strong>. Clips that can embed
                    play inside the app; everything else opens in that app or your browser.
                  </p>
                ) : (
                  <p className="text-sm text-night-600 dark:text-sand-300">
                    Share a short note the whole church family can see for 24 hours.
                  </p>
                )}
                {composeMode === "link" ? (
                  <input
                    type="url"
                    inputMode="url"
                    value={linkDraft}
                    onChange={(event) => setLinkDraft(event.target.value)}
                    placeholder="https://instagram.com/… · tiktok.com/… · facebook.com/…"
                    className="community-story-caption-input mt-3 w-full rounded-xl border border-night-900/12 bg-white px-3 py-2.5 text-[15px] text-night-900 placeholder:text-night-400 focus:border-clay-500 focus:outline-none focus:ring-2 focus:ring-clay-500/20 dark:border-white/15 dark:bg-night-900 dark:text-sand-100"
                    autoFocus
                  />
                ) : null}
                <MentionTextarea
                  value={captionDraft}
                  onChange={(value) => setCaptionDraft(value.slice(0, 200))}
                  members={mentionMembers}
                  allowAll
                  rows={composeMode === "text" ? 4 : composeMode === "link" ? 2 : 3}
                  maxLength={200}
                  placeholder={
                    composeMode === "service"
                      ? nextService.inviteHeadline
                      : composeMode === "text"
                        ? "Need prayer, on my way… (@ to tag)"
                        : composeMode === "link"
                          ? "Optional note (@ to tag)"
                          : "What's on your heart? (@ to tag)"
                  }
                  className={`community-story-caption-input w-full resize-none rounded-xl border border-night-900/12 bg-white px-3 py-2.5 text-[15px] text-night-900 placeholder:text-night-400 focus:border-clay-500 focus:outline-none focus:ring-2 focus:ring-clay-500/20 dark:border-white/15 dark:bg-night-900 dark:text-sand-100 ${composeMode === "link" ? "mt-2" : "mt-3"}`}
                  autoFocus={composeMode !== "link"}
                />
                <p className="mt-1 text-right text-xs text-night-500 dark:text-sand-400">
                  {captionDraft.length}/200
                </p>
                {composeAsGroupId ? (
                  <p className="mt-3 rounded-xl bg-violet-500/10 px-3 py-2 text-xs font-semibold text-violet-900 dark:text-violet-200">
                    Posting as{" "}
                    {groupStoryOptions.find((group) => group.id === composeAsGroupId)?.name ??
                      "your group"}{" "}
                    · visible on the community stories row
                  </p>
                ) : null}
                {error ? <p role="alert" className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-3 text-sm font-semibold leading-relaxed text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200">{error}</p> : null}
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={closeComposeDialog}
                    className="flex-1 rounded-xl border border-night-900/12 px-4 py-2.5 text-sm font-semibold text-night-700 hover:bg-sand-50 dark:border-white/15 dark:text-sand-200 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmComposeAndShare}
                    disabled={uploading}
                    className="flex-1 rounded-xl bg-clay-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-clay-700 disabled:cursor-wait disabled:opacity-60"
                  >
                    Share
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {shareMenu}
      {captionDialog}
      <div className={cardClass}>
        {variant === "feed" && uploading ? (
          <p className="community-stories-status text-xs text-night-600 dark:text-sand-400">{uploadLabel}</p>
        ) : null}
        {error ? <p className="community-stories-status text-xs text-rose-600">{error}</p> : null}
        {notice ? <p className="community-stories-status text-xs text-emerald-700">{notice}</p> : null}
        <div className="community-stories-row">
          {!statusesLoaded && (presentation === "v6" || presentation === "portrait") ? (
            <div className="community-v8-story-skeletons" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          ) : null}
          {presentation === "portrait" || presentation === "v6" ? (
            <>
              <CommunityPortraitStoryCard
                authorName={getPublicDisplayName(user)}
                authorId={user.id}
                preview={myDeck?.previewItem ?? null}
                hasUnseen={myDeck?.hasUnseen ?? false}
                showAddBadge
                disabled={uploading}
                label="Your story"
                variant="create"
                onPress={() => {
                  if (myDeck) {
                    openViewer(findDeckIndex(decks, user.id));
                  } else {
                    openShareMenu();
                  }
                }}
                onAddPress={openShareMenu}
              />
              <CommunityPortraitStoryCard
                authorName={getPublicDisplayName(user)}
                authorId={user.id}
                label="Create reel"
                variant="reel"
                disabled={uploading}
                onPress={() => openMediaPicker({ videoOnly: true })}
              />
              {otherDecks.map((deck) => {
                const deckIndex = findDeckIndex(decks, deck.authorId);
                const ringPreview =
                  presentation === "portrait" || presentation === "v6"
                    ? storyDeckRingPreview(deck)
                    : deck.previewItem;
                return (
                  <CommunityPortraitStoryCard
                    key={deck.authorId}
                    authorName={deck.authorName}
                    authorId={deck.authorId}
                    preview={ringPreview}
                    hasUnseen={deck.hasUnseen}
                    label={deck.authorName.split(" ")[0] ?? deck.authorName}
                    variant="story"
                    onPress={() => openViewer(deckIndex)}
                  />
                );
              })}
            </>
          ) : (
            <>
              <CommunityStoryRing
                authorName={getPublicDisplayName(user)}
                authorId={user.id}
                preview={myDeck?.previewItem ?? null}
                hasUnseen={myDeck?.hasUnseen ?? false}
                showAddBadge
                disabled={uploading}
                label="Your story"
                onPress={() => {
                  if (myDeck) {
                    openViewer(findDeckIndex(decks, user.id));
                  } else {
                    openShareMenu();
                  }
                }}
                onAddPress={openShareMenu}
              />

              {otherDecks.map((deck) => {
                const deckIndex = findDeckIndex(decks, deck.authorId);
                return (
                  <CommunityStoryRing
                    key={deck.authorId}
                    authorName={deck.authorName}
                    authorId={deck.authorId}
                    preview={deck.previewItem}
                    hasUnseen={deck.hasUnseen}
                    label={deck.authorName.split(" ")[0] ?? deck.authorName}
                    onPress={() => openViewer(deckIndex)}
                  />
                );
              })}
            </>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.heic,.heif,.3gp,.mp4,.mov,.webm,.mp3,.m4a,.aac,.wav,.ogg,.caf"
          className="hidden"
        />
      </div>

      {viewerOpen && decks.length > 0 ? (
        <CommunityStoryViewerBoundary onClose={() => setViewerOpen(false)}>
          <CommunityStoryViewer
            key={`${viewerStart.deckIndex}-${viewerStart.slideIndex}-${decks[viewerStart.deckIndex]?.authorId ?? "story"}`}
            decks={decks}
            initialDeckIndex={viewerStart.deckIndex}
            initialSlideIndex={viewerStart.slideIndex}
            currentUserId={user.id}
            onClose={() => setViewerOpen(false)}
            onStoriesSeen={(ids) => {
              setSeenIds((current) => markStoriesSeen(ids, current));
            }}
            onStoryDeleted={(statusId) => {
              setStatuses((current) => current.filter((status) => status.id !== statusId));
            }}
            onStatusReactionChange={(statusId, reactions, viewerReactions) => {
              setStatuses((current) =>
                current.map((status) =>
                  status.id === statusId
                    ? { ...status, reactions, viewerReactions }
                    : status,
                ),
              );
            }}
          />
        </CommunityStoryViewerBoundary>
      ) : null}
    </>
  );
}
