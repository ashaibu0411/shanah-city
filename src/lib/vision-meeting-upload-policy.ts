import { MAX_RECORDING_BYTES, validRecording, canAccessMeeting } from "@/lib/vision-meeting-policy";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav",
  "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/aac": "aac", "audio/m4a": "m4a", "audio/x-m4a": "m4a",
};

export function directRecordingId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function recordingUploadMetadata(input: { fileName?: unknown; contentType?: unknown; byteLength?: unknown }) {
  const { fileName, contentType, byteLength } = input;
  if (typeof fileName !== "string" || !fileName.trim() || fileName.length > 120 ||
      typeof contentType !== "string" || contentType.length > 120 ||
      typeof byteLength !== "number" || !Number.isSafeInteger(byteLength) || byteLength > MAX_RECORDING_BYTES) return null;
  const normalized = contentType.split(";")[0]!.trim().toLowerCase();
  if (!Object.hasOwn(EXTENSIONS, normalized) || !validRecording({ size: byteLength, type: normalized })) return null;
  return { fileName: fileName.trim(), contentType: normalized, byteLength };
}

export function directRecordingPath(id: string, contentType: string, nonce: string) {
  if (!directRecordingId(id) || !directRecordingId(nonce) || !Object.hasOwn(EXTENSIONS, contentType)) throw new Error("Invalid recording upload target.");
  return "vision/private/meetings/direct/" + id + "-" + nonce + "." + EXTENSIONS[contentType];
}

export function directRecordingRef(id: string, contentType: string, nonce: string) {
  return "private://vision-meetings/" + directRecordingPath(id, contentType, nonce);
}

/** The suffix is generated on the server for each new reservation. A retry of
 * a discarded client ID can never reuse a path an older cleanup worker targets. */
export function validatedDirectRecordingPath(input: { id: string; contentType: string; storageRef: string }): string | null {
  const prefix = "private://vision-meetings/vision/private/meetings/direct/" + input.id + "-";
  if (!directRecordingId(input.id) || !Object.hasOwn(EXTENSIONS, input.contentType) || !input.storageRef.startsWith(prefix)) return null;
  const nonce = input.storageRef.slice(prefix.length).split(".")[0]!;
  if (!directRecordingId(nonce)) return null;
  if (input.storageRef !== directRecordingRef(input.id, input.contentType, nonce)) return null;
  return directRecordingPath(input.id, input.contentType, nonce);
}

export function matchingUploadMetadata(expected: { fileName: string; contentType: string; byteLength: number }, actual: typeof expected) {
  return expected.fileName === actual.fileName && expected.contentType === actual.contentType && expected.byteLength === actual.byteLength;
}

export function matchingPrivateBlob(input: { pathname: string; size: number; contentType: string; url: string }, expected: { path: string; byteLength: number; contentType: string; storeId: string }): boolean {
  try {
    const url = new URL(input.url);
    return url.protocol === "https:" && url.hostname.toLowerCase() === expected.storeId.toLowerCase() + ".private.blob.vercel-storage.com" &&
      url.pathname === "/" + expected.path && input.pathname === expected.path && input.size === expected.byteLength &&
      input.contentType.split(";")[0]!.trim().toLowerCase() === expected.contentType;
  } catch { return false; }
}

export type UploadMeeting = {
  id: string; createdById: string; participants: unknown; ministryKey: string;
  consentConfirmedAt: Date | null; transcriptStatus: string; recordingStatus: string;
};

/** Same documented consent and assigned pastoral/editor gate as the existing upload route. */
export function meetingUploadDenial(meeting: UploadMeeting | null, userId: string, isOwner: boolean, ministries: Set<string>) {
  if (!meeting) return { error: "Meeting not found.", status: 404 };
  if (!canAccessMeeting(meeting, userId, isOwner) || (!isOwner && !ministries.has(meeting.ministryKey))) {
    return { error: "Not authorized.", status: 403 };
  }
  if (!meeting.consentConfirmedAt) return { error: "Participant consent must be confirmed before upload.", status: 409 };
  if (meeting.transcriptStatus === "processing" || meeting.recordingStatus === "processing") {
    return { error: "Wait for processing to finish before uploading.", status: 409 };
  }
  return null;
}
