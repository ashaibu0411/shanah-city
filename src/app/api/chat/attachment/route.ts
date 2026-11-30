import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import {
  getChatAttachmentRecord,
  readChatAttachmentFile,
  saveChatAttachment,
} from "@/lib/chat-server";
import { canAccessGroupChat } from "@/lib/group-chat-server";
import { getAccessibleMessageThread } from "@/lib/message-server";
import { CHAT_UPLOAD_ERROR, ChatAttachmentValidationError, MAX_CHAT_UPLOAD_BYTES } from "@/lib/chat-attachment-media";

async function canAccessAttachment(
  userId: string,
  record: NonNullable<Awaited<ReturnType<typeof getChatAttachmentRecord>>>,
) {
  if (record.groupId) {
    const access = await canAccessGroupChat(record.groupId, userId);
    return access.allowed;
  }
  if (record.threadId) {
    const thread = await getAccessibleMessageThread(record.threadId, userId);
    return Boolean(thread);
  }
  return record.ownerId === userId;
}

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Attachment id is required." }, { status: 400 });
  }

  try {
    const record = await getChatAttachmentRecord(id);
    if (!record) {
      return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
    }
    if (!(await canAccessAttachment(user.id, record))) {
      return NextResponse.json({ error: "Not allowed." }, { status: 403 });
    }

    const file = await readChatAttachmentFile(record);
    if (!file) {
      return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
    }
    return new NextResponse(file, {
      headers: {
        "Content-Type": /^(image\/(jpeg|png|webp|gif)|audio\/[\w.+-]+(?:;[\w= .-]+)?|video\/webm)$/i.test(record.contentType)
          ? record.contentType
          : "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    console.error("Could not retrieve a chat attachment.");
    return NextResponse.json({ error: "Could not open this attachment. Please try again." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const groupId = String(formData.get("groupId") ?? "").trim() || undefined;
    const threadId = String(formData.get("threadId") ?? "").trim() || undefined;

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Choose an image or voice note to upload." }, { status: 400 });
    }

    if (file.size > MAX_CHAT_UPLOAD_BYTES) {
      return NextResponse.json({ error: "Choose an attachment smaller than 4 MB." }, { status: 413 });
    }
    if (groupId && threadId) {
      return NextResponse.json({ error: "Choose one conversation for this attachment." }, { status: 400 });
    }
    if (groupId) {
      const access = await canAccessGroupChat(groupId, user.id);
      if (!access.allowed) {
        return NextResponse.json({ error: "Join this group to upload attachments." }, { status: 403 });
      }
    } else if (threadId) {
      const thread = await getAccessibleMessageThread(threadId, user.id);
      if (!thread) {
        return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
      }
    }

    const uploadId = request.headers.get("x-chat-upload-id");
    const attachment = await saveChatAttachment({
      uploadId: uploadId && /^[\da-f-]{36}$/i.test(uploadId) ? uploadId : undefined,
      ownerId: user.id,
      file,
      groupId,
      threadId,
    });

    return NextResponse.json(attachment, { status: 201 });
  } catch (error) {
    if (error instanceof ChatAttachmentValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not store a chat attachment.");
    return NextResponse.json({ error: CHAT_UPLOAD_ERROR }, { status: 503 });
  }
}
