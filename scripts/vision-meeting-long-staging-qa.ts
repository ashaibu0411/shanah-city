// Manually invoked in the isolated staging Preview only; never from app runtime.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  isVisionMeetingAISyntheticVerificationConfigured, transcribeVisionMeetingAudio, generateVisionMeetingDraft,
} from "@/lib/vision-meeting-ai";
import {
  isVisionMeetingStorageWritable, savePrivateVisionMeetingRecording,
  readPrivateVisionMeetingRecording, deletePrivateVisionMeetingRecording,
} from "@/lib/vision-meeting-private-storage";
import { validRecording } from "@/lib/vision-meeting-policy";

const sampleRate = 8000;
let phase = "guard";

function fixtureWave(minutes: number, opening: Buffer, boundary: Buffer, closing: Buffer) {
  const length = minutes * 60 * sampleRate;
  const bytes = Buffer.alloc(44 + length, 128);
  bytes.write("RIFF", 0); bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24); bytes.writeUInt32LE(sampleRate, 28);
  bytes.writeUInt16LE(1, 32); bytes.writeUInt16LE(8, 34);
  bytes.write("data", 36); bytes.writeUInt32LE(length, 40);
  // Offline synthesized speech, not actual meeting audio. Include voiced
  // material in each ten-minute interval and spanning nominal split points.
  for (let seconds = 20; seconds < minutes * 60; seconds += 600) {
    opening.copy(bytes, 44 + seconds * sampleRate);
  }
  for (let seconds = 598; seconds < minutes * 60; seconds += 600) {
    boundary.copy(bytes, 44 + seconds * sampleRate);
  }
  closing.copy(bytes, 44 + (minutes * 60 - 15) * sampleRate);
  return bytes;
}

async function main() {
  assert.equal(process.env.VERCEL, "1");
  assert.equal(process.env.VERCEL_ENV, "preview");
  assert.equal(process.env.VERCEL_PROJECT_ID, "prj_az3VbB3GI1BDSQEA1KC1dBwVKRfm");
  assert.equal(process.env.VERCEL_PROJECT_NAME, "shanah-city-staging");
  assert.equal(process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED, "0");
  assert.equal(process.env.VISION_MEETING_REQUIRE_STORE_ID, "1");
  assert.equal(process.env.DATABASE_URL, undefined);
  assert.equal(process.env.DIRECT_URL, undefined);
  assert(process.env.VISION_MEETING_BLOB_STORE_ID?.trim());
  assert(process.env.VISION_MEETING_BLOB_READ_WRITE_TOKEN?.trim());
  assert(isVisionMeetingAISyntheticVerificationConfigured());
  assert(isVisionMeetingStorageWritable());
  console.log("QA_LONG_GUARD_OK");
  const [opening, boundary, closing] = await Promise.all([
    readFile("scripts/fixtures/vision-qa-opening.pcm"),
    readFile("scripts/fixtures/vision-qa-boundary.pcm"),
    readFile("scripts/fixtures/vision-qa-closing.pcm"),
  ]);
  for (const minutes of [30, 60, 120]) {
    phase = `storage_${minutes}`;
    const bytes = fixtureWave(minutes, opening, boundary, closing);
    const fileName = `synthetic-voiced-${minutes}min.wav`;
    const contentType = "audio/wav";
    assert(validRecording({ size: bytes.length, type: contentType }));
    const ref = await savePrivateVisionMeetingRecording({
      meetingId: "synthetic-long-qa-" + randomUUID(), fileName, contentType, bytes,
    });
    let readBack: Buffer | null = null;
    try {
      assert(ref.startsWith("private://vision-meetings/"));
      readBack = await readPrivateVisionMeetingRecording(ref);
      assert(readBack?.equals(bytes));
    } finally {
      await deletePrivateVisionMeetingRecording(ref);
    }
    assert.equal(await readPrivateVisionMeetingRecording(ref), null);
    assert(readBack);
    console.log(`QA_LONG_STORAGE_${minutes}_OK`);
    phase = `transcript_${minutes}`;
    const result = await transcribeVisionMeetingAudio({ bytes: readBack, fileName, contentType });
    assert.equal(result.model, "gpt-transcribe");
    assert((result.transcript.match(/blue\s+lantern/gi) || []).length >= minutes / 10);
    assert((result.transcript.match(/copper\s+bridge/gi) || []).length >= minutes / 10 - 1);
    assert(/silver\s+garden/i.test(result.transcript));
    console.log(`QA_LONG_TRANSCRIPT_${minutes}_OK`);
    phase = `draft_${minutes}`;
    const draft = await generateVisionMeetingDraft({
      transcript: result.transcript, meetingTitle: "Synthetic operations QA",
      meetingOn: "2026-12-22", knownMinistries: ["operations"],
    });
    assert.equal(draft.transcript, result.transcript);
    assert(draft.minutesMarkdown.length > 40 && draft.executiveSummary.length > 0);
    assert(/blue\s+lantern/i.test(draft.decisions.join(" ")));
    assert(/copper\s+bridge/i.test(draft.decisions.join(" ")));
    assert(/silver\s+garden/i.test(draft.decisions.join(" ")));
    assert(draft.actionItems.some(item => /check\s*list/i.test(item.title + " " + item.detail)));
    assert(draft.actionItems.some(item => /garden\s+plan/i.test(item.title + " " + item.detail)));
    console.log(`QA_LONG_DRAFT_${minutes}_OK`);
  }
  console.log("QA_LONG_COMPLETE");
}

main().catch(error => {
  // Only fixed phase labels and safe HTTP status, no transcript, path or key.
  const status = error instanceof Error ? error.message.match(/provider_http_([1-5][0-9]{2})/)?.[1] : undefined;
  console.log("QA_LONG_FAILED " + phase + (status ? " HTTP_" + status : ""));
  process.exitCode = 1;
});
