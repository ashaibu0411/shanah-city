import { useDatabase } from "@/lib/use-database";
import * as chatAttachmentDb from "@/lib/stores/chat-attachment-db";
import * as chatAttachmentJson from "@/lib/stores/chat-attachment-json";
import * as chatTypingDb from "@/lib/stores/chat-typing-db";
import * as chatTypingJson from "@/lib/stores/chat-typing-json";

const attachmentStore = () =>
  useDatabase() || process.env.VERCEL === "1" || process.env.NODE_ENV === "production"
    ? chatAttachmentDb
    : chatAttachmentJson;
const typingStore = () => (useDatabase() ? chatTypingDb : chatTypingJson);

export const saveChatAttachment = (
  input: Parameters<typeof chatAttachmentJson.saveChatAttachment>[0],
) => attachmentStore().saveChatAttachment(input);

export const saveChatAttachmentBytes = (
  input: Parameters<typeof chatAttachmentJson.saveChatAttachmentBytes>[0],
) => attachmentStore().saveChatAttachmentBytes(input);

export const getChatAttachmentRecord = (id: string) =>
  attachmentStore().getChatAttachmentRecord(id);

export async function readChatAttachmentFile(
  record: NonNullable<Awaited<ReturnType<typeof getChatAttachmentRecord>>>,
) {
  if (attachmentStore() === chatAttachmentDb) return chatAttachmentDb.readChatAttachmentFile(record);
  const file = await chatAttachmentJson.readChatAttachmentFile(record.id);
  return file ? new Uint8Array(file.buffer) : null;
}

export const setChatTyping = (input: Parameters<typeof chatTypingJson.setChatTyping>[0]) =>
  typingStore().setChatTyping(input);

export const getChatTypingUsers = (
  input: Parameters<typeof chatTypingJson.getChatTypingUsers>[0],
) => typingStore().getChatTypingUsers(input);
