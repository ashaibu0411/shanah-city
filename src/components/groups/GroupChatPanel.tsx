"use client";

import { deleteChatMessage } from "@/lib/chat-message-mutation-client";
import { uploadChatAttachment } from "@/lib/chat-attachment-client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChatComposer, type PendingAttachment } from "@/components/chat/ChatComposer";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { ChatParticipantsSheet } from "@/components/chat/ChatParticipantsSheet";
import { groupsPremium } from "@/components/groups/groups-premium";
import type { ChatParticipantEntry } from "@/lib/chat-participants-utils";
import { privateMessageHref } from "@/lib/chat-participants-utils";
import type { UserBlock } from "@/lib/block-types";
import type { GroupCategory, GroupChatMessage } from "@/lib/group-types";
import type { ChatReplyDraft } from "@/lib/chat-reply-types";
import { mergeChatMessagesById, type ChatTypingUser } from "@/lib/chat-utils";
import {
  chatDateSeparatorLabel,
  formatBubbleTime,
  messageGroupMeta,
  senderAccentColor,
  shouldShowDateSeparator,
} from "@/lib/chat-ui-utils";
import { getGroupArtwork } from "@/lib/group-artwork";
import { chatPremium } from "@/components/chat/chat-premium";
import { ChatThreadHeader } from "@/components/chat/ChatThreadHeader";
import { type ChatGroupSubnavTab } from "@/components/chat/ChatGroupSubnav";
import { useMessagingViewport } from "@/lib/use-messaging-viewport";
import { useAppShell } from "@/components/app/AppShellContext";
import {
  ChatGroupEventsPanel,
  ChatGroupFilesPanel,
  ChatGroupMembersPanel,
} from "@/components/chat/ChatGroupTabPanels";
import { messagingUi } from "@/lib/messaging-ui";
import { ChatPrivacySheet } from "@/components/chat/ChatPrivacySheet";
import {
  disappearingBannerText,
  type ChatDisappearingSeconds,
} from "@/lib/chat-disappearing";
import { ChatHistorySearch } from "@/components/chat/ChatHistorySearch";
import { notifyNotificationsChanged } from "@/lib/use-notifications";

function typingLabel(users: ChatTypingUser[]) {
  if (users.length === 0) return "";
  if (users.length === 1) return `${users[0].userName} is typing…`;
  if (users.length === 2) return `${users[0].userName} and ${users[1].userName} are typing…`;
  return `${users[0].userName} and ${users.length - 1} others are typing…`;
}

function BackIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
      <path
        fill="currentColor"
        d="M11.78 4.22a.75.75 0 0 1 0 1.06L8.06 9l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
      />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
      <path
        fill="currentColor"
        d="M10 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm0 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm0 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"
      />
    </svg>
  );
}

type GroupChatPanelProps = {
  worshipConnect?: boolean;
  groupId: string;
  groupName: string;
  groupCategory: GroupCategory;
  groupIconUrl?: string;
  groupUpdatedAt?: string;
  userId: string;
  memberCount: number;
  participants: ChatParticipantEntry[];
  onBack?: () => void;
  openingUnread?: number;
};

