// QA-only branch; actual provider and dedicated private staging Blob, no DB or live accounts.
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { open, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { BlobNotFoundError, head } from "@vercel/blob";
import { put as clientPut } from "@vercel/blob/client";
import { directRecordingRef } from "@/lib/vision-meeting-upload-policy";
import { visionMeetingDecoderPath, COMPRESSED_PART_SECONDS } from "@/lib/vision-meeting-compressed-audio";
import { DIRECT_RECORDING_TOKEN_MS, MAX_INLINE_RECORDING_BYTES, MAX_TRANSCRIPTION_BYTES, validRecording } from "@/lib/vision-meeting-policy";
import { isVisionMeetingAIConfigured, isVisionMeetingAISyntheticVerificationConfigured, transcribeVisionMeetingPart, generateVisionMeetingDraft } from "@/lib/vision-meeting-ai";
import { createTranscriptionCheckpoint, prepareBoundedTranscriptionPart, parseTranscriptionCheckpoint, appendTranscriptionPart, nextTranscriptionRecording, completeTranscription } from "@/lib/vision-meeting-transcription-checkpoint";
import { isVisionMeetingStorageWritable, isDirectVisionMeetingUploadConfigured, createDirectVisionMeetingUploadToken, inspectDirectVisionMeetingUpload, readPrivateVisionMeetingRecording, deleteExpiredDirectVisionMeetingUpload } from "@/lib/vision-meeting-private-storage";

const markers = ["amber lantern","silver compass","marble bridge","copper basket","violet ribbon","cedar notebook","golden kettle","green telescope","crimson envelope","blue umbrella","white anchor","ivory feather","orange suitcase","bronze mirror","purple candle"];
const voices = ["opening","discussion_a","discussion_b","discussion_c","closing",...markers.map((_, index) => "marker_" + index)];
const bytesPerSecond = 32_000;
let phase = "config";
let duration = 0;
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function ffmpeg(args: string[], cwd: string, capture = false) {
  const result = spawnSync(visionMeetingDecoderPath(), ["-hide_banner","-loglevel","error","-nostdin",...args], {
    cwd, env: { NODE_ENV: "production", LANG: "C", LC_ALL: "C", HOME: cwd, TMPDIR: cwd },
    stdio: ["ignore", capture ? "pipe" : "ignore", "ignore"], timeout: 180_000, maxBuffer: 2_000_000,
  });
  assert.equal(result.status, 0);
  if (capture) { assert(result.stdout?.length && result.stdout.length % 2 === 0); return result.stdout; }
}
async function loadVoices(directory: string) {
  const clips = new Map<string, Buffer>();
  for (const voice of voices) {
    const pcm = ffmpeg(["-i", join(process.cwd(),"scripts","fixtures","vision-long-qa",voice+".mp3"),"-map","0:a","-ac","1","-ar","16000","-c:a","pcm_s16le","-f","s16le","pipe:1"], directory, true)!;
    assert(pcm.length < 25 * bytesPerSecond);
    clips.set(voice, pcm);
  }
  return clips;
}
async function generateMeeting(minutes: number, directory: string, clips: Map<string, Buffer>) {
  const raw = join(directory, "meeting-" + minutes + ".pcm");
  const encoded = join(directory, "meeting-" + minutes + ".mp3");
  const total = minutes * 60 * bytesPerSecond;
  const handle = await open(raw, "wx", 0o600);
  const intervals: Array<{start:number;end:number}> = [];
  let voiced = 0;
  async function place(name: string, seconds: number) {
    const bytes = clips.get(name)!;
    const start = Math.round(seconds * bytesPerSecond / 2) * 2;
    const end = start + bytes.length;
    assert(start >= 0 && end <= total);
    assert(intervals.every(interval => end <= interval.start || start >= interval.end));
    intervals.push({ start, end });
    const written = await handle.write(bytes, 0, bytes.length, start);
    assert.equal(written.bytesWritten, bytes.length);
    voiced += bytes.length;
  }
  try {
    // Sparse PCM file is zero-filled between real synthesized speech. Two voices
    // speak throughout every minute; all eight-minute boundaries have a distinct
    // phrase spanning the grid, and the final item is spoken near the end.
    await handle.truncate(total);
    const discussion = ["discussion_a","discussion_b","discussion_c"];
    await place("opening", 2);
    await place("discussion_b", 21);
    await place("marker_0", 46);
    for (let minute = 1; minute < minutes; minute++) {
      await place(discussion[minute % 3]!, minute * 60 + 12);
      if (minute === minutes - 1) await place("closing", minute * 60 + 42);
      else await place(discussion[(minute + 1) % 3]!, minute * 60 + 34);
    }
    for (let index = 1; index < Math.ceil(minutes * 60 / COMPRESSED_PART_SECONDS); index++) {
      await place("marker_" + index, index * COMPRESSED_PART_SECONDS - 3.5);
    }
    assert(voiced / total >= 0.45);
  } finally { await handle.close(); }
  try {
    // 64 kbit/s deliberately creates >20 MB recordings for 60 and 120 min,
    // while the 30 minute case tests duration-based segmentation below 20 MB.
    ffmpeg(["-f","s16le","-ar","16000","-ac","1","-i",raw,"-c:a","libmp3lame","-b:a","64k","-y",encoded],directory);
    const bytes = await readFile(encoded);
    assert(validRecording({ size: bytes.length, type: "audio/mpeg" }));
    assert.equal(bytes.length > MAX_TRANSCRIPTION_BYTES, minutes >= 60);
    return bytes;
  } finally { await rm(raw, {force:true}); await rm(encoded, {force:true}); }
}
async function runCase(minutes: number, directory: string, clips: Map<string, Buffer>) {
  duration = minutes; phase = "input";
  const bytes = await generateMeeting(minutes, directory, clips);
  console.log("QA_INPUT_" + minutes + "MIN_OK");
  phase = "storage";
  const fileName = "synthetic-operations-" + minutes + "min.mp3";
  const id = randomUUID();
  const contentType = "audio/mpeg";
  const ref = directRecordingRef(id, contentType, randomUUID());
  const recording = { id, storageRef: ref, contentType, byteLength: bytes.length };
  try {
    // The exact scoped-token multipart path used by the browser. No DB rows,
    // credential logs or live accounts. Only the guarded private preview store.
    assert(bytes.length > MAX_INLINE_RECORDING_BYTES);
    assert.equal(await inspectDirectVisionMeetingUpload(recording), "missing");
    const authorization = await createDirectVisionMeetingUploadToken({ ...recording, validUntil: Date.now() + DIRECT_RECORDING_TOKEN_MS });
    const result = await clientPut(authorization.pathname, new File([new Uint8Array(bytes)], fileName, { type: contentType }), {
      token: authorization.clientToken, access: "private", contentType, multipart: true,
    });
    assert.equal(result.pathname, authorization.pathname);
    assert.equal(await inspectDirectVisionMeetingUpload(recording), "ready");
    assert.equal(await inspectDirectVisionMeetingUpload({ ...recording, byteLength: bytes.length - 1 }), "mismatch");
    console.log("QA_DIRECT_UPLOAD_" + minutes + "MIN_OK");
    assert(ref.startsWith("private://vision-meetings/"));
    const readBack = await readPrivateVisionMeetingRecording(ref);
    assert(readBack && readBack.length === bytes.length && digest(readBack) === digest(bytes));
    console.log("QA_STORAGE_" + minutes + "MIN_OK");
    phase = "transcript";
    const source = { id: "synthetic-" + minutes, storageRef: ref, fileName, contentType:"audio/mpeg", byteLength: readBack.length };
    let checkpoint = createTranscriptionCheckpoint([source]);
    let pcmBytes = 0;
    while (nextTranscriptionRecording(checkpoint)) {
      const part = await prepareBoundedTranscriptionPart(checkpoint, source, readBack);
      assert(part.audio.bytes.length > 44 && part.audio.bytes.length <= MAX_TRANSCRIPTION_BYTES);
      assert.equal(part.identity.index, checkpoint.parts.length);
      pcmBytes += part.audio.bytes.length - 44;
      const speech = await transcribeVisionMeetingPart(part.audio, part.identity.index + 1);
      // Be explicit: actual provider request, not a mocked transcript.
      checkpoint = parseTranscriptionCheckpoint(JSON.parse(JSON.stringify(appendTranscriptionPart(checkpoint, {
        ...part.identity, transcript: speech.transcript, model: speech.model,
      }))));
      console.log("QA_PART_" + minutes + "MIN_" + String(checkpoint.parts.length).padStart(2,"0") + "_OK");
    }
    assert.equal(checkpoint.parts.length, Math.ceil(minutes * 60 / COMPRESSED_PART_SECONDS));
    assert(Math.abs(pcmBytes / bytesPerSecond - minutes * 60) <= 1);
    const completed = completeTranscription(checkpoint);
    const transcript = normalize(completed.transcript);
    for (const word of ["blue checklist","paper folders","yellow calendar","red binder",...markers.slice(0,checkpoint.parts.length)]) {
      assert(transcript.includes(word));
    }
    console.log("QA_TRANSCRIPT_" + minutes + "MIN_OK");
    phase = "draft";
    const draft = await generateVisionMeetingDraft({ transcript: completed.transcript, meetingTitle: "Fictional Operations QA", meetingOn: "2027-01-10", knownMinistries: ["operations"] });
    assert(draft.minutesMarkdown.length > 40 && draft.executiveSummary.length > 0);
    const decisions = normalize(draft.decisions.join(" "));
    const minutesText = normalize(draft.minutesMarkdown);
    for (const word of ["blue checklist","yellow calendar"]) { assert(decisions.includes(word)); assert(minutesText.includes(word)); }
    for (const [word,due] of [["paper folders","2027-01-15"],["red binder","2027-01-20"]]) {
      assert(minutesText.includes(word!));
      assert(draft.actionItems.some(item => normalize(item.title + " " + item.detail).includes(word!) && item.suggestedDueDate === due));
    }
    console.log("QA_DRAFT_" + minutes + "MIN_OK");
  } finally {
    const priorPhase = phase;
    phase = "cleanup";
    // This QA-only script is the sole holder of the generated upload token.
    // No concurrent client/reservation exists, so immediate cleanup is safe.
    await deleteExpiredDirectVisionMeetingUpload(recording);
    const pathname = ref.slice("private://vision-meetings/".length);
    await assert.rejects(() => head(pathname,{token:process.env.VISION_MEETING_BLOB_READ_WRITE_TOKEN!,storeId:process.env.VISION_MEETING_BLOB_STORE_ID!}), err => err instanceof BlobNotFoundError);
    console.log("QA_CLEANUP_" + minutes + "MIN_OK");
    phase = priorPhase;
  }
}
async function main() {
  assert.equal(process.env.VERCEL_ENV,"preview");
  assert.equal(process.env.VERCEL_PROJECT_ID,"prj_az3VbB3GI1BDSQEA1KC1dBwVKRfm");
  assert.equal(process.env.VERCEL_GIT_COMMIT_REF,"codex/vision-ai-long-staging-verification");
  assert.equal(process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED,"0");
  for (const key of ["DATABASE_URL","DIRECT_URL","DIRECT_DATABASE_URL"]) assert.equal(process.env[key],undefined);
  assert(isVisionMeetingAISyntheticVerificationConfigured() && !isVisionMeetingAIConfigured());
  assert(isVisionMeetingStorageWritable() && isDirectVisionMeetingUploadConfigured());
  console.log("QA_CONFIG_OK");
  const directory = await mkdtemp(join(tmpdir(),"vision-long-qa-"));
  try {
    const clips = await loadVoices(directory);
    for (const minutes of [30,60,120]) await runCase(minutes,directory,clips);
  } finally { await rm(directory,{recursive:true,force:true}); }
  console.log("QA_COMPLETE");
}
main().catch(error => {
  const status = error instanceof Error ? error.message.match(/provider_http_([1-5][0-9]{2})/)?.[1] : undefined;
  console.log("QA_FAILED " + phase + "_" + duration + (status ? " HTTP_" + status : ""));
  process.exitCode = 1;
});
