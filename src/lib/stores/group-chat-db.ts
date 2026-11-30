import { hiddenChatMessageIds } from "@/lib/chat-message-visibility";
import { deleteReleasedChatAttachment, releaseUnusedChatAttachment } from "@/lib/chat-attachment-cleanup";
import { isChatAttachmentRef } from "@/lib/chat-utils";
import { prisma } from "@/lib/db";
import type { GroupChatMessage } from "@/lib/group-types";
import { normalizeChatReactions, toggleChatReaction, validateChatContent } from "@/lib/chat-utils";
import { buildChatMessageReply } from "@/lib/chat-reply-utils";
import { replyFromStoredRecord, replyToDbFields } from "@/lib/chat-reply-server";
import {
  messageExpiresAt,
  normalizeDisappearingSeconds,
} from "@/lib/chat-disappearing";

const MAX_MESSAGES_PER_GROUP = 500;

function parseReactions(value: unknown) {
  return normalizeChatReactions(Array.isArray(value) ? (value as GroupChatMessage["reactions"]) : []);
}

function mapMessage(record: {
  id: string;
  groupId: string;
  groupName: string;
  senderId: string;
  senderName: string;
  content: string;
  reactions: unknown;
  attachmentUrl: string | null;
  attachmentType: string | null;
  attachmentName: string | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  replyToMessageId: string | null;
  replyToSenderId: string | null;
  replyToSenderName: string | null;
  replyToExcerpt: string | null;
  createdAt: Date;
  expiresAt?: Date | null;
}): GroupChatMessage {
  const reply = replyFromStoredRecord(record);
  return {
    id: record.id,
    groupId: record.groupId,
    groupName: record.groupName,
    senderId: record.senderId,
    senderName: record.senderName,
    content: record.content,
    reactions: parseReactions(record.reactions),
    ...(record.attachmentUrl ? { attachmentUrl: record.attachmentUrl } : {}),
    ...(record.attachmentType ? { attachmentType: record.attachmentType } : {}),
    ...(record.attachmentName ? { attachmentName: record.attachmentName } : {}),
    ...(record.editedAt ? { editedAt: record.editedAt.toISOString() } : {}),
    ...(record.deletedAt ? { deletedAt: record.deletedAt.toISOString() } : {}),
    ...(reply ? { reply } : {}),
    createdAt: record.createdAt.toISOString(),
    ...(record.expiresAt ? { expiresAt: record.expiresAt.toISOString() } : {}),
  };
}

async function computeSeenCount(
  message: GroupChatMessage,
  groupId: string,
  memberIds: string[],
) {
  const messageTime = new Date(message.createdAt);
  const states = await prisma.groupChatReadState.findMany({ where: { groupId } });
  return states.filter((state) => {
    if (state.userId === message.senderId) return false;
    if (!memberIds.includes(state.userId)) return false;
    return state.lastReadAt >= messageTime;
  }).length;
}

export async function getGroupChatDisappearingSeconds(groupId: string) {
  const row = await prisma.groupChatSettings.findUnique({ where: { groupId } });
  return normalizeDisappearingSeconds(row?.disappearingSeconds ?? 0);
}

export async function setGroupChatDisappearingSeconds(input: {
  groupId: string;
  disappearingSeconds: number;
}) {
  const seconds = normalizeDisappearingSeconds(input.disappearingSeconds);
  await prisma.groupChatSettings.upsert({
    where: { groupId: input.groupId },
    create: { groupId: input.groupId, disappearingSeconds: seconds },
    update: { disappearingSeconds: seconds },
  });
  return seconds;
}

export async function clearGroupChatMessages(groupId: string) {
  await prisma.groupChatMessage.deleteMany({ where: { groupId } });
}