export function GroupChatPanel({
  worshipConnect = false,
  groupId,
  groupName,
  groupCategory,
  groupIconUrl,
  groupUpdatedAt,
  userId,
  memberCount,
  participants,
  onBack,
  openingUnread,
}: GroupChatPanelProps) {
  const router = useRouter();
  const { isMobileApp } = useAppShell();
  const frameRef = useRef<HTMLDivElement>(null);
  const [standaloneConversation, setStandaloneConversation] = useState(false);
  useLayoutEffect(() => {
    setStandaloneConversation(isMobileApp && !frameRef.current?.closest(".messages-hub-root"));
  }, [isMobileApp]);
  useMessagingViewport(frameRef, standaloneConversation);
  const [messages, setMessages] = useState<GroupChatMessage[]>([]);
  // Collapse repeated, identical choir approval notifications in the view only.
  // Keep the underlying chat records untouched for audit/history and preserve any
  // notification with replies or reactions.
  const displayMessages = useMemo(() => {
    const recent = new Map<string, number>();
    return messages.filter((message) => {
      if (!message.content.startsWith("🕊️ Approved time away:") || message.deletedAt ||
          message.reply || (message.reactions?.length ?? 0) > 0) return true;
      const canonical = message.content
        .replace(/\s*💬 This update is in Shanah Worship group chat so nothing is missed\.\s*$/u, "")
        .trim();
      const when = Date.parse(message.createdAt);
      const previous = recent.get(canonical);
      if (Number.isFinite(when)) recent.set(canonical, when);
      return previous == null || !Number.isFinite(when) || when - previous > 15 * 60 * 1000;
    });
  }, [messages]);

  const [typingUsers, setTypingUsers] = useState<ChatTypingUser[]>([]);
  const [blocks, setBlocks] = useState<UserBlock[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [reportTarget, setReportTarget] = useState<GroupChatMessage | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const unreadStart = useRef<string | undefined>(undefined);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showPrivacySheet, setShowPrivacySheet] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [disappearingSeconds, setDisappearingSeconds] = useState(0);
  const [replyDraft, setReplyDraft] = useState<ChatReplyDraft | null>(null);
  const [activeTab, setActiveTab] = useState<ChatGroupSubnavTab>("chat");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const sendingRef = useRef(false);
  const messageRequest = useRef(0);
  /** When false, the member is reading older messages — do not jump to the latest on poll/updates. */
  const stickToBottomRef = useRef(true);

  const SCROLL_STICK_THRESHOLD_PX = 120;

  function readStickToBottom() {
    const el = scrollContainerRef.current;
    if (!el) return true;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    return distanceFromBottom <= SCROLL_STICK_THRESHOLD_PX;
  }

  function syncStickToBottomFromScroll() {
    stickToBottomRef.current = readStickToBottom();
  }

  function scrollMessagesToBottom(behavior: ScrollBehavior = "smooth") {
    const el = scrollContainerRef.current;
    if (!el) {
      bottomRef.current?.scrollIntoView({ behavior });
      return;
    }
    el.scrollTo({ top: el.scrollHeight, behavior });
  }
  const mentionMembers = useMemo(
    () =>
      participants
        .filter((participant) => participant.id !== userId)
        .map((participant) => ({ id: participant.id, name: participant.name })),
    [participants, userId],
  );
  const artworkUrl = getGroupArtwork(
    {
      id: groupId,
      name: groupName,
      category: groupCategory,
      iconUrl: groupIconUrl,
      updatedAt: groupUpdatedAt,
    },
    "square",
  );

  async function loadBlocks() {
    const response = await fetch("/api/messages/block");
    const data = await response.json();
    if (response.ok) {
      setBlocks(data.blocks ?? []);
    }
  }

  async function loadMessages(options?: { after?: string; quiet?: boolean }) {
    if (!options?.quiet) setLoading(true);
    const params = new URLSearchParams({ groupId });
    if (options?.after) params.set("after", options.after);
    const request = ++messageRequest.current;
    const response = await fetch(`/api/groups/chat?${params.toString()}`);
    const data = await response.json();
    if (request !== messageRequest.current) return;
    if (!options?.quiet) setLoading(false);

    if (!response.ok) {
      setStatus(data.error ?? "Could not load group chat.");
      return;
    }

    if (!options?.quiet && openingUnread) {
      unreadStart.current = (data.messages as GroupChatMessage[]).filter((message) => message.senderId !== userId).at(-openingUnread)?.id;
    }
    setTypingUsers(data.typingUsers ?? []);
    setDisappearingSeconds(data.disappearingSeconds ?? 0);
    setMessages((current) => {
      const incoming = (data.messages ?? []) as GroupChatMessage[];
      if (options?.after && current.length > 0) {
        return mergeChatMessagesById(current, incoming);
      }
      return incoming;
    });
    if (!options?.quiet) setStatus("");
    notifyNotificationsChanged();
  }

  useEffect(() => {
    stickToBottomRef.current = true;
    void loadMessages().catch(() => {
      setLoading(false);
      setStatus("Could not load group chat.");
    });
    void loadBlocks().catch(() => {});
    return () => { messageRequest.current += 1; };
  }, [groupId]);

  useEffect(() => {
    if (!stickToBottomRef.current || document.querySelector('dialog[aria-label="Shared picture"][open]')) return;
    scrollMessagesToBottom(loading ? "auto" : "smooth");
  }, [messages, typingUsers, loading]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!sendingRef.current && document.visibilityState === "visible") void loadMessages({ quiet: true }).catch(() => {});
    }, 5000);
    return () => window.clearInterval(timer);
  }, [groupId]);

  async function uploadAttachment(file: File): Promise<PendingAttachment | null> {
    setAttachmentBusy(true);
    setStatus("");
    try {
      return await uploadChatAttachment(file, { groupId });
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not upload the attachment. Please try again.");
      return null;
    } finally {
      setAttachmentBusy(false);
    }
  }

  async function sendMessage(attachment?: PendingAttachment) {
    if (sendingRef.current || busy) return false;
    if (!draft.trim() && !attachment) return false;
    sendingRef.current = true;
    messageRequest.current += 1;
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/groups/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          content: draft.trim(),
          attachmentUrl: attachment?.attachmentUrl,
          attachmentType: attachment?.attachmentType,
          attachmentName: attachment?.attachmentName,
          replyToMessageId: replyDraft?.messageId,
          replyExcerpt: replyDraft?.excerpt,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setStatus(data.error ?? "Could not send message.");
        return false;
      }

      setDraft("");
      setReplyDraft(null);
      stickToBottomRef.current = true;
      setMessages((current) => mergeChatMessagesById(current, [data.message]));
      notifyNotificationsChanged();
      return true;
    } catch {
      setStatus("Send could not be confirmed. Check the conversation before retrying.");
      return false;
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  }

  const sendTyping = useCallback((isTyping: boolean) => {
    void fetch("/api/groups/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "typing", groupId, isTyping }),
    }).catch(() => {});
  }, [groupId]);

  async function toggleReaction(messageId: string, emoji: string) {
    const response = await fetch("/api/groups/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "react", groupId, messageId, emoji }),
    });
    const data = await response.json();
    if (response.ok) {
      setMessages((current) =>
        current.map((message) => (message.id === messageId ? data.message : message)),
      );
    }
  }

  async function editMessage(messageId: string, content: string) {
    const response = await fetch("/api/groups/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "edit", groupId, messageId, content }),
    });
    const data = await response.json();
    if (!response.ok) {
      setStatus(data.error ?? "Could not edit message.");
      return;
    }
    setMessages((current) =>
      current.map((message) => (message.id === messageId ? data.message : message)),
    );
  }

  async function deleteMessage(messageId: string, forMe: boolean) {
    const data = await deleteChatMessage({ groupId }, messageId, forMe);
    setMessages((current) => forMe
      ? current.filter((message) => message.id !== messageId)
      : current.map((message) => message.id === messageId ? data.message : message));
  }

  async function applyDisappearing(seconds: ChatDisappearingSeconds) {
    setPrivacyBusy(true);
    setStatus("");
    const response = await fetch("/api/groups/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setDisappearing", groupId, disappearingSeconds: seconds }),
    });
    const data = await response.json();
    setPrivacyBusy(false);
    if (!response.ok) {
      setStatus(data.error ?? "Could not update timer.");
      return;
    }
    setDisappearingSeconds(data.disappearingSeconds ?? seconds);
  }

  async function clearGroupChatHistory() {
    setPrivacyBusy(true);
    setStatus("");
    const response = await fetch("/api/groups/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clearChat", groupId }),
    });
    const data = await response.json();
    setPrivacyBusy(false);
    if (!response.ok) {
      setStatus(data.error ?? "Could not clear chat.");
      return;
    }
    setMessages([]);
    setReplyDraft(null);
  }

  async function blockMember(target: GroupChatMessage) {
    if (
      !window.confirm(
        `Block ${target.senderName}? Their group messages will be hidden and they cannot message you privately.`,
      )
    ) {
      return;
    }

    const response = await fetch("/api/messages/block", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "block",
        userId: target.senderId,
        userName: target.senderName,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setStatus(data.error ?? "Could not block member.");
      return;
    }
    setBlocks(
      data.block
        ? [...blocks.filter((b) => b.blockedUserId !== target.senderId), data.block]
        : blocks,
    );
    setStatus(`${target.senderName} has been blocked.`);
    await loadMessages({ quiet: true });
  }

  async function submitReport() {
    if (!reportTarget) return;
    setBusy(true);
    const response = await fetch("/api/messages/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: reportTarget.senderId,
        userName: reportTarget.senderName,
        groupId,
        messageId: reportTarget.id,
        reason: reportReason.trim(),
        alsoBlock: true,
      }),
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok) {
      setStatus(data.error ?? "Could not submit report.");
      return;
    }

    setReportTarget(null);
    setReportReason("");
    setStatus(`Report sent. ${reportTarget.senderName} has been blocked.`);
    await loadBlocks();
    await loadMessages({ quiet: true });
  }

  const blockedIds = new Set(blocks.map((block) => block.blockedUserId));
  const typingText = typingLabel(typingUsers);
  const subtitle = typingText || `${memberCount} participant${memberCount === 1 ? "" : "s"}`;
  const isLeader = participants.some((entry) => entry.id === userId && entry.isLeader);

  return (
    <div
      ref={frameRef}
      data-worship-connect={worshipConnect || undefined}
      data-no-pull-refresh
      data-messaging-frame={standaloneConversation || undefined}
      className={`${messagingUi.shell} messaging-conversation ${groupsPremium.chatPanel} flex min-h-0 flex-1 flex-col overflow-hidden`}
    >
      <ChatThreadHeader
        title={worshipConnect ? "Shanah Worship" : groupName}
        subtitle={subtitle}
        onBack={onBack}
        onAvatarClick={() => setShowParticipants(true)}
        avatar={
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={artworkUrl} alt="" className="h-full w-full object-cover" />
          </>
        }
        menu={
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMenu((value) => !value)}
              className={messagingUi.threadHeaderAction}
              aria-label="Group chat options"
            >
              <MenuIcon />
            </button>
            {showMenu ? (
              <div className={`${groupsPremium.chatMenu} right-0 top-full mt-1`}>
                {openingUnread !== undefined ? <button type="button" className={groupsPremium.chatMenuItem} onClick={() => {
                  setShowMenu(false);
                  setActiveTab("chat");
                  setShowSearch(true);
                }}>Search conversation</button> : null}
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setShowPrivacySheet(true);
                  }}
                  className={groupsPremium.chatMenuItem}
                >
                  Chat settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setActiveTab("files");
                  }}
                  className={groupsPremium.chatMenuItem}
                >
                  Files
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setActiveTab("events");
                  }}
                  className={groupsPremium.chatMenuItem}
                >
                  Events
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setActiveTab("members");
                  }}
                  className={groupsPremium.chatMenuItem}
                >
                  Members
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setShowParticipants(true);
                  }}
                  className={groupsPremium.chatMenuItem}
                >
                  View participants
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setReportTarget(null);
                    setReportReason("");
                    setStatus("Long-press a message for report, block, or delete.");
                  }}
                  className={groupsPremium.chatMenuItem}
                >
                  Safety tips
                </button>
              </div>
            ) : null}
          </div>
        }
      />
      {activeTab !== "chat" ? (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--messaging-line,#ded9cf)] px-4 py-2">
          <p className="text-sm font-semibold capitalize text-[var(--messaging-ink,#1c1917)]">{activeTab}</p>
          <button type="button" className="min-h-11 px-2 text-sm font-semibold text-[var(--messaging-green,#365e48)]" onClick={() => setActiveTab("chat")}>
            Back to chat
          </button>
        </div>
      ) : null}
      {showSearch && activeTab === "chat" ? <ChatHistorySearch messages={displayMessages} onClose={() => setShowSearch(false)} /> : null}

      <div className={messagingUi.threadBody}>
      {activeTab === "chat" && reportTarget ? (
        <div className="shrink-0 border-b border-red-100 bg-red-50/90 px-4 py-3">
          <p className="text-sm font-semibold text-red-900">Report {reportTarget.senderName}</p>
          <textarea
            value={reportReason}
            onChange={(event) => setReportReason(event.target.value)}
            rows={2}
            placeholder="Describe what happened (required)..."
            className="mt-2 w-full rounded-2xl border border-red-200 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              disabled={busy || reportReason.trim().length < 8}
              onClick={submitReport}
              className="rounded-full bg-red-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Send report & block
            </button>
            <button
              type="button"
              onClick={() => {
                setReportTarget(null);
                setReportReason("");
              }}
              className="text-sm font-semibold text-night-600"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {activeTab === "chat" && status ? (
        <div className={`${groupsPremium.chatStatusBanner} shrink-0`}>{status}</div>
      ) : null}

      {activeTab === "chat" && disappearingBannerText(disappearingSeconds) ? (
        <p className="messages-hub-system-notice shrink-0 border-b border-black/5 px-4 py-3 dark:border-white/10">
          {disappearingBannerText(disappearingSeconds)}
        </p>
      ) : null}

      {activeTab === "files" ? (
        <div className={messagingUi.messageScroll}>
          <ChatGroupFilesPanel groupId={groupId} isLeader={isLeader} />
        </div>
      ) : null}

      {activeTab === "events" ? (
        <div className={messagingUi.messageScroll}>
          <ChatGroupEventsPanel groupId={groupId} />
        </div>
      ) : null}

      {activeTab === "members" ? (
        <div className={messagingUi.messageScroll}>
          <ChatGroupMembersPanel participants={participants} currentUserId={userId} />
        </div>
      ) : null}

      {activeTab === "chat" ? (
      <div
        ref={scrollContainerRef}
        className={messagingUi.messageScroll}
        onScroll={syncStickToBottomFromScroll}
      >
        <div className="messaging-history-stack">
        {loading ? (
          <p className="px-4 py-8 text-center text-sm text-night-500">Loading messages…</p>
        ) : displayMessages.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
            <div className={chatPremium.emptyCard}>
              <span className={`${groupsPremium.iconTile} mx-auto h-16 w-16 rounded-2xl`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artworkUrl} alt="" className={groupsPremium.iconTileImage} />
              </span>
              <p className={`${groupsPremium.cardTitle} mt-4`}>{groupName}</p>
              <p className={`${groupsPremium.cardMeta} mt-2`}>
                Messages are visible to group members. Say hello to start the conversation.
              </p>
            </div>
          </div>
        ) : (
          displayMessages.map((message, index) => {
            const mine = message.senderId === userId;
            const group = messageGroupMeta(displayMessages, index);
            const previous = displayMessages[index - 1];
            const showDate = shouldShowDateSeparator(previous?.createdAt, message.createdAt);

            return (
              <div key={message.id}>
                {showDate ? (
                  <div className="my-1 flex justify-center px-4">
                    <span className="messages-hub-date-stamp">
                      {chatDateSeparatorLabel(message.createdAt)}
                    </span>
                  </div>
                ) : null}
                {message.id === unreadStart.current ? <p className="messaging-unread-divider">Unread messages</p> : null}
                <div className={group.isFirst ? "pt-1" : "pt-0.5"}>
                  <ChatMessageBubble
                    worshipConnect={worshipConnect}
                    messageId={message.id}
                    messageSenderId={message.senderId}
                    messageSenderName={message.senderName}
                    mine={mine}
                    senderName={!mine && group.isFirst ? message.senderName : undefined}
                    senderAccent={senderAccentColor(message.senderName)}
                    content={message.content}
                    createdAtLabel={formatBubbleTime(message.createdAt)}
                    reactions={message.reactions}
                    reply={message.reply}
                    currentUserId={userId}
                    onToggleReaction={(emoji) => toggleReaction(message.id, emoji)}
                    onStartReply={setReplyDraft}
                    attachmentUrl={message.attachmentUrl}
                    attachmentType={message.attachmentType}
                    attachmentName={message.attachmentName}
                    editedAt={message.editedAt}
                    deletedAt={message.deletedAt}
                    seenCount={message.seenCount}
                    showSeenCount={mine && group.isLast}
                    showMeta={group.showMeta}
                    density="messaging"
                    canEdit={message.senderId === userId}
                    canDelete={message.senderId === userId}
                    canReport={message.senderId !== userId}
                    canBlock={message.senderId !== userId}
                    isBlocked={blockedIds.has(message.senderId)}
                    onEdit={(content) => editMessage(message.id, content)}
                    onDelete={(forMe) => deleteMessage(message.id, forMe)}
                    onReport={() => setReportTarget(message)}
                    onBlock={() => blockMember(message)}
                    canMessagePrivately={!mine && message.senderId !== userId}
                    groupId={groupId}
                    onMessagePrivately={() =>
                      router.push(privateMessageHref(message.senderId, message.senderName))
                    }
                  />
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
        </div>
      </div>
      ) : null}

      {activeTab === "chat" ? (
      <div className={messagingUi.composerBar}>
        <ChatComposer
          value={draft}
          onChange={setDraft}
          onSend={sendMessage}
          busy={busy}
          placeholder={
            replyDraft
              ? "Write a reply…"
              : disappearingSeconds > 0
                ? "Disappearing message…"
                : "Message"
          }
          onTyping={sendTyping}
          onPickAttachment={uploadAttachment}
          attachmentBusy={attachmentBusy}
          density="messaging"
          vanishMode={disappearingSeconds > 0}
          replyDraft={replyDraft}
          onClearReply={() => setReplyDraft(null)}
          mentionMembers={mentionMembers}
          mentionAllowAll
        />
      </div>
      ) : null}
      </div>

      <ChatParticipantsSheet
        open={showParticipants}
        onClose={() => setShowParticipants(false)}
        title={groupName}
        participants={participants}
        currentUserId={userId}
      />

      <ChatPrivacySheet
        open={showPrivacySheet}
        onClose={() => setShowPrivacySheet(false)}
        title={groupName}
        disappearingSeconds={disappearingSeconds}
        onSetDisappearing={applyDisappearing}
        onClearChat={clearGroupChatHistory}
        busy={privacyBusy}
      />
    </div>
  );
}
