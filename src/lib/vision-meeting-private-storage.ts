import { randomUUID } from "crypto";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { BlobNotFoundError, del, get, head, put } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { validatedDirectRecordingPath, matchingPrivateBlob } from "@/lib/vision-meeting-upload-policy";

const PRIVATE_BLOB_REF_PREFIX = "private://vision-meetings/";
const PRIVATE_LOCAL_REF_PREFIX = "private://vision-local/";
const LOCAL_DIR =
  process.env.VISION_MEETING_PRIVATE_DIR?.trim() ||
  path.join(process.cwd(), "data", "vision-private", "meetings");

function productionContext() {
  return process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
}

function blobToken() {
  return process.env.VISION_MEETING_BLOB_READ_WRITE_TOKEN?.trim() || null;
}

function blobStoreId() {
  return process.env.VISION_MEETING_BLOB_STORE_ID?.trim() || null;
}

function requireDedicatedBlobStore() {
  return productionContext() && process.env.VISION_MEETING_REQUIRE_STORE_ID === "1";
}

function retentionDays() {
  const raw = Number(process.env.VISION_MEETING_RECORDING_RETENTION_DAYS || 90);
  if (!Number.isFinite(raw)) return 90;
  return Math.min(Math.max(Math.trunc(raw), 7), 365);
}

function blobOptions() {
  const token = blobToken();
  if (!token) return null;
  const storeId = blobStoreId();
  return storeId ? { token, storeId } : { token };
}

export function isVisionMeetingStorageWritable() {
  if (requireDedicatedBlobStore()) {
    return Boolean(blobToken() && blobStoreId());
  }
  return Boolean(blobToken()) || !productionContext();
}

export function visionMeetingStorageConfigHint() {
  if (requireDedicatedBlobStore()) {
    return "Configure VISION_MEETING_BLOB_READ_WRITE_TOKEN and VISION_MEETING_BLOB_STORE_ID for dedicated private meeting recording storage.";
  }
  return "Configure VISION_MEETING_BLOB_READ_WRITE_TOKEN for private meeting recording storage in production.";
}

export function assertVisionMeetingStorageWritable() {
  if (!isVisionMeetingStorageWritable()) {
    throw new Error(visionMeetingStorageConfigHint());
  }
}

export function visionMeetingRecordingRetentionDays() {
  return retentionDays();
}

function toBlobPath(ref: string) {
  if (!ref.startsWith(PRIVATE_BLOB_REF_PREFIX)) return null;
  const pathname = ref.slice(PRIVATE_BLOB_REF_PREFIX.length);
  if (!pathname || pathname.includes("..")) return null;
  return pathname;
}

function toLocalFile(ref: string) {
  if (!ref.startsWith(PRIVATE_LOCAL_REF_PREFIX)) return null;
  const file = ref.slice(PRIVATE_LOCAL_REF_PREFIX.length);
  if (!file || file.includes("..")) return null;
  return file;
}

async function streamToBuffer(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const chunks: Buffer[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value?.length) chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export async function savePrivateVisionMeetingRecording(input: {
  meetingId: string;
  fileName: string;
  contentType: string;
  bytes: Buffer;
}) {
  if (input.bytes.length > 100 * 1024 * 1024) {
    throw new Error("Recording exceeds the 100 MB upload limit.");
  }
  assertVisionMeetingStorageWritable();
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80) || "meeting-audio.webm";
  const objectName = `${input.meetingId}-${Date.now()}-${randomUUID()}-${safeName}`;
  const blobPath = `vision/private/meetings/${objectName}`;
  const opts = blobOptions();
  if (opts) {
    await put(blobPath, input.bytes, {
      ...opts,
      access: "private",
      contentType: input.contentType,
      addRandomSuffix: false,
    });
    return `${PRIVATE_BLOB_REF_PREFIX}${blobPath}`;
  }
  await mkdir(LOCAL_DIR, { recursive: true });
  await writeFile(path.join(LOCAL_DIR, objectName), input.bytes);
  return `${PRIVATE_LOCAL_REF_PREFIX}${objectName}`;
}