export async function listGroupChatMessages(
  groupId: string,
  options?: { after?: string; limit?: number; viewerId?: string; memberIds?: string[] },
) {
  await prisma.groupChatMessage.deleteMany({
    where: { groupId, expiresAt: { lte: new Date() } },
  });

  const where: {
    groupId: string;
    createdAt?: { gt: Date };
    OR?: Array<{ expiresAt: null } | { expiresAt: { gt: Date } }>;
  } = {
    groupId,
    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
  };

  if (options?.after) {
    const afterDate = new Date(options.after);
    if (!Number.isNaN(afterDate.getTime())) {
      where.createdAt = { gt: afterDate };
    }
  }

  const take = options?.after ? 100 : Math.min(options?.limit ?? 100, 100);
  const records = await prisma.groupChatMessage.findMany({
    where,
    orderBy: options?.after ? { createdAt: "asc" } : { createdAt: "desc" },
    take,
  });

  const messages = (options?.after ? records : [...records].reverse()).map(mapMessage);
  const memberIds = options?.memberIds ?? [];

  if (!options?.viewerId || memberIds.length === 0) {
    return messages;
  }

  return Promise.all(
    messages.map(async (message) => {
      if (message.senderId !== options.viewerId) return message;
      return {
        ...message,
        seenCount: await computeSeenCount(message, groupId, memberIds),
      };
    }),
  );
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

  let replyFields = replyToDbFields(undefined);
  const replyToMessageId = String(input.replyToMessageId ?? "").trim();
  if (replyToMessageId) {
    const target = await prisma.groupChatMessage.findFirst({
      where: { id: replyToMessageId, groupId: input.groupId },
    });
    if (!target) {
      throw new Error("The message you are replying to was not found.");
    }
    const reply = buildChatMessageReply({
      messageId: target.id,
      senderId: target.senderId,
      senderName: target.senderName,
      content: target.content,
      deletedAt: target.deletedAt?.toISOString() ?? null,
      attachmentName: target.attachmentName,
      attachmentUrl: target.attachmentUrl,
      excerptOverride: input.replyExcerpt,
    });
    replyFields = replyToDbFields(reply);
  }

  const createdAt = new Date();
  const disappearingSeconds = await getGroupChatDisappearingSeconds(input.groupId);
  const expiresAtIso = messageExpiresAt(createdAt.toISOString(), disappearingSeconds);

  const messageData = {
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
    ...replyFields,
    createdAt,
    expiresAt: expiresAtIso ? new Date(expiresAtIso) : null,
  };
  const attachmentRef = input.attachmentUrl;
  const message = attachmentRef && isChatAttachmentRef(attachmentRef)
    ? await prisma.$transaction(async (tx) => {
        const { count } = await tx.chatAttachmentMeta.updateMany({
          where: { id: attachmentRef.slice("chat:".length), groupId: input.groupId, ownerId: input.senderId, deletedAt: null },
          data: { groupId: input.groupId },
        });
        if (!count) throw new Error("Choose an attachment from this conversation.");
        return tx.groupChatMessage.create({ data: messageData });
      })
    : await prisma.groupChatMessage.create({ data: messageData });

  const overflow = await prisma.groupChatMessage.findMany({
    where: { groupId: input.groupId },
    orderBy: { createdAt: "desc" },
    skip: MAX_MESSAGES_PER_GROUP,
    select: { id: true },
  });

  if (overflow.length > 0) {
    await prisma.groupChatMessage.deleteMany({
      where: { id: { in: overflow.map((entry) => entry.id) } },
    });
  }

  await markGroupChatRead(input.groupId, input.senderId);
  return mapMessage(message);
}

export async function editGroupChatMessage(input: {
  groupId: string;
  messageId: string;
  userId: string;
  content: string;
}) {
  const content = validateChatContent(input.content, false);
  const existing = await prisma.groupChatMessage.findFirst({
    where: { id: input.messageId, groupId: input.groupId },
  });
  if (!existing) return null;
  if (existing.senderId !== input.userId) {
    throw new Error("You can only edit your own messages.");
  }
  if (existing.deletedAt) {
    throw new Error("Deleted messages cannot be edited.");
  }

  const updated = await prisma.groupChatMessage.update({
    where: { id: existing.id },
    data: { content, editedAt: new Date() },
  });
  return mapMessage(updated);
}

