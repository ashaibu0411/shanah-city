import { hiddenChatMessageIds, hideChatMessage } from "@/lib/chat-message-visibility";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, recordActivity, SESSION_COOKIE } from "@/lib/auth-server";
import { getChatTypingUsers, setChatTyping } from "@/lib/chat-server";
import { getBlockedUserIds } from "@/lib/block-server";
import {
  canAccessGroupChat,
  clearGroupChatMessages,
  deleteGroupChatMessage,
  editGroupChatMessage,
  getGroupChatDisappearingSeconds,
  listGroupChatMessages,
  markGroupChatRead,
  sendGroupChatMessage,
  setGroupChatDisappearingSeconds,
  toggleGroupChatReaction,
} from "@/lib/group-chat-server";
import { normalizeDisappearingSeconds } from "@/lib/chat-disappearing";
import { isAllowedReactionEmoji } from "@/lib/chat-utils";
import { formatMentionsForDisplay } from "@/lib/mentions";
import { getPublicDisplayName } from "@/lib/member-display-name";
import { notifyGroupChatMessage } from "@/lib/push-server";
import { notifyMemberMentions } from "@/lib/mention-notify-server";
import { normalizeOutgoingChatMedia } from "@/lib/chat-image-url-server";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in to view group chat." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const groupId = searchParams.get("groupId")?.trim();
  const after = searchParams.get("after")?.trim() || undefined;
  const markReadParam = searchParams.get("markRead");
  const shouldMarkRead = markReadParam !== "0" && markReadParam !== "false";
  const limitRaw = searchParams.get("limit")?.trim();
  const limitParsed = limitRaw ? Number.parseInt(limitRaw, 10) : undefined;
  const limit =
    limitParsed && Number.isFinite(limitParsed) && limitParsed > 0
      ? Math.min(limitParsed, 100)
      : undefined;

  if (!groupId) {
    return NextResponse.json({ error: "groupId is required." }, { status: 400 });
  }

  const access = await canAccessGroupChat(groupId, user.id);
  if (!access.allowed) {
    const error =
      "trainingRequired" in access && access.trainingRequired
        ? "Complete Before You Serve training to use group chat."
        : "Join this group to read and send messages.";
    return NextResponse.json({ error }, { status: 403 });
  }

  if (shouldMarkRead) {
    await markGroupChatRead(groupId, user.id);
  }

  const memberIds = access.detail!.memberIds;
  const messages = await listGroupChatMessages(groupId, {
    after,
    viewerId: user.id,
    memberIds,
  });
  const blockedIds = new Set(await getBlockedUserIds(user.id));
  const typingUsers = await getChatTypingUsers({
    channelType: "group",
    channelId: groupId,
    excludeUserId: user.id,
  });
  const disappearingSeconds = await getGroupChatDisappearingSeconds(groupId);

  const hidden = await hiddenChatMessageIds({ channelType: "group", channelId: groupId, userId: user.id });
  const visible = messages.filter((message) => !blockedIds.has(message.senderId) && !hidden.has(message.id));
  return NextResponse.json({
    messages: !after && limit ? visible.slice(-limit) : visible,
    typingUsers,
    disappearingSeconds,
    group: { id: groupId, name: access.detail!.name },
  });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in to send group messages." }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action ?? "send");
  const groupId = String(body.groupId ?? "").trim();

  if (!groupId) {
    return NextResponse.json({ error: "groupId is required." }, { status: 400 });
  }

  const access = await canAccessGroupChat(groupId, user.id);
  if (!access.allowed) {
    const error =
      "trainingRequired" in access && access.trainingRequired
        ? "Complete Before You Serve training to use group chat."
        : "Join this group to read and send messages.";
    return NextResponse.json({ error }, { status: 403 });
  }

  if (action === "typing") {
    await setChatTyping({
      channelType: "group",
      channelId: groupId,
      userId: user.id,
      userName: getPublicDisplayName(user),
      isTyping: Boolean(body.isTyping),
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "markRead") {
    await markGroupChatRead(groupId, user.id);
    return NextResponse.json({ ok: true });
  }

  if (action === "react") {
    const messageId = String(body.messageId ?? "").trim();
    const emoji = String(body.emoji ?? "").trim();
    if (!messageId || !emoji) {
      return NextResponse.json({ error: "messageId and emoji are required." }, { status: 400 });
    }
    if (!isAllowedReactionEmoji(emoji)) {
      return NextResponse.json({ error: "Choose a supported emoji reaction." }, { status: 400 });
    }

    const message = await toggleGroupChatReaction({
      groupId,
      messageId,
      emoji,
      userId: user.id,
      userName: getPublicDisplayName(user),
    });

    if (!message) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }

    return NextResponse.json({ message });
  }

  if (action === "edit") {
    const messageId = String(body.messageId ?? "").trim();
    const content = String(body.content ?? "").trim();
    if (!messageId) {
      return NextResponse.json({ error: "messageId is required." }, { status: 400 });
    }

    try {
      const message = await editGroupChatMessage({
        groupId,
        messageId,
        userId: user.id,
        content,
      });
      if (!message) {
        return NextResponse.json({ error: "Message not found." }, { status: 404 });
      }
      return NextResponse.json({ message });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Could not edit message." },
        { status: 400 },
      );
    }
  }

  if (action === "deleteForMe") {
    const messageId = String(body.messageId ?? "").trim();
    const messages = await listGroupChatMessages(groupId, { viewerId: user.id });
    if (!messages.some((message) => message.id === messageId)) {
      return NextResponse.json({ error: "Message not found." }, { status: 404 });
    }
    await hideChatMessage({ channelType: "group", channelId: groupId, userId: user.id }, messageId);
    return NextResponse.json({ ok: true });
  }

  if (action === "delete") {
    const messageId = String(body.messageId ?? "").trim();
    if (!messageId) {
      return NextResponse.json({ error: "messageId is required." }, { status: 400 });
    }

    try {
      const message = await deleteGroupChatMessage({
        groupId,
        messageId,
        userId: user.id,
      });
      if (!message) {
        return NextResponse.json({ error: "Message not found." }, { status: 404 });
      }
      return NextResponse.json({ message });
    } catch (error) {
      if (error instanceof Error && error.message === "You can only delete your own messages.") {
        return NextResponse.json({ error: error.message }, { status: 403 });
      }
      console.error("Could not delete a chat message.");
      return NextResponse.json({ error: "Could not delete this message. Please try again." }, { status: 503 });
    }
  }

  if (action === "setDisappearing") {
    const disappearingSeconds = normalizeDisappearingSeconds(body.disappearingSeconds);
    await setGroupChatDisappearingSeconds({ groupId, disappearingSeconds });
    return NextResponse.json({ disappearingSeconds });
  }

  if (action === "clearChat") {
    await clearGroupChatMessages(groupId);
    return NextResponse.json({ ok: true, cleared: true });
  }

  const content = String(body.content ?? "").trim();
  const attachmentUrl = String(body.attachmentUrl ?? "").trim() || undefined;
  const attachmentType = String(body.attachmentType ?? "").trim() || undefined;
  const attachmentName = String(body.attachmentName ?? "").trim() || undefined;

  if (!content && !attachmentUrl) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }

  try {
    const media = await normalizeOutgoingChatMedia({
      ownerId: user.id,
      content,
      attachmentUrl,
      attachmentType,
      attachmentName,
      groupId,
    });

    const message = await sendGroupChatMessage({
      groupId,
      groupName: access.detail!.name,
      senderId: user.id,
      senderName: getPublicDisplayName(user),
      content: media.content,
      attachmentUrl: media.attachmentUrl,
      attachmentType: media.attachmentType,
      attachmentName: media.attachmentName,
      replyToMessageId: String(body.replyToMessageId ?? "").trim() || undefined,
      replyExcerpt: String(body.replyExcerpt ?? "").trim() || undefined,
    });

    await recordActivity(user.id, "message_sent", `Group chat in ${access.detail!.name}`);

    const preview = formatMentionsForDisplay(
      media.content || media.attachmentName || "Photo",
    );
    await notifyGroupChatMessage({
      groupId,
      groupName: access.detail!.name,
      senderId: user.id,
      senderName: getPublicDisplayName(user),
      preview: preview.slice(0, 120),
    });

    if (media.content) {
      void notifyMemberMentions({
        authorId: user.id,
        authorName: getPublicDisplayName(user),
        content: media.content,
        url: `/groups/${encodeURIComponent(groupId)}?chat=1`,
        contextLabel: `Message in ${access.detail!.name}`,
        groupId,
        preferenceKey: "groupChat",
      });
    }

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not send message." },
      { status: 400 },
    );
  }
}
