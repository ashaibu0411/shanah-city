import { del, get, put } from "@vercel/blob";
import { marriageBlobRequestOptions } from "@/lib/marriage-blob";

export const CHAT_BLOB_PREFIX = "chat/private/";

function chatBlobOptions() {
  const token = process.env.CHAT_BLOB_READ_WRITE_TOKEN?.trim();
  const storeId = process.env.CHAT_BLOB_STORE_ID?.trim();
  // Shanah's existing private store is also used by Marriage Prep.
  const credentials = token ? { token, storeId } : marriageBlobRequestOptions();
  if (!credentials) throw new Error("Private chat Blob credentials are missing.");
  return { ...credentials, access: "private" as const };
}

export async function writeChatBlob(pathname: string, bytes: Buffer, contentType: string) {
  await put(pathname, bytes, {
    ...chatBlobOptions(),
    contentType,
    addRandomSuffix: false,
    multipart: bytes.length > 4 * 1024 * 1024,
    abortSignal: AbortSignal.timeout(25_000),
  });
}

export async function readChatBlob(pathname: string) {
  const blob = await get(pathname, {
    ...chatBlobOptions(),
    useCache: false,
    abortSignal: AbortSignal.timeout(20_000),
  });
  return blob?.statusCode === 200 ? blob.stream : null;
}

export async function deleteChatBlob(pathname: string) {
  await del(pathname, { ...chatBlobOptions(), abortSignal: AbortSignal.timeout(10_000) });
}
