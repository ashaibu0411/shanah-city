import { createHash } from "node:crypto";
import { MAX_MEETING_TRANSCRIPT_CHARS, MAX_RECORDING_BYTES, MAX_TRANSCRIPTION_BYTES, MEETING_PROCESSING_RECOVERY_MS, validRecording } from "@/lib/vision-meeting-policy";
import { decodeVisionMeetingCompressedPart } from "@/lib/vision-meeting-compressed-audio";
import { visionMeetingTranscriptionParts, isVisionMeetingWave } from "@/lib/vision-meeting-audio-segments";

export type TranscriptionRecording = {
  id: string;
  storageRef: string;
  fileName: string;
  contentType: string;
  byteLength: number;
};
type CompletedPart = {
  recordingId: string;
  index: number;
  last: boolean;
  recordingHash: string;
  transcript: string;
  model: string;
};
export type TranscriptionCheckpoint = {
  version: 1;
  recordings: TranscriptionRecording[];
  parts: CompletedPart[];
};
const MAX_PARTS = 400;

function invalid(): never {
  throw new Error("The transcription checkpoint is invalid. No partial draft was published.");
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}

function str(value: unknown, max: number, allowEmpty = false): string {
  if (typeof value !== "string" || value.length > max || (!allowEmpty && !value.trim())) invalid();
  return value;
}

function count(value: unknown, max: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > max) invalid();
  return value;
}

function recording(value: unknown): TranscriptionRecording {
  const row = record(value);
  const result = {
    id: str(row.id, 100),
    storageRef: str(row.storageRef, 2048),
    fileName: str(row.fileName, 255),
    contentType: str(row.contentType, 160),
    byteLength: count(row.byteLength, MAX_RECORDING_BYTES),
  };
  if (!validRecording({ size: result.byteLength, type: result.contentType })) invalid();
  return result;
}

/** Explicitly project private checkpoint fields; never spread this into a response. */
export function createTranscriptionCheckpoint(recordings: TranscriptionRecording[]): TranscriptionCheckpoint {
  if (!recordings.length || recordings.length > 12) invalid();
  const sources = recordings.map(recording);
  if (new Set(sources.map((entry) => entry.id)).size !== sources.length) invalid();
  return { version: 1, recordings: sources, parts: [] };
}

function nextPosition(checkpoint: TranscriptionCheckpoint) {
  let recordingIndex = 0;
  let partIndex = 0;
  let recordingHash: string | undefined;
  for (const part of checkpoint.parts) {
    if (checkpoint.recordings[recordingIndex]?.id !== part.recordingId || part.index !== partIndex ||
        (recordingHash && recordingHash !== part.recordingHash)) invalid();
    recordingHash = part.recordingHash;
    if (part.last) {
      recordingIndex++;
      partIndex = 0;
      recordingHash = undefined;
    } else {
      partIndex++;
    }
  }
  return { recordingIndex, partIndex, recordingHash };
}

function combine(checkpoint: TranscriptionCheckpoint): string {
  const joined = checkpoint.recordings.map((source) => {
    const pieces = checkpoint.parts.filter((part) => part.recordingId === source.id);
    if (!pieces.length) return "";
    const speech = pieces.map((part) => part.transcript).join("\n\n");
    return checkpoint.recordings.length > 1 ? `Segment: ${source.fileName}\n${speech}` : speech;
  }).filter(Boolean).join("\n\n");
  if (joined.length > MAX_MEETING_TRANSCRIPT_CHARS) {
    throw new Error("The full transcript exceeds the current analysis capacity. No partial draft was published.");
  }
  return joined;
}

/** Validate database JSON instead of trusting unchecked cursor positions or provider output. */
export function parseTranscriptionCheckpoint(value: unknown): TranscriptionCheckpoint {
  const input = record(value);
  if (input.version !== 1 || !Array.isArray(input.recordings) || !Array.isArray(input.parts) ||
      input.parts.length > MAX_PARTS) invalid();
  const checkpoint = createTranscriptionCheckpoint(input.recordings.map(recording));
  checkpoint.parts = input.parts.map((value) => {
    const row = record(value);
    const recordingHash = str(row.recordingHash, 64);
    if (!/^[a-f0-9]{64}$/.test(recordingHash) || typeof row.last !== "boolean") invalid();
    return {
      recordingId: str(row.recordingId, 100),
      index: count(row.index, MAX_PARTS),
      last: row.last,
      recordingHash,
      transcript: str(row.transcript, MAX_MEETING_TRANSCRIPT_CHARS, true),
      model: str(row.model, 160),
    };
  });
  nextPosition(checkpoint);
  combine(checkpoint);
  return checkpoint;
}

