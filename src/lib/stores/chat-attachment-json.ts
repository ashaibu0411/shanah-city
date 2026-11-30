import { promises as fs } from "fs";
import path from "path";
import { chatAttachmentExtension, guessChatAttachmentContentType, validateChatAttachmentBytes } from "@/lib/chat-attachment-media";

const ATTACHMENT_DIR = path.join(process.cwd(), "data", "chat-attachments");
const INDEX_FILE = path.join(process.cwd(), "data", "chat-attachments-index.json");

type ChatAttachmentRecord = {
  id: string;
  ownerId: string;
  groupId?: string;
  threadId?: string;
  contentType: string;
  filename: string;
  createdAt: string;
};

async function readIndex() {
  try {
    const raw = await fs.readFile(INDEX_FILE, "utf-8");
    return JSON.parse(raw) as ChatAttachmentRecord[];
  } catch {
    return [];
  }
}

async function writeIndex(records: ChatAttachmentRecord[]) {
  await fs.mkdir(path.dirname(INDEX_FILE), { recursive: true });
  await fs.writeFile(INDEX_FILE, JSON.stringify(records, null, 2));
}

function guessContentType(filepath: string) {
  return guessChatAttachmentContentType(filepath);
}

async function persistChatAttachmentRecord(input: {
  ownerId: string;
  buffer: Buffer;
  contentType: string;
  attachmentName: string;
  groupId?: string;
  threadId?: string;
}) {
  const contentType = validateChatAttachmentBytes(input.buffer, input.contentType, input.attachmentName);
  const id = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ext = chatAttachmentExtension({
    type: contentType,
    name: input.attachmentName,
  });
  const filename = `${id}${ext}`;

  await fs.mkdir(ATTACHMENT_DIR, { recursive: true });
  await fs.writeFile(path.join(ATTACHMENT_DIR, filename), input.buffer);

  const record: ChatAttachmentRecord = {
    id,
    ownerId: input.ownerId,
    groupId: input.groupId,
    threadId: input.threadId,
    contentType,
    filename,
    createdAt: new Date().toISOString(),
  };

  const index = await readIndex();
  index.unshift(record);
  await writeIndex(index.slice(0, 2000));

  return {
    attachmentUrl: `chat:${id}`,
    attachmentType: contentType,
    attachmentName: input.attachmentName,
  };
}

export async function saveChatAttachment(input: {
  ownerId: string;
  file: File;
  uploadId?: string;
  groupId?: string;
  threadId?: string;
}) {
  const buffer = Buffer.from(await input.file.arrayBuffer());
  return persistChatAttachmentRecord({
    ownerId: input.ownerId,
    buffer,
    contentType: input.file.type,
    attachmentName: input.file.name,
    groupId: input.groupId,
    threadId: input.threadId,
  });
}

export async function saveChatAttachmentBytes(input: {
  ownerId: string;
  buffer: Buffer;
  contentType: string;
  attachmentName: string;
  groupId?: string;
  threadId?: string;
}) {
  return persistChatAttachmentRecord(input);
}

export async function getChatAttachmentRecord(id: string) {
  const index = await readIndex();
  return index.find((record) => record.id === id) ?? null;
}

export async function readChatAttachmentFile(id: string) {
  const record = await getChatAttachmentRecord(id);
  if (!record) return null;

  const filepath = path.join(ATTACHMENT_DIR, record.filename);
  try {
    const buffer = await fs.readFile(filepath);
    return {
      buffer,
      contentType: record.contentType || guessContentType(filepath),
      record,
    };
  } catch {
    return null;
  }
}


export async function bindDirectChatAttachment(id: string, ownerId: string, threadId: string) {
  const records = await readIndex();
  const record = records.find((entry) => entry.id === id);
  if (!record || record.ownerId !== ownerId || record.groupId || (record.threadId && record.threadId !== threadId)) {
    throw new Error("Choose an attachment from this conversation.");
  }
  if (!record.threadId) {
    record.threadId = threadId;
    await writeIndex(records);
  }
}
