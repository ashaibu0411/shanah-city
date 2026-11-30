import { hiddenChatMessageIds } from "@/lib/chat-message-visibility";
import { promises as fs } from "fs";
import path from "path";
import type { GroupChatMessage } from "@/lib/group-types";
import {
  normalizeChatReactions,
  toggleChatReaction,
  validateChatContent,
} from "@/lib/chat-utils";
import { buildChatMessageReply } from "@/lib/chat-reply-utils";
import {
  isMessageExpired,
  messageExpiresAt,
  normalizeDisappearingSeconds,
} from "@/lib/chat-disappearing";

const CHAT_FILE = path.join(process.cwd(), "data", "group-chat-messages.json");
const READ_FILE = path.join(process.cwd(), "data", "group-chat-read-state.json");
const SETTINGS_FILE = path.join(process.cwd(), "data", "group-chat-settings.json");
const MAX_MESSAGES_PER_GROUP = 500;

type ReadState = {
  groupId: string;
  userId: string;
  lastReadAt: string;
};

type GroupChatSettingsRecord = {
  groupId: string;
  disappearingSeconds: number;
};

async function readSettings() {
  return readJson<GroupChatSettingsRecord[]>(SETTINGS_FILE, []);
}

export async function getGroupChatDisappearingSeconds(groupId: string) {
  const settings = await readSettings();
  const row = settings.find((item) => item.groupId === groupId);
  return normalizeDisappearingSeconds(row?.disappearingSeconds ?? 0);
}

export async function setGroupChatDisappearingSeconds(input: {
  groupId: string;
  disappearingSeconds: number;
}) {
  const settings = await readSettings();
  const seconds = normalizeDisappearingSeconds(input.disappearingSeconds);
  const index = settings.findIndex((item) => item.groupId === input.groupId);
  if (index === -1) {
    settings.push({ groupId: input.groupId, disappearingSeconds: seconds });
  } else {
    settings[index] = { ...settings[index], disappearingSeconds: seconds };
  }
  await writeJson(SETTINGS_FILE, settings);
  return seconds;
}

async function purgeExpiredGroupMessages() {
  const all = await readMessages();
  const kept = all.filter((message) => !isMessageExpired(message.expiresAt));
  if (kept.length !== all.length) {
    await writeJson(CHAT_FILE, kept);
  }
}

export async function clearGroupChatMessages(groupId: string) {
  const all = await readMessages();
  await writeJson(
    CHAT_FILE,
    all.filter((message) => message.groupId !== groupId),
  );
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(file, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(file: string, data: T) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2));
}

async function readMessages() {
  return readJson<GroupChatMessage[]>(CHAT_FILE, []);
}

async function readReadStates() {
  return readJson<ReadState[]>(READ_FILE, []);
}

function mapExtras(message: GroupChatMessage): GroupChatMessage {
  return {
    ...message,
    reactions: normalizeChatReactions(message.reactions),
  };
}

function computeSeenCount(
  message: GroupChatMessage,
  readStates: ReadState[],
  memberIds: string[],
) {
  const messageTime = Date.parse(message.createdAt);
  if (!Number.isFinite(messageTime)) return 0;
  return readStates.filter((state) => {
    if (state.userId === message.senderId) return false;
    if (!memberIds.includes(state.userId)) return false;
    return Date.parse(state.lastReadAt) >= messageTime;
  }).length;
}

