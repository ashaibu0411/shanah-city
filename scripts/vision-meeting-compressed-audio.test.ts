import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_TRANSCRIPTION_BYTES } from "../src/lib/vision-meeting-policy";
import { COMPRESSED_PART_SECONDS, visionMeetingDecoderPath } from "../src/lib/vision-meeting-compressed-audio";
import { createTranscriptionCheckpoint, parseTranscriptionCheckpoint, prepareBoundedTranscriptionPart,
  appendTranscriptionPart, nextTranscriptionRecording, completeTranscription } from "../src/lib/vision-meeting-transcription-checkpoint";

async function fullPcmDigest(path: string) {
  const hash = createHash("sha256");
  let bytes = 0;
  const child = spawn(visionMeetingDecoderPath(), ["-hide_banner", "-loglevel", "error", "-nostdin",
    "-xerror", "-threads", "1", "-i", path, "-map", "0:a", "-ac", "1", "-ar", "16000",
    "-sample_fmt", "s16", "-threads", "1", "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1"],
    { stdio: ["ignore", "pipe", "ignore"], env: { NODE_ENV: "production", LANG: "C" } });
  child.stdout.on("data", (chunk: Buffer) => { bytes += chunk.length; hash.update(chunk); });
  const status = await new Promise<number | null>((resolve, reject) => {
    child.once("error", reject); child.once("close", resolve);
  });
  assert.equal(status, 0);
  return { bytes, digest: hash.digest("hex") };
}

async function check(path: string, type: string, expectedParts: number, oversized = false) {
  const bytes = await readFile(path);
  if (oversized) assert.ok(bytes.length > MAX_TRANSCRIPTION_BYTES);
  const source = { id: "synthetic", storageRef: "test-storage", fileName: "synthetic-audio", contentType: type, byteLength: bytes.length };
  let checkpoint = createTranscriptionCheckpoint([source]);
  let length = 0;
  let parts = 0;
  const hash = createHash("sha256");
  while (nextTranscriptionRecording(checkpoint)) {
    const prepared = await prepareBoundedTranscriptionPart(checkpoint, source, bytes);
    const part = prepared.audio.bytes;
    const pcm = part.subarray(44);
    assert.equal(prepared.audio.contentType, "audio/wav");
    assert.ok(part.length <= MAX_TRANSCRIPTION_BYTES);
    length += pcm.length;
    hash.update(pcm);
    parts++;
    // Restart on the first completed part. The next part comes from the
    // immutable recording and persisted cursor, not mutable browser state.
    checkpoint = parseTranscriptionCheckpoint(JSON.parse(JSON.stringify(appendTranscriptionPart(checkpoint, {
      ...prepared.identity, transcript: "Synthetic marker " + parts, model: "mock-model",
    }))));
  }
  const reference = await fullPcmDigest(path);
  assert.equal(length, reference.bytes, "no missing or duplicated normalized frames");
  assert.equal(hash.digest("hex"), reference.digest, "PCM matches complete decode byte for byte");
  assert.equal(parts, expectedParts);
  assert.ok(completeTranscription(checkpoint).transcript.includes("Synthetic marker " + parts));
}

async function main() {
  const directory = await mkdtemp(join(tmpdir(), "vision-compressed-fixture-"));
  try {
    const fixtures = [
      { extension: "mp3", type: "audio/mpeg", codec: "libmp3lame", bitrate: "320k", seconds: COMPRESSED_PART_SECONDS + 60, parts: 2, oversized: true },
      { extension: "webm", type: "audio/webm", codec: "libopus", bitrate: "64k", seconds: 2, parts: 1 },
      { extension: "m4a", type: "audio/m4a", codec: "aac", bitrate: "64k", seconds: 2, parts: 1 },
      { extension: "ogg", type: "audio/ogg", codec: "libopus", bitrate: "64k", seconds: 2, parts: 1 },
      { extension: "aac", type: "audio/aac", codec: "aac", bitrate: "64k", seconds: 2, parts: 1 },
    ];
    for (const fixture of fixtures) {
      const path = join(directory, "fixture." + fixture.extension);
      // No provider, database, real user data, network or external input.
      const result = spawnSync(visionMeetingDecoderPath(), ["-hide_banner", "-loglevel", "error", "-nostdin",
        "-f", "lavfi", "-i", `sine=frequency=440:sample_rate=44100:duration=${fixture.seconds}`,
        "-c:a", fixture.codec, "-b:a", fixture.bitrate, "-y", path], { env: { NODE_ENV: "production", LANG: "C" }, stdio: "ignore", timeout: 60_000 });
      assert.equal(result.status, 0, `fixture generation failed: ${fixture.extension}`);
      await check(path, fixture.type, fixture.parts, fixture.oversized);
    }
    const damaged = Buffer.alloc(MAX_TRANSCRIPTION_BYTES + 1);
    const source = { id: "bad", storageRef: "test", fileName: "bad.webm", contentType: "audio/webm", byteLength: damaged.length };
    await assert.rejects(prepareBoundedTranscriptionPart(createTranscriptionCheckpoint([source]), source, damaged), /decoded safely/);
    console.log("vision-meeting-compressed-audio.test.ts OK (real local decoder; synthetic tones and mocked transcript markers only)");
  } finally { await rm(directory, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