export function transcriptionProgress(checkpoint: TranscriptionCheckpoint) {
  const { recordingIndex } = nextPosition(checkpoint);
  return { completedRecordings: recordingIndex, totalRecordings: checkpoint.recordings.length,
    completedParts: checkpoint.parts.length, readyForAnalysis: recordingIndex === checkpoint.recordings.length };
}

export function nextTranscriptionRecording(checkpoint: TranscriptionCheckpoint): TranscriptionRecording | null {
  return checkpoint.recordings[nextPosition(checkpoint).recordingIndex] ?? null;
}

export function sameTranscriptionRecording(expected: TranscriptionRecording, current: TranscriptionRecording) {
  return expected.id === current.id && expected.storageRef === current.storageRef &&
    expected.fileName === current.fileName && expected.contentType === current.contentType &&
    expected.byteLength === current.byteLength;
}

/** A worker handles one bounded part. After a restart it derives the same next
 * part from the same immutable bytes; a changed/missing object fails closed. */
function validateSourcePosition(checkpoint: TranscriptionCheckpoint, current: TranscriptionRecording, bytes: Buffer) {
  const position = nextPosition(checkpoint);
  const expected = checkpoint.recordings[position.recordingIndex];
  if (!expected || !sameTranscriptionRecording(expected, current) || bytes.length !== expected.byteLength) {
    throw new Error("The selected recording has changed or is incomplete. No partial draft was published.");
  }
  const recordingHash = createHash("sha256").update(bytes).digest("hex");
  if (position.recordingHash && position.recordingHash !== recordingHash) {
    throw new Error("The selected recording has changed since transcription started. No partial draft was published.");
  }
  return { position, recordingHash };
}

export function prepareTranscriptionPart(checkpoint: TranscriptionCheckpoint, current: TranscriptionRecording, bytes: Buffer) {
  const { position, recordingHash } = validateSourcePosition(checkpoint, current, bytes);
  const parts = visionMeetingTranscriptionParts({ bytes, fileName: current.fileName, contentType: current.contentType });
  try {
    let part = parts.next();
    for (let index = 0; index < position.partIndex && !part.done; index++) part = parts.next();
    if (part.done || part.value.bytes.length > MAX_TRANSCRIPTION_BYTES) invalid();
    const last = Boolean(parts.next().done);
    return { audio: part.value, identity: { recordingId: current.id, index: position.partIndex, recordingHash, last } };
  } finally {
    parts.return(undefined);
  }
}

/** Use the same bounded source path in production and isolated provider verification. */
export async function prepareBoundedTranscriptionPart(checkpoint: TranscriptionCheckpoint, current: TranscriptionRecording, bytes: Buffer) {
  if (isVisionMeetingWave({ bytes, fileName: current.fileName, contentType: current.contentType })) {
    return prepareTranscriptionPart(checkpoint, current, bytes);
  }
  const { position, recordingHash } = validateSourcePosition(checkpoint, current, bytes);
  const result = await decodeVisionMeetingCompressedPart({ bytes, fileName: current.fileName, contentType: current.contentType }, position.partIndex);
  return { audio: result.audio, identity: { recordingId: current.id, index: position.partIndex, recordingHash, last: result.last } };
}

export function appendTranscriptionPart(checkpoint: TranscriptionCheckpoint, part: CompletedPart): TranscriptionCheckpoint {
  return parseTranscriptionCheckpoint({ ...checkpoint, parts: [...checkpoint.parts, part] });
}

export function completeTranscription(checkpoint: TranscriptionCheckpoint) {
  if (!transcriptionProgress(checkpoint).readyForAnalysis) {
    throw new Error("Transcription is incomplete. No partial draft was published.");
  }
  const transcript = combine(checkpoint);
  if (!checkpoint.parts.some((part) => part.transcript.trim())) {
    throw new Error("No speech was transcribed. No draft was published.");
  }
  return { transcript, models: [...new Set(checkpoint.parts.map((part) => part.model))] };
}

/** Only the worker with the exact current job and lease may publish progress. */
export function ownsTranscriptionJob(job: { id: string; leaseToken: string | null } | null, expectedId: string, token: string) {
  return Boolean(token && job && job.id === expectedId && job.leaseToken === token);
}
export function activeTranscriptionLease(leaseAt: Date | null, now = Date.now()) {
  return Boolean(leaseAt && (!Number.isFinite(leaseAt.getTime()) || now - leaseAt.getTime() < MEETING_PROCESSING_RECOVERY_MS));
}
