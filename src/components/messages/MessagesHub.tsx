"use client";

import { deleteChatMessage } from "@/lib/chat-message-mutation-client";
import { uploadChatAttachment } from "@/lib/chat-attachment-client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useOnAppRefresh } from "@/hooks/useOnAppRefresh";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAppShell } from "@/components/app/AppShellContext";
import { getCampus } from "@/lib/site";
import type { UserBlock, MessageReport } from "@/lib/block-types";
import type { DirectMessage, MemberDirectoryEntry } from "@/lib/member-types";
import type { ChatReplyDraft } from "@/lib/chat-reply-types";
import { Button } from "@/components/ui";
import { ChatComposer, type PendingAttachment } from "@/components/chat/ChatComposer";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import type { ChatTypingUser } from "@/lib/chat-utils";
import {
  chatDateSeparatorLabel,
  chatInitials,
  formatBubbleTime,
  messageGroupMeta,
  shouldShowDateSeparator,
} from "@/lib/chat-ui-utils";
import { mergeChatMessagesById } from "@/lib/chat-utils";
import { ChatHistorySearch } from "@/components/chat/ChatHistorySearch";
import { MessagingRail } from "./MessagingRail";
import { notifyNotificationsChanged, useNotifications } from "@/lib/use-notifications";
import { chatPremium } from "@/components/chat/chat-premium";
import { ChatPrivacySheet } from "@/components/chat/ChatPrivacySheet";
import {
  disappearingBannerText,
  type ChatDisappearingSeconds,
} from "@/lib/chat-disappearing";
import { GroupChatPanel } from "@/components/groups/GroupChatPanel";
import type { GroupCategory, GroupChatInboxEntry, GroupDetail } from "@/lib/group-types";
import { getGroupArtwork } from "@/lib/group-artwork";
import { groupsPremium } from "@/components/groups/groups-premium";
import { ChatInboxChrome } from "@/components/chat/ChatInboxChrome";
import { ChatThreadHeader } from "@/components/chat/ChatThreadHeader";
import { messagingUi, type InboxFilter } from "@/lib/messaging-ui";

type ThreadSummary = {
  id: string;
  otherName: string;
  otherUserId?: string | null;
  isGroup?: boolean;
  lastMessage: string;
  lastMessageAt: string;
};

type InboxRow =
  | { kind: "direct"; sortAt: string; thread: ThreadSummary }
  | { kind: "group"; sortAt: string; chat: GroupChatInboxEntry };

function groupInboxKey(groupId: string) {
  return `group:${groupId}`;
}

function initials(name: string) {
  return chatInitials(name);
}

