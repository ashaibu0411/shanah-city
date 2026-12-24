import assert from "node:assert/strict";
import { MAX_MEETING_TRANSCRIPT_CHARS, MAX_TRANSCRIPTION_BYTES, MEETING_PROCESSING_RECOVERY_MS } from "../src/lib/vision-meeting-policy";
import { createTranscriptionCheckpoint, parseTranscriptionCheckpoint, prepareTranscriptionPart,
  appendTranscriptionPart, nextTranscriptionRecording, transcriptionProgress,
  completeTranscription, ownsTranscriptionJob, activeTranscriptionLease } from "../src/lib/vision-meeting-transcription-checkpoint";

function wave(minutes: number) {
  const length = minutes * 60 * 8000;
  const bytes = Buffer.alloc(length + 44, 128);
  bytes.write("RIFF", 0); bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24); bytes.writeUInt32LE(8000, 28);
  bytes.writeUInt16LE(1, 32); bytes.writeUInt16LE(8, 34);
  bytes.write("data", 36); bytes.writeUInt32LE(length, 40);
  for (let offset = 44; offset < bytes.length; offset += 8000 * 60) bytes[offset] = 42;
  return bytes;
}
for (const minutes of [30, 60, 120]) {
  // Two sources ensure a resumed job honors selected order and recording boundaries.
  const sourceBytes = [wave(minutes / 2), wave(minutes / 2)];
  const recordings = sourceBytes.map((bytes, index) => ({
    id: "synthetic-" + index, fileName: "test-" + index + ".wav",
    storageRef: "private-test/" + index, contentType: "audio/wav", byteLength: bytes.length,
  }));
  let checkpoint = createTranscriptionCheckpoint(recordings);
  assert.throws(() => completeTranscription(checkpoint), /incomplete/);
  const offsets = [44, 44];
  let call = 0;
  for (let current = nextTranscriptionRecording(checkpoint); current; current = nextTranscriptionRecording(checkpoint)) {
    const index = recordings.findIndex((recording) => recording.id === current!.id);
    const bytes = sourceBytes[index];
    const part = prepareTranscriptionPart(checkpoint, current, bytes);
    assert.ok(part.audio.bytes.length <= MAX_TRANSCRIPTION_BYTES);
    const frames = part.audio.bytes.subarray(44, 44 + part.audio.bytes.readUInt32LE(40));
    assert.ok(frames.equals(bytes.subarray(offsets[index], offsets[index] + frames.length)));
    offsets[index] += frames.length;
    // Simulated crash before provider result persisted: exact same next part.
    const reloaded = parseTranscriptionCheckpoint(JSON.parse(JSON.stringify(checkpoint)));
    const retry = prepareTranscriptionPart(reloaded, current, bytes);
    assert.deepEqual(retry.identity, part.identity);
    assert.ok(retry.audio.bytes.equals(part.audio.bytes));
    const completed = { ...part.identity, transcript: "Mock spoken marker " + (++call), model: "gpt-transcribe" };
    checkpoint = appendTranscriptionPart(reloaded, completed);
    assert.throws(() => appendTranscriptionPart(checkpoint, completed), /invalid/);
    const progress = transcriptionProgress(checkpoint);
    assert.equal(progress.completedParts, call);
    assert.equal(progress.totalRecordings, 2);
    assert.ok(!JSON.stringify(progress).includes("private-test"));
    if (!part.identity.last) {
      const changed = Buffer.from(bytes);
      changed[changed.length - 1] = 0;
      assert.throws(() => prepareTranscriptionPart(checkpoint, current!, changed), /changed/);
    }
    assert.throws(() => prepareTranscriptionPart(reloaded, { ...current!, storageRef: "other" }, bytes), /changed/);
    checkpoint = parseTranscriptionCheckpoint(JSON.parse(JSON.stringify(checkpoint)));
  }
  assert.deepEqual(offsets, sourceBytes.map((bytes) => bytes.length));
  assert.equal(transcriptionProgress(checkpoint).readyForAnalysis, true);
  const completed = completeTranscription(checkpoint);
  for (let i = 1; i <= call; i++) assert.ok(completed.transcript.includes("Mock spoken marker " + i));
  assert.deepEqual(completed.models, ["gpt-transcribe"]);
  assert.throws(() => parseTranscriptionCheckpoint({ ...checkpoint, parts: checkpoint.parts.slice().reverse() }), /invalid/);
  assert.throws(() => parseTranscriptionCheckpoint({ ...checkpoint, parts: checkpoint.parts.map((p, i) => i ? p : { ...p, transcript: "a".repeat(MAX_MEETING_TRANSCRIPT_CHARS) }) }), /capacity/);
}
console.log("vision-meeting-transcription-checkpoint.test.ts OK (synthetic frames, no provider calls)");

const now = Date.now();
assert.equal(activeTranscriptionLease(null, now), false);
assert.equal(activeTranscriptionLease(new Date(now), now), true);
assert.equal(activeTranscriptionLease(new Date(now - MEETING_PROCESSING_RECOVERY_MS + 1), now), true);
assert.equal(activeTranscriptionLease(new Date(now - MEETING_PROCESSING_RECOVERY_MS), now), false);
assert.equal(activeTranscriptionLease(new Date(NaN), now), true);
assert.equal(ownsTranscriptionJob({id:"new",leaseToken:"lease-a"},"new","lease-a"), true);
assert.equal(ownsTranscriptionJob({id:"new",leaseToken:"lease-b"},"new","lease-a"), false);
assert.equal(ownsTranscriptionJob({id:"other",leaseToken:"lease-a"},"new","lease-a"), false);
assert.equal(ownsTranscriptionJob(null,"new","lease-a"), false);
