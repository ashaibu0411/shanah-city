export const MAX_RECORDING_BYTES = 100 * 1024 * 1024;
// Keep the function request safely below Vercel's 4.5 MB payload limit.
export const MAX_INLINE_RECORDING_BYTES = 3_500_000;
export const DIRECT_RECORDING_PENDING = "direct-pending";
export const DIRECT_RECORDING_CLEANUP = "direct-cleanup";
export const DIRECT_RECORDING_UNPUBLISHED = [DIRECT_RECORDING_PENDING, DIRECT_RECORDING_CLEANUP];
export const DIRECT_RECORDING_TOKEN_MS = 30 * 60 * 1000;
// A recording may emit a final chunk after stop(); leave headroom and always retain it.
export const CAPTURE_SOFT_LIMIT_BYTES = 95 * 1024 * 1024;
export const CAPTURE_TARGET_BITS_PER_SECOND = 20_000;
// More than the explicit 300s route budget: a stale worker cannot publish after recovery.
export const MEETING_PROCESSING_RECOVERY_MS = 15 * 60 * 1000;
export const PENDING_UPLOAD_CLEANUP_MS = 24 * 60 * 60 * 1000;

export type ProcessingState = { transcriptStatus: string; recordingStatus: string; updatedAt: Date };
export function isMeetingProcessing(state: Pick<ProcessingState, "transcriptStatus" | "recordingStatus">) {
  return state.transcriptStatus === "processing" || state.recordingStatus === "processing";
}
export function ownsMeetingProcessing(state: ProcessingState | null, lease: Date) {
  return Boolean(state && isMeetingProcessing(state) && state.updatedAt.getTime() === lease.getTime());
}
export function canRecoverMeetingProcessing(state: ProcessingState, now = Date.now()) {
  return isMeetingProcessing(state) && Number.isFinite(state.updatedAt.getTime()) &&
    now - state.updatedAt.getTime() >= MEETING_PROCESSING_RECOVERY_MS;
}
export function captureChunk<T extends { size: number }>(chunks: T[], total: number, chunk: T) {
  if (chunk.size > 0) { chunks.push(chunk); total += chunk.size; }
  return { total, shouldStop: total >= CAPTURE_SOFT_LIMIT_BYTES };
}
export function canCleanMissingPendingUpload(createdAt: Date, now = Date.now()) {
  return Number.isFinite(createdAt.getTime()) && now - createdAt.getTime() >= PENDING_UPLOAD_CLEANUP_MS;
}
export function pendingUploadCleanupAction(input: {
  createdAt: Date; now: number; retentionMs: number; blob: "ready" | "missing" | "mismatch";
}): "remove-empty" | "remove-expired-object" | "retain" {
  if (!canCleanMissingPendingUpload(input.createdAt, input.now)) return "retain";
  if (input.blob === "missing") return "remove-empty";
  if (input.blob === "ready" && input.now - input.createdAt.getTime() >= input.retentionMs) return "remove-expired-object";
  return "retain";
}
// Decimal bytes; reserve 5 MB below the provider's documented 25 MB file cap.
export const MAX_TRANSCRIPTION_BYTES = 20_000_000;
export function recordingNeedsTranscriptionPreparation(file: { size: number; type: string }) {
  return file.size > MAX_TRANSCRIPTION_BYTES && !/^audio\/(wav|x-wav)(;.*)?$/i.test(file.type);
}
export const MAX_MEETING_TRANSCRIPT_CHARS = 130_000;
export function validMeetingDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function canAssignMeetingAction(plan: { year: number; status: string } | null, assigned: boolean) {
  return Boolean(plan && plan.year === 2027 && plan.status === "approved" && assigned);
}
export function meetingActionPeriod(id: string) { return "meeting-" + id; }
export function validRecording(file: { size: number; type: string }) {
  return file.size > 0 && file.size <= MAX_RECORDING_BYTES && /^audio\/(webm|mp4|mpeg|wav|x-wav|ogg|aac|m4a|x-m4a)(;.*)?$/i.test(file.type);
}

export function participantHasUser(participants: unknown, userId: string) {
  if (!Array.isArray(participants)) return false;
  return participants.some((item) => {
    if (typeof item === "string") return item === userId;
    if (!item || typeof item !== "object") return false;
    const row = item as Record<string, unknown>;
    return row.userId === userId || row.id === userId || row.memberId === userId;
  });
}

export function canAccessMeeting(
  meeting: { createdById: string; ministryKey: string; participants: unknown },
  userId: string,
  isOwner: boolean,
) {
  if (isOwner) return true;
  if (meeting.ministryKey === "cares") return false;
  if (meeting.createdById === userId) return true;
  return participantHasUser(meeting.participants, userId);
}

