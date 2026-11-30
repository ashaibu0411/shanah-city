import { getPublicDisplayName } from "@/lib/member-display-name";

export type ChatMessageReaction = {
  emoji: string;
  userId: string;
  userName: string;
};

export type ChatMessageExtras = {
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentName?: string;
  editedAt?: string;
  deletedAt?: string;
  readAt?: string;
  seenCount?: number;
};

export type ChatTypingUser = {
  userId: string;
  userName: string;
};

export const QUICK_CHAT_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🙏",
  "🎉",
  "👏",
  "😊",
  "🔥",
  "✅",
  "🙌",
  "😮",
  "💯",
] as const;

export function normalizeChatReactions(reactions: ChatMessageReaction[] | undefined) {
  return (reactions ?? []).filter((reaction) => reaction.emoji && reaction.userId);
}

/** Merge chat rows by id (incoming wins), ordered by createdAt. */
export function mergeChatMessagesById<T extends { id: string; createdAt: string }>(
  current: T[],
  incoming: T[],
): T[] {
  if (incoming.length === 0) return current;
  const byId = new Map<string, T>();
  for (const message of current) byId.set(message.id, message);
  for (const message of incoming) byId.set(message.id, message);
  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export function toggleChatReaction(
  reactions: ChatMessageReaction[] | undefined,
  emoji: string,
  user: { id: string; name: string; displayName?: string | null },
) {
  const list = normalizeChatReactions(reactions);
  const exists = list.some(
    (reaction) => reaction.userId === user.id && reaction.emoji === emoji,
  );
  if (exists) {
    return list.filter(
      (reaction) => !(reaction.userId === user.id && reaction.emoji === emoji),
    );
  }
  return [...list, { emoji, userId: user.id, userName: getPublicDisplayName(user) }];
}

export type ReactionSummary = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  label: string;
};

export function summarizeChatReactions(
  reactions: ChatMessageReaction[] | undefined,
  currentUserId: string,
): ReactionSummary[] {
  const map = new Map<string, ReactionSummary>();

  for (const reaction of normalizeChatReactions(reactions)) {
    const existing = map.get(reaction.emoji);
    if (existing) {
      existing.count += 1;
      existing.reactedByMe = existing.reactedByMe || reaction.userId === currentUserId;
      if (!existing.label.includes(reaction.userName)) {
        existing.label = `${existing.label}, ${reaction.userName}`;
      }
    } else {
      map.set(reaction.emoji, {
        emoji: reaction.emoji,
        count: 1,
        reactedByMe: reaction.userId === currentUserId,
        label: reaction.userName,
      });
    }
  }

  return [...map.values()];
}

export function groupChatReactionsByEmoji(reactions: ChatMessageReaction[] | undefined) {
  const groups = new Map<string, ChatMessageReaction[]>();
  for (const reaction of normalizeChatReactions(reactions)) {
    const list = groups.get(reaction.emoji) ?? [];
    list.push(reaction);
    groups.set(reaction.emoji, list);
  }
  return groups;
}

export function currentUserReactedWithEmoji(
  reactions: ChatMessageReaction[] | undefined,
  currentUserId: string,
  emoji: string,
) {
  return normalizeChatReactions(reactions).some(
    (reaction) => reaction.userId === currentUserId && reaction.emoji === emoji,
  );
}

export function insertAtCursor(value: string, insertion: string, selectionStart: number, selectionEnd: number) {
  return `${value.slice(0, selectionStart)}${insertion}${value.slice(selectionEnd)}`;
}

export function isAllowedReactionEmoji(emoji: string) {
  const trimmed = emoji.trim();
  if (!trimmed || trimmed.length > 32) return false;
  if (/^[a-zA-Z0-9\s.,!?;:]+$/.test(trimmed)) return false;
  return /\p{Extended_Pictographic}/u.test(trimmed);
}

const DIRECT_CHAT_IMAGE_PATH = /\.(gif|jpe?g|png|webp)$/i;

/** Message is a single https image/GIF link (e.g. from a GIF keyboard). */
export function parseDirectChatImageUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!DIRECT_CHAT_IMAGE_PATH.test(decodeURIComponent(url.pathname))) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function isChatAttachmentRef(value?: string | null) {
  return Boolean(value?.startsWith("chat:"));
}

export function getChatAttachmentApiUrl(attachmentRef?: string | null) {
  if (isChatAttachmentRef(attachmentRef)) {
    return `/api/chat/attachment?id=${encodeURIComponent(attachmentRef!.slice("chat:".length))}`;
  }
  if (!attachmentRef) return null;
  try {
    const url = new URL(attachmentRef, "https://chat.invalid");
    const id = url.searchParams.get("id");
    return url.pathname === "/api/chat/attachment" && id
      ? `/api/chat/attachment?id=${encodeURIComponent(id)}`
      : null;
  } catch {
    return null;
  }
}

export function isChatAudioAttachment(attachmentType?: string, attachmentName?: string) {
  const type = attachmentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (type.startsWith("audio/") || type === "video/webm") return true;
  const name = attachmentName?.toLowerCase() ?? "";
  return /\.(webm|m4a|mp3|ogg|aac|wav)$/.test(name);
}

export function isChatImageAttachment(attachmentType?: string, attachmentName?: string) {
  if (isChatAudioAttachment(attachmentType, attachmentName)) return false;
  const type = attachmentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (type.startsWith("image/")) return true;
  const name = attachmentName?.toLowerCase() ?? "";
  if (/\.(jpe?g|png|gif|webp)$/.test(name)) return true;
  return !attachmentType;
}

export function validateChatContent(content: string, hasAttachment: boolean) {
  const trimmed = content.trim();
  if (!trimmed && !hasAttachment) {
    throw new Error("Message cannot be empty.");
  }
  if (trimmed.length > 2000) {
    throw new Error("Message is too long (2000 characters max).");
  }
  return trimmed;
}

export function messageIsUnsent(deletedAt?: string, content?: string) {
  if (deletedAt) return true;
  const normalized = (content ?? "")
    .trim()
    .replace(/^\*+|\*+$/g, "")
    .trim()
    .toLowerCase();
  return normalized === "message deleted" || normalized === "message unsent";
}

export function formatDeletedMessageContent(content: string, deletedAt?: string) {
  if (messageIsUnsent(deletedAt, content)) return "";
  return content;
}

/** Short copy for deleted rows — full bubble is not shown. */
export function deletedMessageNotice(input: { mine: boolean; senderName?: string }) {
  if (input.mine) return null;
  const first = input.senderName?.trim().split(/\s+/)[0];
  return first ? `${first} unsent a message` : "Message unsent";
}
