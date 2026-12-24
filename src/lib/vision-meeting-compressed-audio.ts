import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_RECORDING_BYTES, MAX_TRANSCRIPTION_BYTES } from "@/lib/vision-meeting-policy";

// Mono 16 kHz/16-bit speech PCM. Eight minutes = 15.36 MB plus WAV header.
// An entire source is never materialized as decoded PCM in memory.
export const COMPRESSED_PART_SECONDS = 8 * 60;
export const MAX_COMPRESSED_RECORDING_SECONDS = 4 * 60 * 60;
const SAMPLE_RATE = 16_000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;
const PART_BYTES = COMPRESSED_PART_SECONDS * BYTES_PER_SECOND;
const BOUNDARY_LOOKBACK = 2 * BYTES_PER_SECOND;
const QUIET_WINDOW = BYTES_PER_SECOND / 10;
const DECODE_TIMEOUT_MS = 120_000;

function failed(): never {
  throw new Error("The recording could not be decoded safely. Keep the original recording; no partial draft was published.");
}

export function visionMeetingDecoderPath() {
  // Only the pinned, platform-specific npm package. No PATH lookup, user file
  // name, shell invocation, or environment-supplied executable.
  const platform = process.platform;
  const arch = process.arch;
  if (!["linux", "darwin", "win32"].includes(platform) || !["x64", "arm64"].includes(arch)) failed();
  const base = `@seydx/node-av-ffmpeg-lgpl-${platform}-${arch}`;
  const names = platform === "linux" ? [base, base + "-musl"] : [base];
  for (const name of names) {
    const candidate = join(process.cwd(), "node_modules", name, platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
    if (existsSync(candidate)) return candidate;
  }
  throw new Error("Secure audio preparation is unavailable on this server. The original recording is unchanged.");
}

function inputFormat(type: string) {
  switch (type.split(";")[0]?.trim().toLowerCase()) {
    case "audio/webm": return "matroska";
    case "audio/mp4":
    case "audio/m4a":
    case "audio/x-m4a": return "mov";
    case "audio/mpeg": return "mp3";
    case "audio/ogg": return "ogg";
    case "audio/aac": return "aac";
    default: failed();
  }
}

function ensureSignature(bytes: Buffer, format: string) {
  const ascii = (offset: number, length: number) => bytes.toString("ascii", offset, offset + length);
  const mpegSync = bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0;
  if (format === "matroska" && !bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) failed();
  if (format === "mov" && !["ftyp", "moov", "mdat", "free", "wide"].includes(ascii(4, 4))) failed();
  if (format === "ogg" && ascii(0, 4) !== "OggS") failed();
  if (format === "mp3" && ascii(0, 3) !== "ID3" && !mpegSync) failed();
  if (format === "aac" && ascii(0, 3) !== "ID3" && !mpegSync) failed();
}

function wave(pcm: Buffer) {
  if (!pcm.length || pcm.length % 2 || pcm.length + 44 > MAX_TRANSCRIPTION_BYTES) failed();
  const result = Buffer.alloc(44 + pcm.length);
  result.write("RIFF", 0);
  result.writeUInt32LE(result.length - 8, 4);
  result.write("WAVEfmt ", 8);
  result.writeUInt32LE(16, 16);
  result.writeUInt16LE(1, 20);
  result.writeUInt16LE(1, 22);
  result.writeUInt32LE(SAMPLE_RATE, 24);
  result.writeUInt32LE(BYTES_PER_SECOND, 28);
  result.writeUInt16LE(2, 32);
  result.writeUInt16LE(16, 34);
  result.write("data", 36);
  result.writeUInt32LE(pcm.length, 40);
  pcm.copy(result, 44);
  return result;
}

// Both adjacent workers compute exactly the same cut from the same original
// PCM samples, choosing the lowest peak in a 100ms window before the grid.
function quietCut(bytes: Buffer, grid: number) {
  let best = grid;
  let lowest = Infinity;
  for (let at = grid; at >= grid - BOUNDARY_LOOKBACK + QUIET_WINDOW; at -= QUIET_WINDOW) {
    let peak = 0;
    for (let offset = at - QUIET_WINDOW; offset < at; offset += 2) {
      peak = Math.max(peak, Math.abs(bytes.readInt16LE(offset)));
    }
    if (peak < lowest) { best = at; lowest = peak; if (!peak) break; }
  }
  return best;
}

/** Decode in chronological order from the beginning, with one second of EOF
 * lookahead. No byte slicing of the compressed container or approximate seek.
 * The source hash and fixed frame grid make every resumed part deterministic.
 * Each invocation keeps only the requested PCM bytes, bounded input/output
 * and wall time. A malformed input, timeout or source above 4h fails closed. */
export async function decodeVisionMeetingCompressedPart(input: { bytes: Buffer; fileName: string; contentType: string }, index: number) {
  if (!Number.isSafeInteger(index) || index < 0 || index >= MAX_COMPRESSED_RECORDING_SECONDS / COMPRESSED_PART_SECONDS ||
      !input.bytes.length || input.bytes.length > MAX_RECORDING_BYTES) failed();
  const format = inputFormat(input.contentType);
  ensureSignature(input.bytes, format);
  const executable = visionMeetingDecoderPath();
  const directory = await mkdtemp(join(tmpdir(), "shanah-audio-"));
  const filePath = join(directory, "source");
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    await writeFile(filePath, input.bytes, { mode: 0o600, flag: "wx" });
    handle = await open(filePath, "r");
    const start = index * PART_BYTES;
    const end = start + PART_BYTES;
    const limit = end + BYTES_PER_SECOND;
    const captureStart = Math.max(0, start - BOUNDARY_LOOKBACK);
    // fd protocol supports seek for MP4 without granting file or network
    // protocol access. Do not follow external MOV data references.
    const args = ["-hide_banner", "-loglevel", "error", "-nostdin", "-xerror",
      "-max_alloc", "134217728", "-threads", "1", "-err_detect", "explode",
      "-protocol_whitelist", "fd,pipe", "-f", format,
      ...(format === "mov" ? ["-enable_drefs", "0", "-use_absolute_path", "0"] : []),
      "-fd", "3", "-i", "fd:",
      "-map", "0:a", "-vn", "-sn", "-dn", "-map_metadata", "-1",
      "-ac", "1", "-ar", String(SAMPLE_RATE), "-sample_fmt", "s16",
      "-threads", "1", "-c:a", "pcm_s16le", "-f", "s16le",
      "-t", String((index + 1) * COMPRESSED_PART_SECONDS + 1), "pipe:1"];
    const chunk = Buffer.alloc(end - captureStart);
    let decoded = 0;
    let stored = 0;
    // Drop the entire environment (especially provider/store/database secrets).
    const child = spawn(executable, args, { cwd: directory, env: { NODE_ENV: "production", LANG: "C", LC_ALL: "C", HOME: directory, TMPDIR: directory },
      stdio: ["ignore", "pipe", "ignore", handle.fd], windowsHide: true });
    let timedOut = false;
    let overflow = false;
    const timeout = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, DECODE_TIMEOUT_MS);
    try {
      const code = await new Promise<number | null>((resolve, reject) => {
        child.once("error", reject);
        child.once("close", resolve);
        child.stdout!.on("data", (data: Buffer) => {
          const next = decoded + data.length;
          if (next > limit) { overflow = true; child.kill("SIGKILL"); return; }
          const overlapStart = Math.max(captureStart, decoded);
          const overlapEnd = Math.min(end, next);
          if (overlapEnd > overlapStart) {
            data.copy(chunk, stored, overlapStart - decoded, overlapEnd - decoded);
            stored += overlapEnd - overlapStart;
          }
          decoded = next;
        });
      }).catch(() => null);
      if (timedOut || overflow || code !== 0 || decoded % 2 || stored !== Math.min(end - captureStart, Math.max(0, decoded - captureStart)) || stored === 0) failed();
      if (decoded <= start) failed();
      const last = decoded <= end;
      if (!last && end >= MAX_COMPRESSED_RECORDING_SECONDS * BYTES_PER_SECOND) {
        throw new Error("A compressed recording exceeds the four-hour safe preparation limit. Split the original into complete recordings; no partial draft was published.");
      }
      const firstFrame = index === 0 ? 0 : quietCut(chunk, start - captureStart);
      const lastFrame = last ? stored : quietCut(chunk, end - captureStart);
      if (lastFrame <= firstFrame) failed();
      return { audio: { bytes: wave(chunk.subarray(firstFrame, lastFrame)), fileName: `meeting-part-${index + 1}.wav`, contentType: "audio/wav" }, last };
    } finally {
      clearTimeout(timeout);
      if (child.exitCode === null && child.signalCode === null && !child.killed) child.kill("SIGKILL");
    }
  } finally {
    await handle?.close();
    await rm(directory, { recursive: true, force: true });
  }
}
