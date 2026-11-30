import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put, head } from "@vercel/blob";

const directory = path.join(process.cwd(), "data", "devotion-audio-v2");
export const DEVOTION_ASSET_PREFIX = "devotions/private/";

export function devotionBlobOptions() {
  const token = process.env.DEVOTION_BLOB_READ_WRITE_TOKEN?.trim() || process.env.MARRIAGE_BLOB_READ_WRITE_TOKEN?.trim();
  return token ? { token } : null;
}

export const devotionAudioTypes = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/webm", "audio/ogg", "audio/wav", "audio/x-wav", "audio/aac", "video/webm"] as const;

/** Vercel Blob may return 206 for ranged reads and 200 for full-object reads. */
export function devotionBlobHttpOk(statusCode?: number) {
  return statusCode === 200 || statusCode === 206;
}

export function devotionAudioType(value: string) {
  const type = value.split(";")[0]?.toLowerCase().trim();
  return devotionAudioTypes.find((entry) => entry === type);
}

export function recognizeDevotionAudio(bytes: Uint8Array, mime: string) {
  const b = Buffer.from(bytes.subarray(0, 20));
  const at = (offset: number, text: string) => b.toString("ascii", offset, offset + text.length) === text;
  if (at(0, "ID3") || (b[0] === 255 && (b[1] & 0xe0) === 0xe0 && mime === "audio/mpeg")) return "audio/mpeg";
  if (at(4, "ftyp") && ["audio/mp4", "audio/x-m4a"].includes(mime)) return "audio/mp4";
  if (b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) && (mime === "audio/webm" || mime === "video/webm")) return "audio/webm";
  if (at(0, "OggS") && mime === "audio/ogg") return "audio/ogg";
  if (at(0, "RIFF") && at(8, "WAVE")) return "audio/wav";
  if (mime === "audio/aac" && b[0] === 255 && (b[1] & 0xf6) === 0xf0) return mime;
  return null;
}

export function isDevotionAssetKey(key: string) {
  return /^devotions\/private\/(?:generated\/[a-f0-9]{64}|upload\/[a-f0-9]{24}\/[a-z\d.-]{1,100})$/i.test(key);
}

export function devotionUploadPrefix(userId: string) {
  return `${DEVOTION_ASSET_PREFIX}upload/${createHash("sha256").update(userId).digest("hex").slice(0, 24)}/`;
}

export async function putDevotionRecording(key: string, bytes: Buffer, contentType: string) {
  if (!isDevotionAssetKey(key)) throw new Error("Invalid audio storage path.");
  const credentials = devotionBlobOptions();
  if (credentials) {
    await put(key, bytes, { ...credentials, access: "private", contentType, addRandomSuffix: false, allowOverwrite: true, multipart: bytes.length > 4 * 1024 * 1024 });
    return;
  }
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") throw new Error("Private devotional audio storage is unavailable.");
  const target = path.join(directory, key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes, { mode: 0o600 });
}

export async function verifyDirectDevotionUpload(key: string, sizeLimit: number) {
  const credentials = devotionBlobOptions();
  if (!credentials || !isDevotionAssetKey(key)) return null;
  const metadata = await head(key, credentials);
  if (metadata.pathname !== key || metadata.size <= 0 || metadata.size > sizeLimit) return null;
  const result = await get(key, { ...credentials, access: "private", headers: { Range: "bytes=0-19" } });
  if (!result?.stream || !devotionBlobHttpOk(result.statusCode)) return null;
  const reader = result.stream.getReader();
  try {
    const first = await reader.read();
    return first.value ? recognizeDevotionAudio(first.value, devotionAudioType(metadata.contentType) ?? "") : null;
  } finally {
    await reader.cancel();
  }
}

export async function streamDevotionRecording(key: string, contentType: string, range: string | null, publiclyVisible: boolean) {
  if (!isDevotionAssetKey(key)) return new Response(null, { status: 404 });
  const headers = new Headers({
    "Content-Type": contentType, "Cache-Control": publiclyVisible ? "public, max-age=300" : "private, no-store",
    "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes",
  });
  const credentials = devotionBlobOptions();
  if (credentials) {
    const object = await get(key, { ...credentials, access: "private", headers: range ? { Range: range } : undefined });
    if (!object?.stream || !devotionBlobHttpOk(object.statusCode)) {
      return new Response(null, { status: 404 });
    }
    for (const header of ["Content-Range", "Content-Length"]) {
      const value = object.headers.get(header);
      if (value) headers.set(header, value);
    }
    const code = Number(object.statusCode);
    const responseStatus = devotionBlobHttpOk(code) && headers.has("Content-Range") ? 206 : code || 200;
    return new Response(object.stream, { status: responseStatus, headers });
  }

  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") return new Response(null, { status: 503, headers });
  const file = await readFile(path.join(directory, key)).catch(() => null);
  if (!file) return new Response(null, { status: 404 });
  const match = /^bytes=(\d*)-(\d*)$/.exec(range ?? "");
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, file.length - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(file.length - 1, Number(match[2])) : file.length - 1;
    if (start > end || start >= file.length) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${file.length}` } });
    headers.set("Content-Range", `bytes ${start}-${end}/${file.length}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(new Uint8Array(file.subarray(start, end + 1)), { status: 206, headers });
  }
  headers.set("Content-Length", String(file.length));
  return new Response(new Uint8Array(file), { headers });
}