export async function deleteGroupChatMessage(input: {
  groupId: string;
  messageId: string;
  userId: string;
}) {
  const existing = await prisma.groupChatMessage.findFirst({
    where: { id: input.messageId, groupId: input.groupId },
  });
  if (!existing) return null;
  if (existing.senderId !== input.userId) {
    throw new Error("You can only delete your own messages.");
  }

  const { updated, released } = await prisma.$transaction(async (tx) => {
    const updated = await tx.groupChatMessage.update({
      where: { id: existing.id },
      data: { content: "", attachmentUrl: null, attachmentType: null, attachmentName: null, reactions: [], deletedAt: existing.deletedAt ?? new Date() },
    });
    return { updated, released: await releaseUnusedChatAttachment(tx, existing.attachmentUrl) };
  });
  await deleteReleasedChatAttachment(released);
  return mapMessage(updated);
}

export async function markGroupChatRead(groupId: string, userId: string) {
  const id = `read-${groupId}-${userId}`;
  await prisma.groupChatReadState.upsert({
    where: { groupId_userId: { groupId, userId } },
    create: { id, groupId, userId, lastReadAt: new Date() },
    update: { lastReadAt: new Date() },
  });
}

export async function deleteGroupChatMessagesForGroup(groupId: string) {
  await prisma.groupChatMessage.deleteMany({ where: { groupId } });
  await prisma.groupChatReadState.deleteMany({ where: { groupId } });
}

export async function toggleGroupChatReaction(input: {
  groupId: string;
  messageId: string;
  emoji: string;
  userId: string;
  userName: string;
}) {
  const existing = await prisma.groupChatMessage.findFirst({
    where: { id: input.messageId, groupId: input.groupId },
  });
  if (!existing) return null;

  const reactions = toggleChatReaction(parseReactions(existing.reactions), input.emoji, {
    id: input.userId,
    name: input.userName,
  });

  const updated = await prisma.groupChatMessage.update({
    where: { id: existing.id },
    data: { reactions },
  });

  return mapMessage(updated);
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

  const states = await prisma.groupChatReadState.findMany({
    where: { userId },
  });
  const lastReadByGroup = new Map(states.map((state) => [state.groupId, state.lastReadAt]));

  const items = [];
  for (const group of memberGroups) {
    const lastRead = lastReadByGroup.get(group.id) ?? new Date(0);
    const unreadMessages = await prisma.groupChatMessage.findMany({
      where: {
        groupId: group.id,
        senderId: { not: userId },
        createdAt: { gt: lastRead },
      },
      orderBy: { createdAt: "desc" },
    });
    if (unreadMessages.length === 0) continue;

    const latest = mapMessage(unreadMessages[0]);
    items.push({
      id: `group-${group.id}`,
      type: "group_chat" as const,
      title: group.name,
      body: `${latest.senderName}: ${previewGroupMessage(latest)}`,
      href: `/messages?group=${encodeURIComponent(group.id)}`,
      count: unreadMessages.length,
      at: latest.createdAt,
      groupId: group.id,
      groupCategory: group.category,
      groupIconUrl: group.iconUrl,
      groupUpdatedAt: group.updatedAt,
    });
  }

  return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

function inboxPreviewForMessage(
  message: ReturnType<typeof mapMessage>,
  viewerId: string,
) {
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

  const states = await prisma.groupChatReadState.findMany({ where: { userId } });
  const lastReadByGroup = new Map(states.map((state) => [state.groupId, state.lastReadAt]));

  const entries: import("@/lib/group-types").GroupChatInboxEntry[] = [];
  const now = new Date();

  for (const group of memberGroups) {
    const hidden = await hiddenChatMessageIds({ channelType: "group", channelId: group.id, userId });
    const latestRecord = await prisma.groupChatMessage.findFirst({
      where: {
        groupId: group.id,
        ...(hidden.size ? { id: { notIn: [...hidden] } } : {}),
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
    });
    if (!latestRecord) continue;

    const latest = mapMessage(latestRecord);
    const lastRead = lastReadByGroup.get(group.id) ?? new Date(0);
    const unreadCount = await prisma.groupChatMessage.count({
      where: {
        groupId: group.id,
        ...(hidden.size ? { id: { notIn: [...hidden] } } : {}),
        senderId: { not: userId },
        createdAt: { gt: lastRead },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });

    entries.push({
      groupId: group.id,
      name: group.name,
      category: group.category,
      iconUrl: group.iconUrl ?? undefined,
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
