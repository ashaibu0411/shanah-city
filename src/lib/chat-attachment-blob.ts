import { del, get, put } from "@vercel/blob";
import { createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { marriageBlobRequestOptions } from "@/lib/marriage-blob";

export const CHAT_BLOB_PREFIX = "chat/private/";

function localQaBlobPath(pathname: string) {
  if (process.env.CHAT_ATTACHMENT_LOCAL_QA !== "1") return null;
  if (process.env.NODE_ENV === "production") throw new Error("Local chat media QA storage is disabled in production.");
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (target.hostname !== "127.0.0.1" || target.port !== "55489" || target.pathname !== "/shanah_worship_sprint_g_qa") {
    throw new Error("Local chat media QA storage requires the isolated Sprint G QA database.");
  }
  const root = path.join(process.cwd(), "test-results", "worship", "private-chat-blob-qa");
  const digest = createHash("sha256").update(pathname).digest("hex");
  return path.join(root, digest);
}

function chatBlobOptions() {
  const token = process.env.CHAT_BLOB_READ_WRITE_TOKEN?.trim();
  const storeId = process.env.CHAT_BLOB_STORE_ID?.trim();
  // Shanah's existing private store is also used by Marriage Prep.
  const credentials = token ? { token, storeId } : marriageBlobRequestOptions();
  if (!credentials) throw new Error("Private chat Blob credentials are missing.");
  return { ...credentials, access: "private" as const };
}

export async function writeChatBlob(pathname: string, bytes: Buffer, contentType: string) {
  const localPath = localQaBlobPath(pathname);
  if (localPath) {
    await mkdir(path.dirname(localPath), { recursive: true });
    await writeFile(localPath, bytes, { mode: 0o600 });
    return;
  }
  await put(pathname, bytes, {
    ...chatBlobOptions(),
    contentType,
    addRandomSuffix: false,
    multipart: bytes.length > 4 * 1024 * 1024,
    abortSignal: AbortSignal.timeout(25_000),
  });
}

export async function readChatBlob(pathname: string) {
  const localPath = localQaBlobPath(pathname);
  if (localPath) {
    try { return new Blob([new Uint8Array(await readFile(localPath))]).stream(); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
  }
  const blob = await get(pathname, {
    ...chatBlobOptions(),
    useCache: false,
    abortSignal: AbortSignal.timeout(20_000),
  });
  return blob?.statusCode === 200 ? blob.stream : null;
}

export async function deleteChatBlob(pathname: string) {
  const localPath = localQaBlobPath(pathname);
  if (localPath) {
    await unlink(localPath).catch((error) => { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; });
    return;
  }
  await del(pathname, { ...chatBlobOptions(), abortSignal: AbortSignal.timeout(10_000) });
}