export async function listGroupChatMessages(
  groupId: string,
  options?: { after?: string; limit?: number; viewerId?: string; memberIds?: string[] },
) {
  await purgeExpiredGroupMessages();
  const all = await readMessages();
  let messages = all
    .filter((message) => message.groupId === groupId)
    .sort((left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime());

  if (options?.after) {
    const afterTime = Date.parse(options.after);
    if (Number.isFinite(afterTime)) {
      messages = messages.filter((message) => Date.parse(message.createdAt) > afterTime);
    }
  }

  const readStates = await readReadStates();
  const memberIds = options?.memberIds ?? [];

  const windowSize = options?.after ? messages.length : Math.min(options?.limit ?? 100, 100);
  return messages.slice(-windowSize).map((message) => {
    const mapped = mapExtras(message);
    if (options?.viewerId && message.senderId === options.viewerId && memberIds.length > 0) {
      mapped.seenCount = computeSeenCount(message, readStates.filter((s) => s.groupId === groupId), memberIds);
    }
    return mapped;
  });
}

export async function addGroupChatMessage(input: {
  groupId: string;
  groupName: string;
  senderId: string;
  senderName: string;
  content: string;
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentName?: string;
  replyToMessageId?: string;
  replyExcerpt?: string;
}) {
  const content = validateChatContent(input.content, Boolean(input.attachmentUrl));

  const all = await readMessages();
  let reply: GroupChatMessage["reply"];
  const replyToMessageId = String(input.replyToMessageId ?? "").trim();
  if (replyToMessageId) {
    const target = all.find(
      (entry) => entry.id === replyToMessageId && entry.groupId === input.groupId,
    );
    if (!target) {
      throw new Error("The message you are replying to was not found.");
    }
    reply = buildChatMessageReply({
      messageId: target.id,
      senderId: target.senderId,
      senderName: target.senderName,
      content: target.content,
      deletedAt: target.deletedAt ?? null,
      attachmentName: target.attachmentName ?? null,
      attachmentUrl: target.attachmentUrl ?? null,
      excerptOverride: input.replyExcerpt,
    });
  }

  const disappearingSeconds = await getGroupChatDisappearingSeconds(input.groupId);
  const createdAt = new Date().toISOString();

  const message: GroupChatMessage = {
    id: `group-msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    groupId: input.groupId,
    groupName: input.groupName,
    senderId: input.senderId,
    senderName: input.senderName,
    content,
    reactions: [],
    attachmentUrl: input.attachmentUrl,
    attachmentType: input.attachmentType,
    attachmentName: input.attachmentName,
    ...(reply ? { reply } : {}),
    createdAt,
    expiresAt: messageExpiresAt(createdAt, disappearingSeconds),
  };

  const otherMessages = all.filter((entry) => entry.groupId !== input.groupId);
  const groupMessages = all.filter((entry) => entry.groupId === input.groupId);
  const keptGroupMessages = [...groupMessages, message].slice(-MAX_MESSAGES_PER_GROUP);

  await writeJson(CHAT_FILE, [...otherMessages, ...keptGroupMessages]);
  await markGroupChatRead(input.groupId, input.senderId);
  return message;
}

export async function editGroupChatMessage(input: {
  groupId: string;
  messageId: string;
  userId: string;
  content: string;
}) {
  const content = validateChatContent(input.content, false);
  const all = await readMessages();
  const index = all.findIndex(
    (message) => message.id === input.messageId && message.groupId === input.groupId,
  );
  if (index === -1) return null;

  const message = all[index];
  if (message.senderId !== input.userId) {
    throw new Error("You can only edit your own messages.");
  }
  if (message.deletedAt) {
    throw new Error("Deleted messages cannot be edited.");
  }

  const updated = { ...message, content, editedAt: new Date().toISOString() };
  all[index] = updated;
  await writeJson(CHAT_FILE, all);
  return mapExtras(updated);
}

export async function deleteGroupChatMessage(input: {
  groupId: string;
  messageId: string;
  userId: string;
}) {
  const all = await readMessages();
  const index = all.findIndex(
    (message) => message.id === input.messageId && message.groupId === input.groupId,
  );
  if (index === -1) return null;

  const message = all[index];
  if (message.senderId !== input.userId) {
    throw new Error("You can only delete your own messages.");
  }

  const updated = {
    ...message,
    content: "",
    attachmentUrl: undefined,
    attachmentType: undefined,
    attachmentName: undefined,
    reactions: [],
    deletedAt: new Date().toISOString(),
  };
  all[index] = updated;
  await writeJson(CHAT_FILE, all);
  return mapExtras(updated);
}

export async function markGroupChatRead(groupId: string, userId: string) {
  const states = await readReadStates();
  const now = new Date().toISOString();
  const index = states.findIndex((state) => state.groupId === groupId && state.userId === userId);
  if (index === -1) {
    states.push({ groupId, userId, lastReadAt: now });
  } else {
    states[index] = { ...states[index], lastReadAt: now };
  }
  await writeJson(READ_FILE, states);
}

export async function deleteGroupChatMessagesForGroup(groupId: string) {
  const all = await readMessages();
  await writeJson(
    CHAT_FILE,
    all.filter((message) => message.groupId !== groupId),
  );
  const states = await readReadStates();
  await writeJson(
    READ_FILE,
    states.filter((state) => state.groupId !== groupId),
  );
}

export async function toggleGroupChatReaction(input: {
  groupId: string;
  messageId: string;
  emoji: string;
  userId: string;
  userName: string;
}) {
  const all = await readMessages();
  const index = all.findIndex(
    (message) => message.id === input.messageId && message.groupId === input.groupId,
  );
  if (index === -1) return null;

  const message = all[index];
  const reactions = toggleChatReaction(message.reactions, input.emoji, {
    id: input.userId,
    name: input.userName,
  });
  const updated = { ...message, reactions };
  all[index] = updated;
  await writeJson(CHAT_FILE, all);
  return mapExtras(updated);
}

function previewGroupMessage(message: GroupChatMessage) {
  if (message.deletedAt) return "Message unsent";
  if (message.attachmentUrl && !message.content.trim()) return "Photo";
  return message.content.slice(0, 120);
}

export async function getUnreadGroupChatSummary(
  userId: string,
  groups: {
    id: string;
    name: string;
    memberIds: string[];
    category: import("@/lib/group-types").GroupCategory;
    iconUrl?: string;
    updatedAt: string;
  }[],
) {
  const memberGroups = groups.filter((group) => group.memberIds.includes(userId));
  if (memberGroups.length === 0) return [];

  const [messages, states] = await Promise.all([readMessages(), readReadStates()]);
  const lastReadByGroup = new Map(
    states.filter((state) => state.userId === userId).map((state) => [state.groupId, state.lastReadAt]),
  );

  const items = [];
  for (const group of memberGroups) {
    const lastReadMs = Date.parse(lastReadByGroup.get(group.id) ?? "0");
    const unread = messages.filter((message) => {
      if (message.groupId !== group.id) return false;
      if (message.senderId === userId) return false;
      return Date.parse(message.createdAt) > lastReadMs;
    });
    if (unread.length === 0) continue;

    const sorted = [...unread].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const latest = mapExtras(sorted[0]);
    items.push({
      id: `group-${group.id}`,
      type: "group_chat" as const,
      title: group.name,
      body: `${latest.senderName}: ${previewGroupMessage(latest)}`,
      href: `/messages?group=${encodeURIComponent(group.id)}`,
      count: unread.length,
      at: latest.createdAt,
      groupId: group.id,
      groupCategory: group.category,
      groupIconUrl: group.iconUrl,
      groupUpdatedAt: group.updatedAt,
    });
  }

  return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

function inboxPreviewForMessage(message: GroupChatMessage, viewerId: string) {
  const body = previewGroupMessage(message);
  if (message.senderId === viewerId) return `You: ${body}`;
  return `${message.senderName}: ${body}`;
}

export async function getGroupChatInboxForUser(
  userId: string,
  groups: {
    id: string;
    name: string;
    memberIds: string[];
    category: import("@/lib/group-types").GroupCategory;
    iconUrl?: string;
    updatedAt: string;
  }[],
) {
  const memberGroups = groups.filter((group) => group.memberIds.includes(userId));
  if (memberGroups.length === 0) return [];

  const [messages, states] = await Promise.all([readMessages(), readReadStates()]);
  const lastReadByGroup = new Map(
    states.filter((state) => state.userId === userId).map((state) => [state.groupId, state.lastReadAt]),
  );

  const entries: import("@/lib/group-types").GroupChatInboxEntry[] = [];

  for (const group of memberGroups) {
    const hidden = await hiddenChatMessageIds({ channelType: "group", channelId: group.id, userId });
    const groupMessages = messages
      .filter((message) => message.groupId === group.id && !hidden.has(message.id))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (groupMessages.length === 0) continue;

    const latest = mapExtras(groupMessages[0]);
    const lastReadMs = Date.parse(lastReadByGroup.get(group.id) ?? "0");
    const unreadCount = groupMessages.filter((message) => {
      if (message.senderId === userId) return false;
      return Date.parse(message.createdAt) > lastReadMs;
    }).length;

    entries.push({
      groupId: group.id,
      name: group.name,
      category: group.category,
      iconUrl: group.iconUrl,
      updatedAt: group.updatedAt,
      lastMessage: inboxPreviewForMessage(latest, userId),
      lastMessageAt: latest.createdAt,
      unreadCount,
    });
  }

  return entries.sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
  );
}
