"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { ChatImageViewer } from "@/components/chat/ChatImageViewer";
import type { ChatMessageReaction } from "@/lib/chat-utils";
import {
  formatDeletedMessageContent,
  getChatAttachmentApiUrl,
  isChatAudioAttachment,
  isChatImageAttachment,
  messageIsUnsent,
  parseDirectChatImageUrl,
  QUICK_CHAT_EMOJIS,
} from "@/lib/chat-utils";
import { ChatMessageText } from "@/components/chat/ChatMessageText";
import { ChatWorshipActionButton } from "@/components/chat/ChatWorshipActionButton";
import { ChatPollEmbed } from "@/components/polls/ChatPollEmbed";
import { ChatStoryEmbed } from "@/components/chat/ChatStoryEmbed";
import { extractPollIdFromChatContent, stripPollMarkerFromChatContent } from "@/lib/poll-chat-links";
import { backgroundCapableAudioEventHandlers } from "@/lib/native-background-playback";
import {
  extractStoryIdFromChatContent,
  parseStoryDmReplyPresentation,
  storyDmEmbedExpired,
  stripStoryMarkerFromChatContent,
} from "@/lib/story-dm-links";
import { worshipChatActionForMessage } from "@/lib/worship-chat-links";
import { ChatMessageReplyQuote } from "@/components/chat/ChatMessageReplyQuote";
import { ChatReactionEmojiPicker } from "@/components/chat/ChatReactionEmojiPicker";
import { MessageReactions } from "@/components/chat/MessageReactions";
import { buildChatMessageReply } from "@/lib/chat-reply-utils";
import type { ChatMessageReply } from "@/lib/chat-reply-types";
import { senderAccentColor } from "@/lib/chat-ui-utils";
import { chatPremium } from "@/components/chat/chat-premium";
import { formatAmericanDateRange } from "@/lib/unavailability-dates";
import { messagingUi } from "@/lib/messaging-ui";
import { ChatYouTubeEmbed } from "@/components/chat/ChatYouTubeEmbed";
import { extractYouTubeVideoIdsFromText } from "@/lib/media-clips-utils";

type ChatMessageBubbleProps = {
  messageId: string;
  messageSenderId: string;
  messageSenderName: string;
  mine: boolean;
  senderName?: string;
  content: string;
  createdAtLabel: string;
  /** ISO timestamp — used for story-reply embed expiry. */
  createdAt?: string;
  reactions?: ChatMessageReaction[];
  reply?: ChatMessageReply;
  currentUserId: string;
  onToggleReaction: (emoji: string) => void;
  onStartReply?: (reply: ChatMessageReply) => void;
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentName?: string;
  editedAt?: string;
  deletedAt?: string;
  readAt?: string;
  seenCount?: number;
  showReadReceipt?: boolean;
  showSeenCount?: boolean;
  showMeta?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canReport?: boolean;
  canBlock?: boolean;
  isBlocked?: boolean;
  density?: "default" | "compact" | "whatsapp" | "instagram" | "messaging";
  senderAccent?: string;
  onEdit?: (content: string) => Promise<void> | void;
  onDelete?: (forMe: boolean) => Promise<void> | void;
  onReport?: () => void;
  onBlock?: () => Promise<void> | void;
  canMessagePrivately?: boolean;
  onMessagePrivately?: () => void;
  /** When set, embedded poll cards in group chat can load vote state. */
  groupId?: string;
};

