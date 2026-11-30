/**
 * Verifies private Vercel Blob put + ranged get (200/206) for devotional audio.
 * Loads DEVOTION_BLOB_READ_WRITE_TOKEN or MARRIAGE_BLOB_READ_WRITE_TOKEN from
 * .env.production.local when present. Does not log tokens.
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { head, put, get } from "@vercel/blob";

function loadBlobToken() {
  if (process.env.DEVOTION_BLOB_READ_WRITE_TOKEN?.trim()) {
    return process.env.DEVOTION_BLOB_READ_WRITE_TOKEN.trim();
  }
  if (process.env.MARRIAGE_BLOB_READ_WRITE_TOKEN?.trim()) {
    return process.env.MARRIAGE_BLOB_READ_WRITE_TOKEN.trim();
  }
  if (!existsSync(".env.production.local")) return null;
  for (const line of readFileSync(".env.production.local", "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    const key = t.slice(0, i).trim();
    let value = t.slice(i + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key === "DEVOTION_BLOB_READ_WRITE_TOKEN" || key === "MARRIAGE_BLOB_READ_WRITE_TOKEN") {
      return value;
    }
  }
  return null;
}

/** Minimal valid RIFF/WAVE header (44 bytes). */
function tinyWav() {
  const buf = Buffer.alloc(44);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(8000, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(0, 40);
  return buf;
}

async function main() {
  const token = loadBlobToken();
  if (!token) {
    console.error("No Blob token (DEVOTION_BLOB_READ_WRITE_TOKEN or MARRIAGE_BLOB_READ_WRITE_TOKEN).");
    process.exit(1);
  }
  const credentials = { token };
  const key = `devotions/private/generated/${createHash("sha256").update(randomBytes(16)).digest("hex")}`;
  const body = tinyWav();
  await put(key, body, {
    ...credentials,
    access: "private",
    contentType: "audio/wav",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  const meta = await head(key, credentials);
  const ranged = await get(key, {
    ...credentials,
    access: "private",
    headers: { Range: "bytes=0-19" },
  });
  const full = await get(key, { ...credentials, access: "private" });
  const ok = (code) => code === 200 || code === 206;
  const summary = {
    keyPrefix: key.slice(0, 40) + "…",
    headSize: meta.size,
    rangeStatus: ranged?.statusCode ?? null,
    rangeOk: ok(ranged?.statusCode),
    fullStatus: full?.statusCode ?? null,
    fullOk: ok(full?.statusCode),
    contentRange: ranged?.headers?.get?.("content-range") ?? null,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!summary.rangeOk || !summary.fullOk || meta.size !== body.length) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});