export async function readPrivateVisionMeetingRecording(ref: string) {
  const blobPath = toBlobPath(ref);
  if (blobPath) {
    const opts = blobOptions();
    if (!opts) return null;
    try {
      const result = await get(blobPath, {
        ...opts,
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      return await streamToBuffer(result.stream);
    } catch {
      return null;
    }
  }
  const localFile = toLocalFile(ref);
  if (localFile) {
    try {
      return await readFile(path.join(LOCAL_DIR, localFile));
    } catch {
      return null;
    }
  }
  return null;
}

export async function deletePrivateVisionMeetingRecording(ref: string) {
  const blobPath = toBlobPath(ref);
  if (blobPath) {
    const opts = blobOptions();
    if (!opts) return;
    try {
      await del(blobPath, opts);
    } catch {
      // no-op
    }
    return;
  }
  const localFile = toLocalFile(ref);
  if (localFile) {
    try {
      await unlink(path.join(LOCAL_DIR, localFile));
    } catch {
      // no-op
    }
  }
}

// Direct upload credentials are only issued for the explicitly configured,
// dedicated store. Never expose the read-write token or accept a caller URL.
function directBlobOptions() {
  const token = blobToken();
  const configured = blobStoreId()?.replace(/^store_/, "");
  const tokenStore = token?.split("_")[3];
  if (!token?.startsWith("vercel_blob_rw_") || !configured || configured !== tokenStore ||
      !/^[A-Za-z0-9]+$/.test(configured)) return null;
  return { token, storeId: configured };
}

export function isDirectVisionMeetingUploadConfigured() { return Boolean(directBlobOptions()); }

export async function createDirectVisionMeetingUploadToken(input: {
  id: string; contentType: string; storageRef: string; byteLength: number; validUntil: number;
}) {
  const options = directBlobOptions();
  if (!options) throw new Error("Dedicated private meeting recording storage is not configured.");
  const pathname = validatedDirectRecordingPath(input);
  if (!pathname) throw new Error("Invalid private upload target.");
  const clientToken = await generateClientTokenFromReadWriteToken({
    token: options.token, pathname, allowedContentTypes: [input.contentType],
    maximumSizeInBytes: input.byteLength, validUntil: input.validUntil,
    addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: 60,
  });
  return { pathname, clientToken };
}

export async function inspectDirectVisionMeetingUpload(input: {
  id: string; contentType: string; storageRef: string; byteLength: number;
}): Promise<"ready" | "missing" | "mismatch"> {
  const options = directBlobOptions();
  if (!options) throw new Error("Dedicated private meeting recording storage is not configured.");
  const path = validatedDirectRecordingPath(input);
  if (!path) throw new Error("Invalid private upload target.");
  try {
    const blob = await head(path, { token: options.token, storeId: options.storeId });
    return matchingPrivateBlob(blob, { path, storeId: options.storeId, byteLength: input.byteLength, contentType: input.contentType }) ? "ready" : "mismatch";
  } catch (error) {
    if (error instanceof BlobNotFoundError) return "missing";
    throw new Error("Private upload verification could not be completed.");
  }
}

export async function deleteExpiredDirectVisionMeetingUpload(input: { id: string; contentType: string; storageRef: string }) {
  const options = directBlobOptions();
  if (!options) throw new Error("Dedicated private meeting recording storage is not configured.");
  const pathname = validatedDirectRecordingPath(input);
  if (!pathname) throw new Error("Invalid private upload target.");
  // Strict deletion: keep the tracked reservation if storage is unavailable.
  try {
    await del(pathname, { token: options.token, storeId: options.storeId });
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw new Error("Private upload cleanup could not be completed.");
  }
}