export function ChatMessageBubble({
  messageId,
  messageSenderId,
  messageSenderName,
  mine,
  senderName,
  content,
  createdAtLabel,
  createdAt,
  reactions,
  reply,
  currentUserId,
  onToggleReaction,
  onStartReply,
  attachmentUrl,
  attachmentType,
  attachmentName,
  editedAt,
  deletedAt,
  readAt,
  seenCount,
  showReadReceipt = false,
  showSeenCount = false,
  showMeta = true,
  canEdit = false,
  canDelete = false,
  canReport = false,
  canBlock = false,
  isBlocked = false,
  density = "default",
  senderAccent,
  onEdit,
  onDelete,
  onReport,
  onBlock,
  canMessagePrivately = false,
  onMessagePrivately,
  groupId,
}: ChatMessageBubbleProps) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [showActions, setShowActions] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (showActions) menuRef.current?.focus({ preventScroll: true }); }, [showActions]);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(content);
  const [actionBusy, setActionBusy] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  useEffect(() => () => { if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current); }, []);
  const lastTapRef = useRef(0);
  const swipeStartRef = useRef<{x:number;y:number} | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [selectionExcerpt, setSelectionExcerpt] = useState<string | null>(null);

  const displayContent = formatDeletedMessageContent(content, deletedAt);
  const unsent = messageIsUnsent(deletedAt, content);
  const embeddedPollId = useMemo(
    () => (unsent || !displayContent ? null : extractPollIdFromChatContent(displayContent)),
    [displayContent, unsent],
  );
  const embeddedStoryId = useMemo(
    () => (unsent || !displayContent ? null : extractStoryIdFromChatContent(displayContent)),
    [displayContent, unsent],
  );
  const visibleText = useMemo(() => {
    if (!displayContent) return displayContent;
    let text = displayContent;
    if (embeddedPollId) text = stripPollMarkerFromChatContent(text);
    if (embeddedStoryId) text = stripStoryMarkerFromChatContent(text);
    return text.trim();
  }, [displayContent, embeddedPollId, embeddedStoryId]);
  // Present choir time-away announcements as compact status notices, including
  // historical messages that still contain the old redundant chat footer.
  const choirTimeAway = useMemo(() => {
    if (!groupId || unsent) return null;
    const match = visibleText.match(
      /^🕊️ Approved time away:\s*(.+?)\s+\((\d{4}-\d{2}-\d{2})\s*[–-]\s*(\d{4}-\d{2}-\d{2})\)(?:\s*—\s*([^\n]*))?/u,
    );
    if (!match) return null;
    return {
      name: match[1].trim(),
      dates: formatAmericanDateRange(match[2], match[3], "long"),
      reason: match[4]?.trim() || "",
    };
  }, [groupId, unsent, visibleText]);
  const worshipChatAction = useMemo(
    () =>
      unsent || !visibleText || embeddedPollId || embeddedStoryId
        ? null
        : worshipChatActionForMessage(visibleText),
    [visibleText, unsent, embeddedPollId, embeddedStoryId],
  );
  const imageSrc =
    getChatAttachmentApiUrl(attachmentUrl) &&
    isChatImageAttachment(attachmentType, attachmentName)
      ? getChatAttachmentApiUrl(attachmentUrl)
      : null;
  const directImageUrl = useMemo(() => {
    if (unsent || imageSrc || !visibleText) return null;
    return parseDirectChatImageUrl(visibleText);
  }, [unsent, imageSrc, visibleText]);
  const legacyImage = attachmentUrl && /^https?:\/\//i.test(attachmentUrl) &&
    isChatImageAttachment(attachmentType, attachmentName) ? attachmentUrl : null;
  const inlineImageSrc = imageSrc ?? legacyImage ?? directImageUrl;
  const storyReplyPresentation = useMemo(
    () => (embeddedStoryId && visibleText ? parseStoryDmReplyPresentation(visibleText) : null),
    [embeddedStoryId, visibleText],
  );
  const showStoryEmbed =
    embeddedStoryId &&
    !editing &&
    (!createdAt || !storyDmEmbedExpired(createdAt));
  const bubbleText = directImageUrl
    ? ""
    : storyReplyPresentation
      ? storyReplyPresentation.summary
      : visibleText;
  const audioSrc =
    getChatAttachmentApiUrl(attachmentUrl) &&
    isChatAudioAttachment(attachmentType, attachmentName)
      ? getChatAttachmentApiUrl(attachmentUrl)
      : null;
  const youtubeVideoIds = useMemo(
    () => (unsent ? [] : extractYouTubeVideoIdsFromText(visibleText ?? "")),
    [visibleText, unsent],
  );
  const backgroundAudioHandlers = useMemo(() => backgroundCapableAudioEventHandlers(), []);

  const hasActions =
    !unsent &&
    ((canEdit && onEdit) ||
      onDelete || onStartReply || inlineImageSrc || content.trim() ||
      (canReport && onReport) ||
      (canBlock && onBlock && !isBlocked));

  async function saveEdit() {
    if (!onEdit || !editDraft.trim()) return;
    setActionBusy(true);
    await onEdit(editDraft.trim());
    setActionBusy(false);
    setEditing(false);
  }

  const compact = density === "compact";
  const hub =
    density === "whatsapp" || density === "instagram" || density === "messaging";

  const hubRadius = mine ? "rounded-[22px] rounded-br-md" : "rounded-[22px] rounded-bl-md";

  function openReactionPicker() {
    if (unsent || editing) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return;
    setReactionPickerOpen(true);
  }

  function beginReply(excerptOverride?: string) {
    if (!onStartReply || unsent) return;
    setShowActions(false);
    setSelectionExcerpt(null);
    window.getSelection()?.removeAllRanges();
    onStartReply(
      buildChatMessageReply({
        messageId,
        senderId: messageSenderId,
        senderName: messageSenderName,
        content,
        deletedAt,
        attachmentName,
        attachmentUrl,
        excerptOverride,
      }),
    );
  }

  function captureSelectionExcerpt() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !contentRef.current) {
      setSelectionExcerpt(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!contentRef.current.contains(range.commonAncestorContainer)) {
      setSelectionExcerpt(null);
      return;
    }
    const text = selection.toString().replace(/\s+/g, " ").trim();
    setSelectionExcerpt(text.length >= 2 ? text : null);
  }

  function openActionsMenu() {
    if (!hasActions) return;
    setShowActions(true);
  }

  function clearLongPressTimer() {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  function startLongPress() {
    if (unsent || editing) return;
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      if (hasActions || !unsent) {
        if (hasActions) {
          openActionsMenu();
        } else {
          openReactionPicker();
        }
      }
    }, 480);
  }

  async function runDelete(forMe: boolean) {
    if (!onDelete || (!forMe && !window.confirm("Delete this message for everyone?"))) return;
    setShowActions(false);
    setActionError("");
    setActionBusy(true);
    try {
      await onDelete(forMe);
    } catch {
      setActionError("Couldn’t delete this message. Please try again.");
    } finally {
      setActionBusy(false);
    }
  }

  async function savePicture() {
    if (!inlineImageSrc) return;
    setShowActions(false);
    setActionError("");
    try {
      const response = await fetch(inlineImageSrc, { credentials: "same-origin" });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error();
      const name = attachmentName || `picture.${blob.type === "image/jpeg" ? "jpg" : blob.type.split("/")[1]}`;
      const file = new File([blob], name, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setActionError("Couldn’t save this picture. Please try again.");
      }
    }
  }

  const actionsMenu = showActions && (hasActions || !unsent) && (
    <div className={`${chatPremium.contextMenu} !static !mt-0 !border-0 !shadow-none [&>button]:min-h-11`}>
      {canEdit && onEdit && (
        <button
          type="button"
          className={chatPremium.contextMenuItem}
          onClick={() => {
            setShowActions(false);
            setEditing(true);
            setEditDraft(content);
          }}
        >
          Edit
        </button>
      )}
      {inlineImageSrc && (
        <button type="button" className={chatPremium.contextMenuItem} onClick={savePicture}>Save picture</button>
      )}
      {onDelete && (
        <button type="button" disabled={actionBusy} className={chatPremium.contextMenuItemDanger}
          onClick={() => void runDelete(true)}>
          Delete for me
        </button>
      )}
      {mine && canDelete && onDelete && (
        <button type="button" disabled={actionBusy} className={chatPremium.contextMenuItemDanger}
          onClick={() => void runDelete(false)}>
          Delete for everyone
        </button>
      )}
      {canReport && onReport && (
        <button
          type="button"
          className={chatPremium.contextMenuItemDanger}
          onClick={() => {
            setShowActions(false);
            onReport();
          }}
        >
          Report
        </button>
      )}
      {canBlock && onBlock && !isBlocked && (
        <button
          type="button"
          className={chatPremium.contextMenuItem}
          onClick={async () => {
            setShowActions(false);
            setActionBusy(true);
            await onBlock();
            setActionBusy(false);
          }}
        >
          Block
        </button>
      )}
      {!unsent && onStartReply ? (
        <button type="button" className={chatPremium.contextMenuItem} onClick={() => beginReply()}>
          Reply
        </button>
      ) : null}
      {canMessagePrivately && onMessagePrivately ? (
        <button
          type="button"
          className={chatPremium.contextMenuItem}
          onClick={() => {
            setShowActions(false);
            onMessagePrivately();
          }}
        >
          Message privately
        </button>
      ) : null}
      {!unsent ? (
        <button
          type="button"
          className={chatPremium.contextMenuItem}
          onClick={() => {
            setShowActions(false);
            openReactionPicker();
          }}
        >
          React
        </button>
      ) : null}
      {!unsent && content.trim() ? (
        <button
          type="button"
          className={chatPremium.contextMenuItem}
          onClick={async () => {
            setShowActions(false);
            try {
              await navigator.clipboard.writeText(content);
            } catch {
              setActionError("Couldn’t copy this message.");
            }
          }}
        >
          Copy text
        </button>
      ) : null}
    </div>
  );

  const messagingActionsOverlay =
    showActions &&
    (hasActions || !unsent) && createPortal(
      <>
        <button
          type="button"
          className={messagingUi.actionBackdrop}
          aria-label="Close message actions"
          onClick={() => setShowActions(false)}
        />
        <div
          className="fixed inset-x-0 z-[62] flex flex-col items-center gap-2 px-4"
          style={{ bottom: "max(5.5rem, calc(5rem + env(safe-area-inset-bottom)))" }}
        >
          {!unsent ? (
            <div className={messagingUi.reactionBar} role="toolbar" aria-label="Quick reactions">
              {QUICK_CHAT_EMOJIS.slice(0, 6).map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={messagingUi.reactionEmoji}
                  onClick={() => {
                    setShowActions(false);
                    onToggleReaction(emoji);
                  }}
                  aria-label={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
          <div ref={menuRef} tabIndex={-1} role="group" aria-label="Message actions"
            onKeyDown={(event) => { if (event.key === "Escape") setShowActions(false); }}
            className={`${messagingUi.actionSheet} !static !w-full max-w-sm !translate-x-0 max-h-[55dvh] overflow-y-auto dark:!bg-[var(--color-surface)]`}>
            {actionsMenu}
          </div>
        </div>
      </>,
      document.body,
    );

  if (unsent) {
    return (
      <div
        id={`chat-msg-${messageId}`}
        className="pointer-events-none h-0 scroll-mt-24 overflow-hidden"
        aria-hidden
      />
    );
  }

  if (choirTimeAway) {
    return (
      <div id={`chat-msg-${messageId}`} className="flex w-full justify-center px-3 py-1.5 scroll-mt-24">
        <div className="w-full max-w-md rounded-2xl border border-violet-200 bg-violet-50/90 px-3.5 py-3 text-left shadow-sm dark:border-violet-500/25 dark:bg-violet-950/35">
          <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-200">
            <span aria-hidden="true">🕊️</span>
            <span>Time away approved</span>
          </div>
          <p className="text-sm font-semibold leading-snug text-night-900 dark:text-white">{choirTimeAway.name}</p>
          <p className="mt-1 text-[13px] font-medium leading-snug text-violet-900 dark:text-violet-100">
            {choirTimeAway.dates}
          </p>
          {choirTimeAway.reason ? (
            <p className="mt-1 text-[12px] leading-relaxed text-night-600 dark:text-sand-300">{choirTimeAway.reason}</p>
          ) : null}
          <p className="mt-2 text-right text-[10px] text-night-500 dark:text-sand-400">{createdAtLabel}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      id={`chat-msg-${messageId}`}
      className={`flex w-full min-w-0 scroll-mt-24 ${mine ? "justify-end" : "justify-start"} ${compact || hub ? "px-3" : ""}`}
    >
      {viewerOpen && inlineImageSrc && !unsent && createPortal(
        <ChatImageViewer src={inlineImageSrc} name={attachmentName || "Shared image"} onClose={() => setViewerOpen(false)} />,
        document.body,
      )}
      {actionError && <p role="status" className="text-xs text-clay-700 dark:text-clay-300">{actionError}</p>}
      <div
        className={`min-w-0 ${compact || hub ? "max-w-[82%]" : "max-w-[85%]"} ${mine ? "items-end" : "items-start"} flex flex-col`}
      >
        {compact && !mine && senderName && (
          <p
            className="mb-0.5 px-1 text-[11px] font-semibold text-night-500 dark:text-sand-400"
            style={{ color: senderAccent ?? senderAccentColor(senderName) }}
          >
            {senderName}
          </p>
        )}

        {hub && !mine && senderName && (
          <p
            className="mb-0.5 px-1 text-[12.5px] font-semibold"
            style={{ color: senderAccent ?? "#1f7aec" }}
          >
            {senderName}
          </p>
        )}

        <div className="relative min-w-0 max-w-full">
          <ChatReactionEmojiPicker
            open={reactionPickerOpen}
            onClose={() => setReactionPickerOpen(false)}
            onSelect={onToggleReaction}
            align={mine ? "end" : "start"}
          />

        <div
          className={`relative min-w-0 max-w-full text-sm ${
            hub
              ? `${hubRadius} px-2.5 py-1.5 ${
                  mine ? messagingUi.bubbleOut : messagingUi.bubbleIn
                } ${(imageSrc || audioSrc || youtubeVideoIds.length > 0) && !unsent ? "!bg-transparent !p-0 !shadow-none" : ""}`
              : compact
              ? mine
                ? chatPremium.bubbleOut
                : chatPremium.bubbleIn
              : mine
                ? "rounded-2xl bg-night-900 px-4 py-3 text-sand-50"
                : "rounded-2xl bg-sand-100 px-4 py-3 text-night-800"
          } ${unsent ? "italic opacity-70" : "cursor-pointer"}`}
          onContextMenu={(event) => {
            if (unsent || editing) return;
            event.preventDefault();
            if (hasActions) {
              openActionsMenu();
            } else {
              openReactionPicker();
            }
          }}
          onClick={(event) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              return;
            }
            if (unsent || editing) return;
            if ((event.target as HTMLElement).closest("a, button, textarea, input")) return;
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed) return;
            if (hub || compact) {
              const now = Date.now();
              if (now - lastTapRef.current < 320) {
                lastTapRef.current = 0;
                onToggleReaction("❤️");
              } else {
                lastTapRef.current = now;
              }
              return;
            }
            openReactionPicker();
          }}
          onMouseUp={captureSelectionExcerpt}
          onTouchStart={(event) => {
            suppressClickRef.current = false;
            if (event.touches.length !== 1 || ((event.target as HTMLElement).closest("a,button,input,textarea,video,audio") && !(event.target as HTMLElement).closest("[data-chat-picture]"))) {
              swipeStartRef.current = null;
              return;
            }
            const touch = event.touches[0];
            swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
            startLongPress();
          }}
          onTouchEnd={(event) => {
            clearLongPressTimer();
            const start = swipeStartRef.current;
            swipeStartRef.current = null;
            const touch = event.changedTouches[0];
            if (start && touch && !suppressClickRef.current && !editing && !unsent && onStartReply && (hub || compact)) {
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (dx > 65 && dx > Math.abs(dy) * 2) {
                suppressClickRef.current = true;
                lastTapRef.current = 0;
                beginReply();
                return;
              }
            }
            captureSelectionExcerpt();
          }}
          onTouchMove={clearLongPressTimer}
          onTouchCancel={() => {
            clearLongPressTimer();
            swipeStartRef.current = null;
            lastTapRef.current = 0;
          }}
        >
          {!mine && senderName && !compact && !hub && (
            <p className="mb-1 text-xs font-semibold opacity-70">{senderName}</p>
          )}

          {editing ? (
            <div className="space-y-2">
              <textarea
                value={editDraft}
                onChange={(event) => setEditDraft(event.target.value)}
                rows={3}
                className="w-full rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm text-night-900 outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={actionBusy || !editDraft.trim()}
                  onClick={saveEdit}
                  className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-night-900"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setEditDraft(content);
                  }}
                  className="rounded-full px-3 py-1 text-xs font-semibold opacity-80"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div ref={contentRef}>
              {reply ? (
                <ChatMessageReplyQuote reply={reply} mine={mine} compact={compact || hub} />
              ) : null}
              {audioSrc && !unsent && (
                <div className={`messages-hub-voice-attachment ${hub ? "" : "mb-2"}`}>
                  <audio
                    controls
                    preload="metadata"
                    src={audioSrc}
                    className="w-full max-w-xs"
                    {...backgroundAudioHandlers}
                  >
                    Voice message
                  </audio>
                </div>
              )}
              {inlineImageSrc && !unsent && (
                <button type="button" data-chat-picture aria-label="Open picture"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (!suppressClickRef.current) setViewerOpen(true);
                    suppressClickRef.current = false;
                  }}
                  onPointerDown={(event) => {
                    if (event.pointerType === "mouse") suppressClickRef.current = false;
                  }}
                  className="messages-hub-attachment mb-0 block focus-visible:outline focus-visible:outline-2"
                  style={{ WebkitTouchCallout: "none" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={inlineImageSrc} alt={attachmentName || "Shared image"} draggable={false} />
                </button>
              )}
              {bubbleText ? (
                <ChatMessageText
                  text={bubbleText}
                  className="whitespace-pre-wrap break-words"
                  linkClassName={
                    hub
                      ? mine
                        ? "font-semibold text-white underline decoration-white/45 underline-offset-2"
                        : "font-semibold text-[#0095f6] underline decoration-[#0095f6]/35 underline-offset-2"
                      : mine && compact
                      ? "font-semibold text-[#027eb5] underline decoration-[#027eb5]/35 underline-offset-2 dark:text-[#53bdeb] dark:decoration-[#53bdeb]/40"
                      : compact
                        ? "font-semibold text-[#027eb5] underline decoration-[#027eb5]/35 underline-offset-2 dark:text-[#53bdeb] dark:decoration-[#53bdeb]/40"
                        : mine
                          ? "font-semibold text-sand-50 underline decoration-sand-50/50 underline-offset-2"
                          : "font-semibold text-night-900 underline decoration-night-900/30 underline-offset-2"
                  }
                />
              ) : null}
              {showStoryEmbed ? (
                <ChatStoryEmbed
                  statusId={embeddedStoryId}
                  mine={mine}
                  compact
                  accentEmoji={storyReplyPresentation?.emoji}
                />
              ) : null}
              {embeddedPollId && groupId && !editing ? (
                <ChatPollEmbed pollId={embeddedPollId} groupId={groupId} mine={mine} />
              ) : null}
              {worshipChatAction && !editing ? (
                <ChatWorshipActionButton action={worshipChatAction} mine={mine} hub={hub} />
              ) : null}
              {youtubeVideoIds.map((videoId) => (
                <ChatYouTubeEmbed key={videoId} videoId={videoId} vertical={hub} />
              ))}
            </div>
          )}

          <div
            className={`mt-1 flex flex-wrap items-center gap-1.5 ${
              hub
                ? `justify-end text-[11px] leading-none ${
                    mine ? "text-white/75" : "text-night-500 dark:text-sand-400"
                  }`
                : compact
                  ? `${chatPremium.bubbleMeta} ${mine ? "justify-end" : ""}`
                  : "text-[10px] opacity-60"
            } ${showMeta ? "" : "hidden"} ${inlineImageSrc && hub ? "!text-night-500 dark:!text-sand-400" : ""}`}
          >
            <span>{createdAtLabel}</span>
            {editedAt && !unsent && <span>· edited</span>}
            {showReadReceipt && mine && !unsent && !hub && (
              <span>{readAt ? "· Seen" : "· Delivered"}</span>
            )}
            {showSeenCount && mine && !unsent && typeof seenCount === "number" && seenCount > 0 && (
              <span>· Seen by {seenCount}</span>
            )}
          </div>

          {selectionExcerpt && onStartReply && !unsent ? (
            <div className={`absolute z-10 ${mine ? "right-0 top-0 -translate-y-full pb-1" : "left-0 top-0 -translate-y-full pb-1"}`}>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  beginReply(selectionExcerpt);
                }}
                className="rounded-full bg-night-900 px-3 py-1 text-[11px] font-semibold text-white shadow-md dark:bg-[var(--color-surface)] dark:ring-1 dark:ring-white/15"
              >
                Quote selection
              </button>
            </div>
          ) : null}
        </div>
        </div>

        {hasActions && !hub && (
          <div className={`relative ${compact ? "mt-0.5" : "mt-1"}`}>
            <button
              type="button"
              onClick={() => setShowActions((current) => !current)}
              aria-label="Message actions"
              className={`rounded-full font-semibold text-night-500 hover:bg-sand-50 ${
                compact ? "px-1.5 py-0 text-[9px]" : "px-2 py-0.5 text-[10px]"
              }`}
            >
              <span aria-hidden="true">•••</span>
            </button>
          </div>
        )}

        {!unsent && (
          <MessageReactions
            reactions={reactions}
            currentUserId={currentUserId}
            onToggle={onToggleReaction}
            compact
          />
        )}
      </div>
      {messagingActionsOverlay}
    </div>
  );
}
