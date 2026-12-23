// Synthetic-only, no database/session/notification calls and no secret output.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
import { isVisionMeetingAISyntheticVerificationConfigured, transcribeVisionMeetingAudio, generateVisionMeetingDraft } from "@/lib/vision-meeting-ai";
import { isVisionMeetingStorageWritable, savePrivateVisionMeetingRecording, readPrivateVisionMeetingRecording, deletePrivateVisionMeetingRecording } from "@/lib/vision-meeting-private-storage";
import { validRecording } from "@/lib/vision-meeting-policy";

let phase = "config";
function silentWave(minutes: number) {
  const dataSize = minutes * 60 * 8000 * 2;
  const bytes = Buffer.alloc(44 + dataSize);
  bytes.write("RIFF", 0); bytes.writeUInt32LE(36 + dataSize, 4);
  bytes.write("WAVE", 8); bytes.write("fmt ", 12); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24); bytes.writeUInt32LE(16000, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36); bytes.writeUInt32LE(dataSize, 40);
  return bytes;
}
async function verifyStorage(name: string, type: string, bytes: Buffer) {
  assert(validRecording({ size: bytes.length, type }));
  const ref = await savePrivateVisionMeetingRecording({ meetingId: "synthetic-qa-" + randomUUID(), fileName: name, contentType: type, bytes });
  try {
    assert(ref.startsWith("private://vision-meetings/"));
    const readBack = await readPrivateVisionMeetingRecording(ref);
    assert(readBack && readBack.equals(bytes));
  } finally {
    await deletePrivateVisionMeetingRecording(ref);
  }
  assert.equal(await readPrivateVisionMeetingRecording(ref), null);
}
async function main() {
  assert.equal(process.env.VERCEL_ENV, "preview");
  assert.equal(process.env.VERCEL_PROJECT_ID, "prj_az3VbB3GI1BDSQEA1KC1dBwVKRfm");
  assert.equal(process.env.ASK_SHEPHERD_MEETING_INTELLIGENCE_VERIFIED, "0");
  assert.equal(process.env.DATABASE_URL, undefined);
  assert(isVisionMeetingAISyntheticVerificationConfigured());
  assert(isVisionMeetingStorageWritable());
  console.log("QA_CONFIG_OK");
  const voice = await readFile("scripts/fixtures/vision-staging-synthetic.mp3");
  phase = "storage_short";
  await verifyStorage("synthetic-speech.mp3", "audio/mpeg", voice);
  console.log("QA_STORAGE_SHORT_OK");
  phase = "storage_30min";
  await verifyStorage("synthetic-30min.wav", "audio/wav", silentWave(30));
  console.log("QA_STORAGE_30MIN_OK");
  phase = "storage_60min";
  await verifyStorage("synthetic-60min.wav", "audio/wav", silentWave(60));
  console.log("QA_STORAGE_60MIN_OK");
  phase = "transcript";
  const transcribed = await transcribeVisionMeetingAudio({ bytes: voice, fileName: "synthetic-speech.mp3", contentType: "audio/mpeg" });
  assert(/check\s*list/i.test(transcribed.transcript));
  assert(/operations/i.test(transcribed.transcript));
  console.log("QA_TRANSCRIPT_OK");
  phase = "draft";
  const draft = await generateVisionMeetingDraft({ transcript: transcribed.transcript, meetingTitle: "Fictional Operations QA", meetingOn: "2026-12-20", knownMinistries: ["operations"] });
  assert(draft.minutesMarkdown.length > 40 && draft.executiveSummary.length > 0);
  assert(draft.decisions.length > 0 && draft.actionItems.length > 0);
  assert(draft.actionItems.some(item => /check\s*list/i.test(item.title + " " + item.detail)));
  console.log("QA_DRAFT_OK");
  console.log("QA_COMPLETE");
}
main().catch(error => {
  const status = error instanceof Error ? error.message.match(/provider_http_([1-5][0-9]{2})/)?.[1] : undefined;
  console.log("QA_FAILED " + phase + (status ? " HTTP_" + status : ""));
  process.exitCode = 1;
});
