import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { CHAT_BLOB_PREFIX, deleteChatBlob, readChatBlob, writeChatBlob } from "@/lib/chat-attachment-blob";
import {
  ChatAttachmentValidationError,
  chatAttachmentExtension,
  validateChatAttachmentBytes,
} from "@/lib/chat-attachment-media";

const LEGACY_DIR = path.join(process.cwd(), "data", "chat-attachments");

export async function saveChatAttachment(input: {
  ownerId: string;
  file: File;
  groupId?: string;
  threadId?: string;
  uploadId?: string;
}) {
  return saveChatAttachmentBytes({
    ...input,
    buffer: Buffer.from(await input.file.arrayBuffer()),
    contentType: input.file.type,
    attachmentName: input.file.name,
  });
}

export async function saveChatAttachmentBytes(input: {
  ownerId: string;
  buffer: Buffer;
  contentType: string;
  attachmentName: string;
  groupId?: string;
  threadId?: string;
  uploadId?: string;
}) {
  const contentType = validateChatAttachmentBytes(input.buffer, input.contentType, input.attachmentName);
  const uploadKey = input.uploadId
    ? createHash("sha256")
        .update(JSON.stringify([input.ownerId, input.groupId, input.threadId, input.uploadId]))
        .update(input.buffer)
        .digest("hex")
    : randomUUID();
  const id = `chat-${uploadKey}`;
  const ext = chatAttachmentExtension({ type: contentType, name: input.attachmentName });
  const filename = `${CHAT_BLOB_PREFIX}${id}${ext}`;
  const result = {
    attachmentUrl: `chat:${id}`,
    attachmentType: contentType,
    attachmentName: input.attachmentName,
  };

  const metadata = prisma.chatAttachmentMeta;
  if (input.uploadId) {
    const existing = await metadata.findUnique({ where: { id } });
    if (existing?.deletedAt) {
      throw new ChatAttachmentValidationError("This attachment was deleted. Select the file again to upload it.");
    }
    if (existing) return result;
  }
  await writeChatBlob(filename, input.buffer, contentType);

  try {
    await metadata.create({
      data: {
        id,
        ownerId: input.ownerId,
        groupId: input.groupId,
        threadId: input.threadId,
        contentType,
        filename,
        createdAt: new Date(),
      },
    });
  } catch (error) {
    // A lost database response can leave a committed row. Only delete after confirming absence.
    const persisted = await metadata.findUnique({ where: { id } }).catch(() => undefined);
    if (persisted === null) {
      await deleteChatBlob(filename).catch(() => console.error("Could not remove an unused chat attachment."));
    }
    if (!persisted) throw error;
  }

  return result;
}

export async function getChatAttachmentRecord(id: string) {
  const record = await prisma.chatAttachmentMeta.findUnique({ where: { id } });
  if (!record || record.deletedAt) return null;
  return {
    id: record.id,
    ownerId: record.ownerId,
    groupId: record.groupId ?? undefined,
    threadId: record.threadId ?? undefined,
    contentType: record.contentType,
    filename: record.filename,
    createdAt: record.createdAt.toISOString(),
  };
}

export async function readChatAttachmentFile(
  record: { filename: string },
) {
  if (record.filename.startsWith(CHAT_BLOB_PREFIX)) {
    return readChatBlob(record.filename);
  }

  // Keep legacy IDs readable when their original bytes are still present.
  if (!/^[\w-]+\.[a-z\d]+$/i.test(record.filename)) return null;
  try {
    return new Uint8Array(await readFile(path.join(LEGACY_DIR, record.filename)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