function formatInboxTime(iso: string) {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 86_400_000) {
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  if (diffMs < 604_800_000) {
    return date.toLocaleDateString(undefined, { weekday: "short" });
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDetailTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function GroupInboxAvatar({
  name,
  groupId,
  category,
  iconUrl,
  updatedAt,
}: {
  name: string;
  groupId: string;
  category: GroupCategory;
  iconUrl?: string;
  updatedAt?: string;
}) {
  const artworkUrl = getGroupArtwork(
    { id: groupId, name, category, iconUrl, updatedAt },
    "square",
  );
  return (
    <span className={`${groupsPremium.iconTile} h-12 w-12 shrink-0 rounded-full`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={artworkUrl} alt="" className={groupsPremium.iconTileImage} />
    </span>
  );
}

function MemberAvatar({
  name,
  size = "md",
  ring = false,
  avatarUrl,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  ring?: boolean;
  avatarUrl?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "h-12 w-12 text-sm"
      : size === "lg"
        ? "h-28 w-28 text-3xl"
        : "h-14 w-14 text-base";
  return (
    <div
      className={`${sizeClass} messages-hub-avatar flex shrink-0 items-center justify-center rounded-full ${
        ring ? "ring-4 ring-white/90 dark:ring-[var(--color-bg-muted)]" : ""
      }`}
      aria-hidden
    >
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt="" />
      ) : initials(name)}
    </div>
  );
}

function DirectChatHeader({
  title,
  subtitle,
  onBack,
  showBack,
  avatarName,
  menu,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  showBack?: boolean;
  avatarName?: string;
  menu?: ReactNode;
}) {
  return (
    <header className={chatPremium.groupHeader}>
      <div className="relative flex items-center justify-center py-1">
        {showBack && onBack ? (
          <button
            type="button"
            onClick={onBack}
            className={`${chatPremium.headerIconButton} absolute left-0`}
            aria-label="Back to chats"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" aria-hidden>
              <path
                fill="currentColor"
                d="M11.78 4.22a.75.75 0 0 1 0 1.06L8.06 9l3.72 3.72a.75.75 0 1 1-1.06 1.06l-4.25-4.25a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z"
              />
            </svg>
          </button>
        ) : null}
        <div className="flex max-w-[72%] min-w-0 items-center gap-2.5 px-1">
          {avatarName ? (
            <span className={`${chatPremium.headerAvatarRing} shrink-0`}>
              <MemberAvatar name={avatarName} size="sm" />
            </span>
          ) : null}
          <div className="min-w-0 flex-1 text-left">
            <p className={chatPremium.headerTitle}>{title}</p>
            {subtitle ? <p className={chatPremium.headerSubtitle}>{subtitle}</p> : null}
          </div>
        </div>
        {menu ? <div className="absolute right-0 top-0">{menu}</div> : null}
      </div>
    </header>
  );
}

function parseUnreadByThread(
  items: Array<{ type?: string; href?: string; count?: number; groupId?: string }>,
) {
  const map: Record<string, number> = {};
  for (const item of items) {
    if (item.type === "direct_message" && item.href) {
      const match = item.href.match(/thread=([^&]+)/);
      if (match?.[1]) {
        map[decodeURIComponent(match[1])] = item.count ?? 1;
      }
      continue;
    }
    if (item.type === "group_chat" && item.groupId) {
      map[groupInboxKey(item.groupId)] = item.count ?? 1;
    }
  }
  return map;
}

export function MessagesHub() {
  const { user, loading, permissions } = useAuth();
  const { isMobileApp, setMessagesImmersive } = useAppShell();
  const router = useRouter();
  const { chatUnread } = useNotifications();
  const searchParams = useSearchParams();
  const threadFromUrl = searchParams.get("thread");
  const groupFromUrl = searchParams.get("group");
  const memberFromUrl = searchParams.get("member");
  const memberNameFromUrl = searchParams.get("name");
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [groupChats, setGroupChats] = useState<GroupChatInboxEntry[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [groupChatDetail, setGroupChatDetail] = useState<GroupDetail | null>(null);
  const [groupChatLoading, setGroupChatLoading] = useState(false);
  const [members, setMembers] = useState<MemberDirectoryEntry[]>([]);
  const [blocks, setBlocks] = useState<UserBlock[]>([]);
  const [reports, setReports] = useState<MessageReport[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [newRecipientIds, setNewRecipientIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [inboxSearch, setInboxSearch] = useState("");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("all");
  const [showNew, setShowNew] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [showSafety, setShowSafety] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [typingUsers, setTypingUsers] = useState<ChatTypingUser[]>([]);
  const [status, setStatus] = useState("");
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [showPrivacySheet, setShowPrivacySheet] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [disappearingSeconds, setDisappearingSeconds] = useState(0);
  const [replyDraft, setReplyDraft] = useState<ChatReplyDraft | null>(null);
  const unreadByThread = useMemo(() => parseUnreadByThread(chatUnread), [chatUnread]);
  const unreadSnapshot = useRef(unreadByThread);
  unreadSnapshot.current = unreadByThread;
  const [openingUnread, setOpeningUnread] = useState(0);
  const [threadLoading, setThreadLoading] = useState(false);
  const [historySearchOpen, setHistorySearchOpen] = useState(false);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const stickToBottom = useRef(true);
  const messageRequest = useRef(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const unreadBoundary = useRef<string | undefined>(undefined);
  const activeThreadIdRef = useRef<string | null>(null);
  const sendInFlightRef = useRef(false);

  const chatMentionMembers = useMemo(
    () => members.map((member) => ({ id: member.id, name: member.name })),
    [members],
  );

  const isStaff = permissions.canManageAdmin;

  const activeThread = useMemo(
    () => threads.find((thread) => thread.id === activeThreadId) ?? null,
    [threads, activeThreadId],
  );

  const activeOtherUserId = activeThread?.otherUserId ?? null;
  const memberAvatars = useMemo(() => new Map(members.map((member) => [member.id, member.avatarUrl])), [members]);
  const isActiveBlocked = useMemo(
    () => blocks.some((block) => block.blockedUserId === activeOtherUserId),
    [blocks, activeOtherUserId],
  );

  const selectedRecipients = useMemo(
    () =>
      newRecipientIds
        .map((id) => members.find((member) => member.id === id))
        .filter((member): member is MemberDirectoryEntry => Boolean(member)),
    [members, newRecipientIds],
  );

  const matchingMembers = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    if (query.length < 1) return [];

    return members
      .filter(
        (member) =>
          member.id !== user?.id &&
          !newRecipientIds.includes(member.id) &&
          member.name.toLowerCase().includes(query),
      )
      .slice(0, 8);
  }, [members, memberSearch, newRecipientIds, user?.id]);

  function addRecipient(member: MemberDirectoryEntry) {
    setNewRecipientIds((current) =>
      current.includes(member.id) ? current : [...current, member.id],
    );
    setMemberSearch("");
  }

  function removeRecipient(memberId: string) {
    setNewRecipientIds((current) => current.filter((id) => id !== memberId));
  }

  function clearRecipients() {
    setNewRecipientIds([]);
    setMemberSearch("");
  }

  async function loadBlocks() {
    const response = await fetch("/api/messages/block");
    const data = await response.json();
    if (response.ok) {
      setBlocks(data.blocks ?? []);
      if (data.reports) {
        setReports(data.reports);
      }
    }
  }

  const loadInbox = useCallback(async () => {
    const response = await fetch("/api/messages");
    const data = await response.json();
    if (!response.ok) {
      setStatus(data.error ?? "Could not load messages.");
      return;
    }
    setThreads(data.threads ?? []);
    setGroupChats(data.groupChats ?? []);
    setMembers(data.members ?? []);

  }, []);

  const refreshThread = useCallback(async (threadId: string, signal?: AbortSignal, quiet = false) => {
    const request = ++messageRequest.current;
    try {
      const response = await fetch(`/api/messages?threadId=${encodeURIComponent(threadId)}`, { signal });
      const data = await response.json();
      if (signal?.aborted || request !== messageRequest.current || activeThreadIdRef.current !== threadId) return;
      if (!response.ok) throw new Error(data.error ?? "Could not load conversation.");
      setMessages(data.messages ?? []);
      setTypingUsers(data.typingUsers ?? []);
      setDisappearingSeconds(data.thread?.disappearingSeconds ?? 0);
      notifyNotificationsChanged();
    } catch (error) {
      if (!quiet && !signal?.aborted && request === messageRequest.current) {
        setStatus(error instanceof Error ? error.message : "Could not load conversation.");
      }
    } finally {
      if (!signal?.aborted && request === messageRequest.current && activeThreadIdRef.current === threadId) {
        setThreadLoading(false);
      }
    }
  }, []);

  const newFromUrl = searchParams.get("new") === "1";
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    void loadInbox().catch(() => setStatus("Could not load messages."));
    void loadBlocks().catch(() => {});
    const refresh = () => {
      if (document.visibilityState === "visible") void loadInbox().catch(() => {});
    };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [userId, loadInbox]);

  useLayoutEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const groupId = threadFromUrl ? null : groupFromUrl;
    activeThreadIdRef.current = threadFromUrl;
    setActiveThreadId(threadFromUrl);
    setActiveGroupId(groupId);
    setGroupChatDetail(null);
    setMessages([]);
    unreadBoundary.current = undefined;
    setDraft("");
    setPendingText(null);
    setTypingUsers([]);
    setDisappearingSeconds(0);
    setReplyDraft(null);
    setShowReport(false);
    setShowChatMenu(false);
    setShowPrivacySheet(false);
    setHistorySearchOpen(false);
    setStatus("");
    stickToBottom.current = true;
    setShowNew(!threadFromUrl && !groupId && (newFromUrl || Boolean(memberFromUrl && memberFromUrl !== userId)));
    setNewRecipientIds(memberFromUrl && memberFromUrl !== userId ? [memberFromUrl] : []);
    setMemberSearch(memberNameFromUrl ?? "");
    if (threadFromUrl) {
      setOpeningUnread(unreadSnapshot.current[threadFromUrl] ?? 0);
      setThreadLoading(true);
      void refreshThread(threadFromUrl, signal);
      const timer = window.setInterval(() => {
        if (document.visibilityState === "visible" && !sendInFlightRef.current) void refreshThread(threadFromUrl, signal, true);
      }, 5000);
      return () => {
        controller.abort();
        window.clearInterval(timer);
      };
    }
    if (groupId) {
      setOpeningUnread(unreadSnapshot.current[groupInboxKey(groupId)] ?? 0);
      setGroupChatLoading(true);
      void (async () => {
        try {
          const response = await fetch(`/api/groups?id=${encodeURIComponent(groupId)}`, { signal });
          const data = await response.json();
          if (!response.ok || !data.group) throw new Error(data.error ?? "Could not open group chat.");
          if (!signal.aborted) setGroupChatDetail(data.group);
        } catch (error) {
          if (!signal.aborted) setStatus(error instanceof Error ? error.message : "Could not open group chat.");
        } finally {
          if (!signal.aborted) setGroupChatLoading(false);
        }
      })();
    }
    return () => controller.abort();
  }, [userId, threadFromUrl, groupFromUrl, memberFromUrl, memberNameFromUrl, newFromUrl, refreshThread]);

  useOnAppRefresh(() => {
    void loadInbox().catch(() => {});
    if (activeThreadIdRef.current) void refreshThread(activeThreadIdRef.current);
  });

  const showInbox = !activeThreadId && !activeGroupId && !showNew;
  const showChatPane = !showInbox;
  const immersive = isMobileApp && showChatPane;
  const rootRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    setMessagesImmersive(immersive);
    if (!immersive) return;
    document.body.dataset.messagesImmersive = "true";
    const viewport = window.visualViewport;
    const root = rootRef.current;
    function syncViewport() {
      if (!viewport || !root || viewport.scale !== 1) return;
      root.style.setProperty("--messaging-viewport-height", `${viewport.height}px`);
      root.style.setProperty("--messaging-viewport-top", `${viewport.offsetTop}px`);
      root.toggleAttribute("data-keyboard", window.innerHeight - viewport.height > 100);
    }
    syncViewport();
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    return () => {
      setMessagesImmersive(false);
      delete document.body.dataset.messagesImmersive;
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      root?.style.removeProperty("--messaging-viewport-height");
      root?.style.removeProperty("--messaging-viewport-top");
      root?.removeAttribute("data-keyboard");
    };
  }, [immersive, setMessagesImmersive]);

  const filteredInbox = useMemo(() => {
    const rows: InboxRow[] = [
      ...threads.map((thread) => ({
        kind: "direct" as const,
        sortAt: thread.lastMessageAt,
        thread,
      })),
      ...groupChats.map((chat) => ({
        kind: "group" as const,
        sortAt: chat.lastMessageAt,
        chat,
      })),
    ].sort((a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime());

    let filtered = rows;
    if (inboxFilter === "unread") {
      filtered = filtered.filter((row) => {
        if (row.kind === "direct") {
          return (unreadByThread[row.thread.id] ?? 0) > 0;
        }
        const unread =
          unreadByThread[groupInboxKey(row.chat.groupId)] ?? 0;
        return unread > 0;
      });
    } else if (inboxFilter === "groups") {
      filtered = filtered.filter((row) => row.kind === "group" || row.thread.isGroup);
    } else if (inboxFilter === "people") {
      filtered = filtered.filter((row) => row.kind === "direct");
    }

    const query = inboxSearch.trim().toLowerCase();
    if (!query) return filtered;
    return filtered.filter((row) => {
      if (row.kind === "direct") {
        return (
          row.thread.otherName.toLowerCase().includes(query) ||
          row.thread.lastMessage.toLowerCase().includes(query)
        );
      }
      return (
        row.chat.name.toLowerCase().includes(query) ||
        row.chat.lastMessage.toLowerCase().includes(query)
      );
    });
  }, [inboxSearch, inboxFilter, threads, groupChats, unreadByThread]);

  const totalInboxUnread = useMemo(() => {
    let total = 0;
    for (const thread of threads) {
      total += unreadByThread[thread.id] ?? 0;
    }
    for (const chat of groupChats) {
      total += unreadByThread[groupInboxKey(chat.groupId)] ?? 0;
    }
    return total;
  }, [threads, groupChats, unreadByThread]);

  const matchingDirectoryMembers = useMemo(() => {
    const query = inboxSearch.trim().toLowerCase();
    if (query.length < 2) return [];
    const inInbox = new Set<string>();
    for (const thread of threads) {
      if (thread.otherUserId) inInbox.add(thread.otherUserId);
    }
    return members
      .filter(
        (member) =>
          member.id !== user?.id &&
          !inInbox.has(member.id) &&
          member.name.toLowerCase().includes(query),
      )
      .slice(0, 6);
  }, [inboxSearch, members, threads, user?.id]);

  function startMessageWithMember(member: MemberDirectoryEntry) {
    setInboxSearch("");
    router.push(`/messages?member=${encodeURIComponent(member.id)}&name=${encodeURIComponent(member.name)}`, { scroll: false });
  }

  useLayoutEffect(() => {
    const scroller = messagesEndRef.current?.closest(".messaging-v2-message-scroll");
    if (scroller && stickToBottom.current && !document.querySelector('dialog[aria-label="Shared picture"][open]')) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, [activeThreadId, messages.at(-1)?.id, pendingText]);

  useLayoutEffect(() => {
    const history = messagesEndRef.current?.parentElement;
    const scroller = history?.parentElement;
    if (!history || !scroller) return;
    const observer = new ResizeObserver(() => {
      if (stickToBottom.current && !document.querySelector('dialog[aria-label="Shared picture"][open]')) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    });
    observer.observe(history);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [activeThreadId, activeThread?.id]);

  async function uploadAttachment(
    file: File,
    options?: { threadId?: string },
  ): Promise<PendingAttachment | null> {
    setAttachmentBusy(true);
    setStatus("");
    try {
      return await uploadChatAttachment(file, options ?? {});
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not upload the attachment. Please try again.");
      return null;
    } finally {
      setAttachmentBusy(false);
    }
  }

  async function blockMember(userId: string, userName: string) {
    if (!window.confirm(`Block ${userName}? They will not be able to message you.`)) {
      return;
    }

    setBusy(true);
    setStatus("");
    const response = await fetch("/api/messages/block", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "block",
        userId,
        userName,
        threadId: activeThreadId ?? undefined,
      }),
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok) {
      setStatus(data.error ?? "Could not block member.");
      return;
    }

    setBlocks(data.block ? [...blocks.filter((b) => b.blockedUserId !== userId), data.block] : blocks);
    setStatus(`${userName} has been blocked.`);
    await loadInbox();
    if (activeThreadId) {
      await refreshThread(activeThreadId);
    }
  }

  async function unblockMember(userId: string, userName: string) {
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/messages/block", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "unblock",
        userId,
        userName,
      }),
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok) {
      setStatus(data.error ?? "Could not unblock member.");
      return;
    }

    setBlocks(data.blocks ?? []);
    setStatus(`${userName} has been unblocked.`);
    await loadInbox();
  }

  async function submitReport() {
    if (!activeOtherUserId || !activeThread) return;

    setBusy(true);
    setStatus("");
    const response = await fetch("/api/messages/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: activeOtherUserId,
        userName: activeThread.otherName,
        threadId: activeThreadId ?? undefined,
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

    setShowReport(false);
    setReportReason("");
    setStatus(
      "Report sent to church leaders. This member has been blocked from messaging you.",
    );
    await loadBlocks();
    await loadInbox();
    if (activeThreadId) {
      await refreshThread(activeThreadId);
    }
  }

  async function sendMessage(attachment?: PendingAttachment) {
    if ((!draft.trim() && !attachment) || sendInFlightRef.current) return false;
    sendInFlightRef.current = true;

    const outgoingText = draft.trim();
    const sendLocation = window.location.search;
    const stillHere = () => window.location.search === sendLocation;
    messageRequest.current += 1;
    stickToBottom.current = true;
    setPendingText(outgoingText || attachment?.attachmentName || "Attachment");
    setBusy(true);
    setStatus("");

    const recipientNames: Record<string, string> = {};
    for (const member of selectedRecipients) {
      recipientNames[member.id] = member.name;
    }
    const savedReply = replyDraft;
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: outgoingText,
          threadId: activeThreadId ?? undefined,
          recipientIds:
            activeThreadId || newRecipientIds.length === 0
              ? undefined
              : newRecipientIds,
          recipientNames:
            activeThreadId || newRecipientIds.length === 0 ? undefined : recipientNames,
          recipientId:
            activeThreadId || newRecipientIds.length !== 1
              ? undefined
              : newRecipientIds[0],
          recipientName:
            activeThreadId || newRecipientIds.length !== 1
              ? undefined
              : selectedRecipients[0]?.name ?? "Member",
          attachmentUrl: attachment?.attachmentUrl,
          attachmentType: attachment?.attachmentType,
          attachmentName: attachment?.attachmentName,
          replyToMessageId: savedReply?.messageId,
          replyExcerpt: savedReply?.excerpt,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        if (stillHere()) setStatus(data.error ?? "Could not send message. Try sending again.");
        return false;
      }

      if (stillHere()) {
        setDraft("");
        setReplyDraft(null);
        if (activeThreadId && data.message) {
          setMessages((current) => mergeChatMessagesById(current, [data.message]));
        } else {
          router.replace(`/messages?thread=${encodeURIComponent(data.thread.id)}`, { scroll: false });
        }
      }
      notifyNotificationsChanged();
      void loadInbox().catch(() => {});
      return true;
    } catch {
      if (stillHere()) setStatus("Send could not be confirmed. Check the conversation before retrying.");
      if (activeThreadId && stillHere()) void refreshThread(activeThreadId, undefined, true);
      return false;
    } finally {
      setPendingText(null);
      setBusy(false);
      sendInFlightRef.current = false;
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    if (!activeThreadId) return;
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "react",
        threadId: activeThreadId,
        messageId,
        emoji,
      }),
    });
    const data = await response.json();
    if (response.ok) {
      setMessages((current) =>
        current.map((message) => (message.id === messageId ? data.message : message)),
      );
    }
  }

  const sendTyping = useCallback((isTyping: boolean) => {
    if (!activeThreadId) return;
    void fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "typing",
        threadId: activeThreadId,
        isTyping,
      }),
    }).catch(() => {});
  }, [activeThreadId]);

  async function editMessage(messageId: string, content: string) {
    if (!activeThreadId) return;
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "edit",
        threadId: activeThreadId,
        messageId,
        content,
      }),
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
    if (!activeThreadId) return;
    const data = await deleteChatMessage({ threadId: activeThreadId }, messageId, forMe);
    setMessages((current) => forMe
      ? current.filter((message) => message.id !== messageId)
      : current.map((message) => message.id === messageId ? data.message : message));
  }

  function typingLabel(users: ChatTypingUser[]) {
    if (users.length === 0) return "";
    if (users.length === 1) return `${users[0].userName} is typing…`;
    return `${users[0].userName} is typing…`;
  }

  async function applyDisappearing(seconds: ChatDisappearingSeconds) {
    if (!activeThreadId) return;
    setPrivacyBusy(true);
    setStatus("");
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "setDisappearing",
        threadId: activeThreadId,
        disappearingSeconds: seconds,
      }),
    });
    const data = await response.json();
    setPrivacyBusy(false);
    if (!response.ok) {
      setStatus(data.error ?? "Could not update timer.");
      return;
    }
    setDisappearingSeconds(data.disappearingSeconds ?? seconds);
  }

  async function clearActiveChat() {
    if (!activeThreadId) return;
    setPrivacyBusy(true);
    setStatus("");
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "clearChat", threadId: activeThreadId }),
    });
    const data = await response.json();
    setPrivacyBusy(false);
    if (!response.ok) {
      setStatus(data.error ?? "Could not clear chat.");
      return;
    }
    setMessages([]);
    setDisappearingSeconds(data.thread?.disappearingSeconds ?? disappearingSeconds);
    await loadInbox();
  }

  function closeChatView() {
    router.replace("/messages", { scroll: false });
  }

  function openNewMessage() {
    router.push("/messages?new=1", { scroll: false });
  }

  const unreadStartId = unreadBoundary.current ?? (openingUnread > 0 && user
    ? messages.filter((message) => message.senderId !== user.id).at(-openingUnread)?.id
    : undefined);
  useEffect(() => {
    unreadBoundary.current = unreadStartId;
  }, [unreadStartId]);
  const lastOutgoingId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].senderId === user?.id) return messages[i].id;
    }
  }, [messages, user?.id]);

  const statusTone =
    status.includes("blocked") ||
    status.includes("Report") ||
    status.includes("unblocked")
      ? "success"
      : status
        ? "error"
        : null;

  if (loading) {
    return (
      <div className="flex h-[calc(100dvh-5rem)] items-center justify-center rounded-2xl border border-night-900/8 bg-white dark:border-white/10 dark:bg-[var(--color-surface)]">
        <p className="text-sm text-night-500 dark:text-sand-400">Loading messages…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-night-900/8 bg-white px-6 py-10 text-center dark:border-white/10 dark:bg-[var(--color-surface)]">
        <h2 className="font-display text-xl font-semibold text-night-900 dark:text-sand-100">
          Sign in to message members
        </h2>
        <p className="mt-2 text-sm text-night-600 dark:text-sand-400">
          Connect privately with other Shanah City members after you create an account.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Button href="/sign-in">Sign in</Button>
          <Button href="/sign-up" variant="secondary">
            Create account
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-no-pull-refresh
      data-immersive={immersive || undefined}
      className={`${messagingUi.shell} messages-hub-root`}
    >
      <MessagingRail unread={totalInboxUnread} name={user.name} avatarUrl={user.avatarUrl} />
      <aside
        aria-label="Conversation directory"
        className={`${messagingUi.inboxPane} messages-hub-inbox min-h-0 min-w-0 shrink-0 flex-col ${
          showInbox ? "flex" : "hidden lg:flex"
        }`}
      >
        <ChatInboxChrome
          unreadCount={totalInboxUnread}
          search={inboxSearch}
          onSearchChange={setInboxSearch}
          filter={inboxFilter}
          onFilterChange={setInboxFilter}
          onNewMessage={openNewMessage}
          onToggleOptions={() => setShowSafety((value) => !value)}
          optionsOpen={showSafety}
        />

        {showSafety && (
          <div className="messaging-safety-panel">
            <h2 className="mb-1 text-sm font-semibold">Safety &amp; blocking</h2>
            <p className="text-xs">
              Block someone to stop messages. Report harassment for church leaders to review.
            </p>
            {blocks.length === 0 ? (
              <p className="mt-2 text-xs text-night-600">No blocked members.</p>
            ) : (
              <div className="mt-2 space-y-1.5">
                {blocks.map((block) => (
                  <div
                    key={block.id}
                    className="flex items-center justify-between rounded-xl bg-white px-3 py-2 dark:bg-[var(--color-surface)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-night-900">
                        {block.blockedUserName}
                      </p>
                      <p className="text-[10px] text-night-500">
                        Blocked {formatDetailTime(block.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => unblockMember(block.blockedUserId, block.blockedUserName)}
                      disabled={busy}
                      className="messages-hub-accent-text shrink-0 text-xs font-semibold"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
            {isStaff && reports.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-900">
                  Open reports ({reports.length})
                </p>
                <div className="mt-1.5 space-y-1.5">
                  {reports.slice(0, 5).map((report) => (
                    <div key={report.id} className="text-[11px] text-amber-950">
                      <p className="font-semibold">
                        {report.reportedUserName} · {report.reporterName}
                      </p>
                      <p className="opacity-80">{report.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          {filteredInbox.length === 0 && matchingDirectoryMembers.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <p className="text-sm font-medium text-night-900 dark:text-sand-100">
                {inboxSearch.trim() ? "No matching conversations" : "No messages yet"}
              </p>
              <p className="mt-1 text-xs text-night-500 dark:text-sand-400">
                {inboxSearch.trim()
                  ? "Try another name or start a new message."
                  : "Direct messages and group chats you participate in appear here."}
              </p>
              <button
                type="button"
                onClick={openNewMessage}
                className="messages-hub-accent-btn mt-4 rounded-full px-4 py-2 text-xs font-semibold shadow-sm"
              >
                New message
              </button>
            </div>
          ) : null}
          {filteredInbox.map((row) => {
              if (row.kind === "direct") {
                const thread = row.thread;
                const active = activeThreadId === thread.id;
                const unread = unreadByThread[thread.id] ?? 0;
                return (
                  <button
                    key={`direct-${thread.id}`}
                    type="button"
                    aria-current={active || undefined}
                    onClick={() => router.push(`/messages?thread=${encodeURIComponent(thread.id)}`, { scroll: false })}
                    className={active ? messagingUi.rowActive : messagingUi.row}
                  >
                    <MemberAvatar name={thread.otherName} size="sm" avatarUrl={memberAvatars.get(thread.otherUserId ?? "")} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-[15px] text-night-900 dark:text-sand-100 ${
                            unread > 0 ? "font-semibold" : "font-medium"
                          }`}
                        >
                          {thread.otherName}
                        </p>
                        <span
                          className={`shrink-0 text-xs ${
                            unread > 0
                              ? "font-semibold messaging-unread-time"
                              : "text-night-500 dark:text-sand-400"
                          }`}
                        >
                          {formatInboxTime(thread.lastMessageAt)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <p
                          className={`min-w-0 flex-1 truncate text-sm ${
                            unread > 0
                              ? "font-medium text-night-800 dark:text-sand-100"
                              : "font-normal text-night-500 dark:text-sand-400"
                          }`}
                        >
                          {thread.lastMessage}
                        </p>
                        {unread > 0 ? (
                          <span className={messagingUi.rowBadge}>{unread > 9 ? "9+" : unread}</span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              }

              const chat = row.chat;
              const active = activeGroupId === chat.groupId;
              const unread =
                unreadByThread[groupInboxKey(chat.groupId)] ?? 0;
              return (
                <button
                  key={`group-${chat.groupId}`}
                  type="button"
                  aria-current={active || undefined}
                  onClick={() => router.push(`/messages?group=${encodeURIComponent(chat.groupId)}`, { scroll: false })}
                  className={active ? messagingUi.rowActive : messagingUi.row}
                >
                  <GroupInboxAvatar
                    name={chat.name}
                    groupId={chat.groupId}
                    category={chat.category}
                    iconUrl={chat.iconUrl}
                    updatedAt={chat.updatedAt}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-[15px] text-night-900 dark:text-sand-100 ${
                          unread > 0 ? "font-semibold" : "font-medium"
                        }`}
                      >
                        {chat.name}
                      </p>
                      <span
                        className={`shrink-0 text-xs ${
                          unread > 0
                            ? "font-semibold messaging-unread-time"
                            : "text-night-500 dark:text-sand-400"
                        }`}
                      >
                        {formatInboxTime(chat.lastMessageAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p
                        className={`min-w-0 flex-1 truncate text-sm ${
                          unread > 0
                            ? "font-medium text-night-800 dark:text-sand-100"
                            : "font-normal text-night-500 dark:text-sand-400"
                        }`}
                      >
                        {chat.lastMessage}
                      </p>
                      {unread > 0 ? (
                        <span className={messagingUi.rowBadge}>
                          {unread > 9 ? "9+" : unread}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          {matchingDirectoryMembers.length > 0 ? (
            <div className="border-t border-[#E8E2DA] px-4 py-3 dark:border-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-night-500 dark:text-sand-400">
                People
              </p>
              <ul className="mt-2 space-y-1">
                {matchingDirectoryMembers.map((member) => (
                  <li key={member.id}>
                    <button
                      type="button"
                      onClick={() => startMessageWithMember(member)}
                      className="messages-hub-member-hit flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left"
                    >
                      <MemberAvatar name={member.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-night-900 dark:text-sand-100">
                          {member.name}
                        </p>
                        <p className="truncate text-xs text-night-500 dark:text-sand-400">
                          Start a conversation
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </aside>

      <section
        className={`${messagingUi.threadPane} messages-hub-chat-pane min-h-0 min-w-0 flex-1 flex-col overflow-hidden max-lg:max-w-full ${
          showChatPane
            ? "flex"
            : "hidden lg:flex"
        }`}
      >
        {showNew ? (
          <>
            <DirectChatHeader
              title="New chat"
              subtitle="Add one or more members for a group message"
              showBack={true}
              onBack={closeChatView}
            />

            <div className="messages-hub-chat-pane flex-1 overflow-y-auto px-4 py-3">
              <div className="relative">
                <label className="text-xs font-semibold uppercase tracking-wide text-night-500 dark:text-sand-400">
                  To:
                </label>
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(event) => setMemberSearch(event.target.value)}
                  placeholder="Search members…"
                  className="messages-hub-new-recipient-input mt-1 w-full border-b py-2 text-sm outline-none"
                />

                {selectedRecipients.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selectedRecipients.map((member) => (
                      <div
                        key={member.id}
                        className="messages-hub-recipient-chip flex items-center gap-2 rounded-full py-1 pl-1 pr-2"
                      >
                        <MemberAvatar name={member.name} size="sm" />
                        <span className="max-w-[8rem] truncate text-sm font-semibold">
                          {member.name.split(" ")[0]}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeRecipient(member.id)}
                          className="rounded-full px-1.5 text-xs font-bold opacity-70 hover:opacity-100"
                          aria-label={`Remove ${member.name}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={clearRecipients}
                      className="messages-hub-accent-text self-center text-xs font-semibold"
                    >
                      Clear all
                    </button>
                  </div>
                ) : null}

                {memberSearch.trim() && matchingMembers.length > 0 && (
                  <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-2xl border py-1 shadow-xl messages-hub-member-picker">
                    {matchingMembers.map((member) => {
                      const selected = newRecipientIds.includes(member.id);
                      return (
                      <li key={member.id}>
                        <button
                          type="button"
                          onClick={() => addRecipient(member)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-sand-50 dark:hover:bg-[var(--color-bg-muted)]"
                        >
                          <MemberAvatar name={member.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-night-900 dark:text-sand-100">
                              {member.name}
                            </p>
                            <p className="text-xs text-night-500 dark:text-sand-400">
                              {getCampus(member.campusId).city}
                              {selected ? " · added" : ""}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                    })}
                  </ul>
                )}

                {memberSearch.trim() && matchingMembers.length === 0 && (
                  <p className="mt-2 text-xs text-night-500 dark:text-sand-400">No members match that name.</p>
                )}
              </div>
            </div>

            <div className={chatPremium.composerBar}>
              <ChatComposer
                value={draft}
                onChange={setDraft}
                onSend={sendMessage}
                busy={busy}
                disabled={newRecipientIds.length === 0}
                placeholder="Message"
                sendLabel="Send"
                allowAttachment={false}
                density="messaging"
                mentionMembers={chatMentionMembers}
                mentionAllowAll={newRecipientIds.length > 1}
              />
            </div>
          </>
        ) : activeGroupId && user ? (
          !groupChatDetail ? (
            <div className="flex flex-1 items-center justify-center px-6">
              <div className="text-center">
                <p className="text-sm">{groupChatLoading ? "Loading group chat…" : status || "Group chat is unavailable."}</p>
                <button type="button" className="mt-3 text-sm underline" onClick={closeChatView}>Back to chats</button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <GroupChatPanel
                key={groupChatDetail.id}
                openingUnread={openingUnread}
                groupId={groupChatDetail.id}
                groupName={groupChatDetail.name}
                groupCategory={groupChatDetail.category}
                groupIconUrl={groupChatDetail.iconUrl}
                groupUpdatedAt={groupChatDetail.updatedAt}
                userId={user.id}
                memberCount={groupChatDetail.members.length}
                participants={groupChatDetail.members.map((member) => ({
                  id: member.id,
                  name: member.name,
                  isLeader: member.isAdmin || member.isAssistantLeader,
                  subtitle: member.isAdmin
                    ? "Leader"
                    : member.isAssistantLeader
                      ? "Assistant leader"
                      : undefined,
                }))}
                onBack={closeChatView}
              />
            </div>
          )
        ) : activeThread ? (
          <>
            <ChatThreadHeader
              title={activeThread.otherName}
              subtitle={
                typingLabel(typingUsers) ||
                (isActiveBlocked ? "Blocked" : activeThread.isGroup ? "Group message" : "Private message")
              }
              onBack={closeChatView}
              avatar={<MemberAvatar name={activeThread.otherName} size="sm" avatarUrl={memberAvatars.get(activeOtherUserId ?? "")} />}
              menu={
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowChatMenu((value) => !value)}
                    className={messagingUi.threadHeaderAction}
                    aria-label="Conversation options"
                  >
                    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
                      <path
                        fill="currentColor"
                        d="M10 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm0 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm0 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"
                      />
                    </svg>
                  </button>
                  {showChatMenu && (
                    <div className={chatPremium.overflowMenu}>
                      <button type="button" className={chatPremium.overflowMenuItem} onClick={() => {
                        setShowChatMenu(false);
                        setHistorySearchOpen(true);
                      }}>Search conversation</button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowChatMenu(false);
                          setShowPrivacySheet(true);
                        }}
                        disabled={busy || privacyBusy}
                        className={chatPremium.overflowMenuItem}
                      >
                        Chat settings
                      </button>
                      {activeOtherUserId ? (
                        !isActiveBlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatMenu(false);
                              blockMember(activeOtherUserId, activeThread.otherName);
                            }}
                            disabled={busy}
                            className={chatPremium.overflowMenuItem}
                          >
                            Block
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatMenu(false);
                              unblockMember(activeOtherUserId, activeThread.otherName);
                            }}
                            disabled={busy}
                            className={chatPremium.overflowMenuItem}
                          >
                            Unblock
                          </button>
                        )
                      ) : null}
                      {activeOtherUserId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setShowChatMenu(false);
                            setShowReport(true);
                          }}
                          disabled={busy}
                          className={`${chatPremium.overflowMenuItem} text-red-700 dark:text-red-300`}
                        >
                          Report
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              }
            />

            {historySearchOpen ? <ChatHistorySearch messages={messages} onClose={() => setHistorySearchOpen(false)} /> : null}
            <div className={`${messagingUi.threadBody} !flex !min-h-0 !flex-1 !flex-col !overflow-hidden`}>
            {showReport && (
              <div className="shrink-0 border-b border-red-100 bg-red-50/70 px-4 py-3">
                <p className="text-sm font-semibold text-red-900">Report harassment</p>
                <p className="mt-0.5 text-[11px] text-red-800/80">
                  Leaders will review this. The member will also be blocked.
                </p>
                <textarea
                  value={reportReason}
                  onChange={(event) => setReportReason(event.target.value)}
                  rows={2}
                  placeholder="What happened?"
                  className="mt-2 w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-sm outline-none"
                />
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={submitReport}
                    disabled={busy || reportReason.trim().length < 8}
                    className="rounded-full bg-red-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? "Sending…" : "Send report"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReport(false);
                      setReportReason("");
                    }}
                    className="text-xs font-semibold text-night-600"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {isActiveBlocked && (
              <div className="shrink-0 border-b border-red-100 bg-red-50 px-4 py-2 text-center text-xs text-red-800">
                You blocked this member. Unblock them to send messages again.
              </div>
            )}

            {disappearingBannerText(disappearingSeconds) ? (
              <p className="messages-hub-system-notice shrink-0 border-b border-black/5 px-4 py-3 dark:border-white/10">
                {disappearingBannerText(disappearingSeconds)}
              </p>
            ) : null}

            <div className={messagingUi.messageScroll} onScroll={(event) => {
              const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
              stickToBottom.current = scrollHeight - scrollTop - clientHeight < 80;
            }}>
              <div className="messaging-history-stack">
              {threadLoading ? <p className="p-5 text-center text-sm" role="status">Loading messages…</p> : messages.length === 0 ? (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 text-center">
                  <div className={chatPremium.emptyCard}>
                    <MemberAvatar name={activeThread.otherName} size="lg" ring />
                    <p className="mt-4 font-display text-base font-semibold tracking-tight text-night-950 dark:text-sand-50">
                      {activeThread.otherName}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-night-600 dark:text-sand-400">
                      Send a private message or photo. Say hi to start the conversation.
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((message, index) => {
                  const group = messageGroupMeta(messages, index);
                  const mine = message.senderId === user.id;
                  const previous = messages[index - 1];
                  const showDate = shouldShowDateSeparator(previous?.createdAt, message.createdAt);

                  return (
                    <div key={message.id}>
                      {showDate ? (
                        <div className="my-2 flex justify-center px-4">
                          <span className="messages-hub-date-stamp">
                            {chatDateSeparatorLabel(message.createdAt)}
                          </span>
                        </div>
                      ) : null}
                      {message.id === unreadStartId ? <p className="messaging-unread-divider">Unread messages</p> : null}
                      <div className={group.isFirst ? "pt-1.5" : "pt-0.5"}>
                        <ChatMessageBubble
                          messageId={message.id}
                          messageSenderId={message.senderId}
                          messageSenderName={message.senderName}
                          mine={mine}
                          senderName={activeThread.isGroup && !mine && group.isFirst ? message.senderName : undefined}
                          content={message.content}
                          createdAtLabel={formatBubbleTime(message.createdAt)}
                          createdAt={message.createdAt}
                          reactions={message.reactions}
                          reply={message.reply}
                          currentUserId={user.id}
                          onToggleReaction={(emoji) => toggleReaction(message.id, emoji)}
                          onStartReply={setReplyDraft}
                          attachmentUrl={message.attachmentUrl}
                          attachmentType={message.attachmentType}
                          attachmentName={message.attachmentName}
                          editedAt={message.editedAt}
                          deletedAt={message.deletedAt}
                          readAt={message.readAt}
                          showReadReceipt={!activeThread.isGroup && message.id === lastOutgoingId}
                          showMeta={group.showMeta || message.id === lastOutgoingId}
                          density="messaging"
                          canEdit={message.senderId === user.id}
                          canDelete={message.senderId === user.id}
                          canReport={!mine && Boolean(activeOtherUserId)}
                          canBlock={!mine && Boolean(activeOtherUserId) && !isActiveBlocked}
                          isBlocked={isActiveBlocked}
                          onEdit={(content) => editMessage(message.id, content)}
                          onDelete={(forMe) => deleteMessage(message.id, forMe)}
                          onReport={() => setShowReport(true)}
                          onBlock={() =>
                            activeOtherUserId
                              ? blockMember(activeOtherUserId, activeThread.otherName)
                              : undefined
                          }
                        />
                      </div>
                    </div>
                  );
                })
              )}
              {pendingText !== null ? (
                <div className="messaging-pending" role="status">
                  <p className="whitespace-pre-wrap break-words">{pendingText}</p>
                  <p className="text-right text-xs">Sending…</p>
                </div>
              ) : null}
              <div ref={messagesEndRef} />
              </div>
            </div>

            <div className={`${messagingUi.composerBar} !shrink-0`}>
              <ChatComposer
                value={draft}
                onChange={setDraft}
                key={activeThreadId}
                onSend={sendMessage}
                busy={busy}
                disabled={isActiveBlocked}
                placeholder={
                  isActiveBlocked
                    ? "Unblock to message…"
                    : replyDraft
                      ? "Write a reply…"
                      : disappearingSeconds > 0
                        ? "Disappearing message…"
                        : "Message"
                }
                onTyping={sendTyping}
                onPickAttachment={(file) =>
                  uploadAttachment(file, { threadId: activeThreadId ?? undefined })
                }
                attachmentBusy={attachmentBusy}
                density="messaging"
                vanishMode={disappearingSeconds > 0}
                replyDraft={replyDraft}
                onClearReply={() => setReplyDraft(null)}
                mentionMembers={chatMentionMembers}
              />
            </div>
            </div>
          </>
        ) : activeThreadId ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm">
            <p role="status">{status || "Loading conversation…"}</p>
            <button type="button" className="underline" onClick={closeChatView}>Back to chats</button>
          </div>
        ) : (
          <div className="messages-hub-empty flex flex-1 flex-col items-center justify-center px-8 text-center">
            <svg className="mb-4 h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M4 5h16v11H9l-5 4V5Z" strokeLinejoin="round" />
              <path d="M8 10h8M8 13h5" strokeLinecap="round" />
            </svg>
            <p className="text-xl font-semibold">Shanah City chats</p>
            <p className="mt-2 text-sm">Select a conversation or start a new chat.</p>
            <button
              type="button"
              onClick={openNewMessage}
              className="messages-hub-accent-btn mt-5 rounded-full px-5 py-2.5 text-sm font-semibold shadow-sm"
            >
              New chat
            </button>
          </div>
        )}

        {status && statusTone && (
          <div
            role="status"
            className={`border-t px-4 py-2 text-center text-xs ${
              statusTone === "success"
                ? "bg-emerald-50 text-emerald-800"
                : "bg-red-50 text-red-700"
            }`}
          >
            {status}
          </div>
        )}
      </section>

      <ChatPrivacySheet
        open={showPrivacySheet && Boolean(activeThread)}
        onClose={() => setShowPrivacySheet(false)}
        title={activeThread?.otherName ?? "Conversation"}
        disappearingSeconds={disappearingSeconds}
        onSetDisappearing={applyDisappearing}
        onClearChat={clearActiveChat}
        busy={privacyBusy}
      />
    </div>
  );
}
