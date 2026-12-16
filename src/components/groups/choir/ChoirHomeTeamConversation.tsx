"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import type { ChoirHomeChatContext } from "@/lib/choir-dashboard-types";
import { useGroupChatChannel } from "@/hooks/useGroupChatChannel";
import {
  formatBubbleTime,
  messageGroupMeta,
  senderAccentColor,
} from "@/lib/chat-ui-utils";

const HOME_MESSAGE_LIMIT = 3;
/** Compact Team Connect preview — full chat lives on Connect tab. */
const MESSAGE_AREA_MAX_HEIGHT_PX = 120;

type ChoirHomeTeamConversationProps = {
  chatContext: ChoirHomeChatContext;
  fullConversationHref: string;
  unreadCount: number;
};

export function ChoirHomeTeamConversation({
  chatContext,
  fullConversationHref,
  unreadCount,
}: ChoirHomeTeamConversationProps) {
  const { groupId, userId } = chatContext;

  const channel = useGroupChatChannel({
    groupId,
    initialLimit: HOME_MESSAGE_LIMIT,
    markReadOnFetch: false,
    pollIntervalMs: 8000,
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || channel.loading || document.querySelector('dialog[aria-label="Shared picture"][open]')) return;
    el.scrollTop = el.scrollHeight;
  }, [channel.messages.at(-1)?.id, channel.loading]);

  if (channel.permissionDenied) {
    return (
      <section className="choir-home-chat-card choir-card" aria-labelledby="choir-home-chat-heading">
        <h2 id="choir-home-chat-heading" className="choir-section-heading text-base">
          Team Connect
        </h2>
        <p className="mt-3 text-sm text-[var(--choir-muted)]">{channel.status}</p>
      </section>
    );
  }

  const previewMessages = channel.messages.slice(-HOME_MESSAGE_LIMIT);

  return (
    <section
      className="choir-home-chat-card choir-card overflow-hidden worship-team-connect-preview"
      aria-labelledby="choir-home-chat-heading"
      data-worship-connect-preview="compact"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--choir-border)] px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="choir-home-chat-heading" className="choir-section-heading text-base">
              Team Connect
            </h2>
            {unreadCount > 0 ? (
              <span className="choir-home-chat-unread" aria-label={`${unreadCount} unread messages`}>
                {unreadCount}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-[var(--choir-muted)]">Recent team messages</p>
        </div>
        <Link
          href={fullConversationHref}
          onClick={() => void channel.markRead()}
          className="shrink-0 text-xs font-bold text-[var(--choir-gold-dark)] underline-offset-2 hover:underline"
        >
          Open Connect
        </Link>
      </div>

      {channel.status ? (
        <p className="border-b border-[var(--choir-border)] bg-[var(--choir-surface-soft)] px-4 py-2 text-xs text-red-700">
          {channel.status}
        </p>
      ) : null}

      <div
        ref={scrollRef}
        className="choir-home-chat-messages px-2 py-2"
        style={{ maxHeight: MESSAGE_AREA_MAX_HEIGHT_PX }}
        aria-live="polite"
        aria-busy={channel.loading}
      >
        {channel.loading ? (
          <p className="px-2 py-4 text-center text-sm text-[var(--choir-muted)]">Loading…</p>
        ) : previewMessages.length === 0 ? (
          <p className="px-2 py-4 text-center text-sm text-[var(--choir-muted)]">
            No messages yet. Open Connect to start the conversation.
          </p>
        ) : (
          previewMessages.map((message, index) => {
            const mine = message.senderId === userId;
            const group = messageGroupMeta(previewMessages, index);

            return (
              <div key={message.id} className={group.isFirst ? "pt-1" : "pt-0.5"}>
                <ChatMessageBubble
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
                  onToggleReaction={() => undefined}
                  onStartReply={() => undefined}
                  attachmentUrl={message.attachmentUrl}
                  attachmentType={message.attachmentType}
                  attachmentName={message.attachmentName}
                  editedAt={message.editedAt}
                  deletedAt={message.deletedAt}
                  seenCount={message.seenCount}
                  showSeenCount={false}
                  showMeta={group.showMeta}
                  density="compact"
                  canEdit={false}
                  canDelete={false}
                  canReport={false}
                  canBlock={false}
                  groupId={groupId}
                />
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-[var(--choir-border)] px-4 py-2.5 text-center">
        <Link
          href={fullConversationHref}
          onClick={() => void channel.markRead()}
          className="text-xs font-bold text-[var(--choir-gold-dark)]"
        >
          Full conversation in Connect →
        </Link>
      </div>
    </section>
  );
}
