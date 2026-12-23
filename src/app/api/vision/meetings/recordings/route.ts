import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { DIRECT_RECORDING_PENDING, DIRECT_RECORDING_CLEANUP, DIRECT_RECORDING_UNPUBLISHED, DIRECT_RECORDING_TOKEN_MS, MAX_INLINE_RECORDING_BYTES } from "@/lib/vision-meeting-policy";
import { directRecordingId, directRecordingRef, validatedDirectRecordingPath, matchingUploadMetadata, recordingUploadMetadata, meetingUploadDenial } from "@/lib/vision-meeting-upload-policy";
import {
  deletePrivateVisionMeetingRecording,
  savePrivateVisionMeetingRecording,
  isVisionMeetingStorageWritable,
  visionMeetingStorageConfigHint,
  createDirectVisionMeetingUploadToken,
  inspectDirectVisionMeetingUpload,
  isDirectVisionMeetingUploadConfigured,
  deleteExpiredDirectVisionMeetingUpload,
} from "@/lib/vision-meeting-private-storage";

export const dynamic = "force-dynamic";

const ok = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => ok({ error }, status);

function participantHasUser(participants: unknown, userId: string) {
  if (!Array.isArray(participants)) return false;
  return participants.some((item) => {
    if (typeof item === "string") return item === userId;
    if (!item || typeof item !== "object") return false;
    const row = item as Record<string, unknown>;
    return row.userId === userId || row.id === userId || row.memberId === userId;
  });
}

function canReadMeeting(
  meeting: { createdById: string; participants: unknown; ministryKey: string },
  userId: string,
  isOwner: boolean,
) {
  if (!isOwner && meeting.ministryKey === "cares") return false;
  return isOwner || meeting.createdById === userId || participantHasUser(meeting.participants, userId);
}

function processingLocked(meeting: { transcriptStatus?: string; recordingStatus?: string }) {
  return meeting.transcriptStatus === "processing" || meeting.recordingStatus === "processing";
}

export async function GET(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const meetingId = safeVisionString(new URL(request.url).searchParams.get("meetingId"), 100);
  if (!meetingId) return fail("Meeting id is required.");
  const meeting = await prisma.visionLeadershipMeeting.findUnique({
    where: { id: meetingId },
    select: { id: true, createdById: true, participants: true, ministryKey: true },
  });
  if (!meeting) return fail("Meeting not found.", 404);
  if (!canReadMeeting(meeting, user.id, isOwner)) return fail("Not authorized.", 403);
  const recordings = await prisma.visionMeetingRecording.findMany({
    where: { meetingId, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      source: true,
      fileName: true,
      contentType: true,
      byteLength: true,
      durationSeconds: true,
      uploadedById: true,
      createdAt: true,
    },
  });
  const pendingUploads = await prisma.visionMeetingRecording.findMany({
    where: { meetingId, uploadedById: user.id, source: { in: DIRECT_RECORDING_UNPUBLISHED } },
    select: { id: true, source: true, fileName: true, contentType: true, byteLength: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return ok({ recordings, pendingUploads });
}

// Both upload paths retain the same actor, ministry, participant and consent
// gates, and recheck against the locked meeting before changing any state.
const uploadMeetingSelect = {
  id: true, createdById: true, participants: true, ministryKey: true,
  consentConfirmedAt: true, transcriptStatus: true, recordingStatus: true,
} as const;

function publicRecording(recording: { id: string; source: string; fileName: string; contentType: string; byteLength: number; createdAt: Date }) {
  return {
    id: recording.id, source: recording.source, fileName: recording.fileName,
    contentType: recording.contentType, byteLength: recording.byteLength, createdAt: recording.createdAt,
  };
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const ministries = await visionAccessibleMinistries(user.id, isOwner, {
    includeCares: false, requirePastoralRole: !isOwner,
  });
  if (!isVisionMeetingStorageWritable()) return fail(visionMeetingStorageConfigHint(), 503);
  const json = request.headers.get("content-type")?.split(";")[0] === "application/json";
  if (json) {
    const data = await request.json().catch(() => null);
    if (!data || !directRecordingId(data.uploadId)) return fail("Invalid upload identifier.");
    const meetingId = safeVisionString(data.meetingId, 100);
    if (!meetingId) return fail("Meeting id is required.");
    const id = data.uploadId as string;
    const meeting = await prisma.visionLeadershipMeeting.findUnique({ where: { id: meetingId }, select: uploadMeetingSelect });
    const denial = meetingUploadDenial(meeting, user.id, isOwner, ministries);
    if (denial) return fail(denial.error, denial.status);
    if (!isDirectVisionMeetingUploadConfigured()) return fail("Dedicated private meeting recording storage is not configured for large uploads.", 503);
    if (data.action === "start-upload") {
      const metadata = recordingUploadMetadata(data);
      if (!metadata) return fail("Choose a complete supported audio file of up to 100 MiB.");
      const reserved = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${meetingId} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({ where: { id: meetingId }, select: uploadMeetingSelect });
        const denied = meetingUploadDenial(locked, user.id, isOwner, ministries);
        if (denied || !locked?.consentConfirmedAt) return denied || { error: "Consent is required.", status: 409 };
        const prior = await tx.visionMeetingRecording.findUnique({ where: { id } });
        if (prior) {
          if (prior.meetingId !== meetingId || prior.uploadedById !== user.id || !validatedDirectRecordingPath(prior) ||
              !matchingUploadMetadata(prior, metadata) || ![DIRECT_RECORDING_PENDING, "upload"].includes(prior.source)) {
            return { error: "Invalid upload reservation.", status: 409 };
          }
          return { recording: prior };
        }
        const pending = await tx.visionMeetingRecording.findFirst({ where: { meetingId, uploadedById: user.id, source: { in: DIRECT_RECORDING_UNPUBLISHED } }, select: { id: true } });
        if (pending) return { error: "A previous large upload is unfinished. Retry the original upload before starting another.", status: 409 };
        const recording = await tx.visionMeetingRecording.create({
          data: {
            id, meetingId, uploadedById: user.id, source: DIRECT_RECORDING_PENDING,
            ...metadata, storageRef: directRecordingRef(id, metadata.contentType, randomUUID()), consentConfirmedAt: locked.consentConfirmedAt,
          },
        });
        return { recording };
      });
      if ("error" in reserved) return fail(reserved.error ?? "Unable to reserve upload.", reserved.status ?? 409);
      const recording = reserved.recording;
      if (recording.source === "upload") return ok({ completed: true });
      try {
        const state = await inspectDirectVisionMeetingUpload(recording);
        if (state === "mismatch") return fail("Private upload metadata does not match. Do not retry with a different file.", 409);
        if (state === "ready") return ok({ uploaded: true });
        const validUntil = recording.createdAt.getTime() + DIRECT_RECORDING_TOKEN_MS;
        if (validUntil <= Date.now()) return fail("The upload reservation expired. The local recording has not been changed.", 409);
        return ok(await createDirectVisionMeetingUploadToken({ ...metadata, id, storageRef: recording.storageRef, validUntil }));
      } catch { return fail("Unable to prepare the private upload. Retry with the same file.", 503); }
    }
    if (data.action === "complete-upload") {
      const recording = await prisma.visionMeetingRecording.findFirst({ where: { id, meetingId, uploadedById: user.id } });
      if (!recording || ![DIRECT_RECORDING_PENDING, "upload"].includes(recording.source) ||
          !validatedDirectRecordingPath(recording)) return fail("Upload reservation not found.", 404);
      if (recording.source === "upload") return ok({ recording: publicRecording(recording) });
      try {
        if (await inspectDirectVisionMeetingUpload(recording) !== "ready") return fail("The complete private recording has not been verified.", 409);
      } catch { return fail("Unable to verify the private recording. Retry completion.", 503); }
      const completed = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${meetingId} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({ where: { id: meetingId }, select: uploadMeetingSelect });
        const denied = meetingUploadDenial(locked, user.id, isOwner, ministries);
        if (denied || !locked?.consentConfirmedAt) return denied || { error: "Consent is required.", status: 409 };
        const current = await tx.visionMeetingRecording.findFirst({ where: { id, meetingId, uploadedById: user.id } });
        if (!current || current.storageRef !== recording.storageRef ||
            ![DIRECT_RECORDING_PENDING, "upload"].includes(current.source)) return { error: "Upload reservation not found.", status: 404 };
        if (current.source === "upload") return { recording: current };
        const updated = await tx.visionMeetingRecording.update({
          where: { id }, data: { source: "upload", consentConfirmedAt: locked.consentConfirmedAt },
        });
        await tx.visionLeadershipMeeting.update({ where: { id: meetingId }, data: { recordingStatus: "uploaded" } });
        return { recording: updated };
      });
      if ("error" in completed) return fail(completed.error ?? "Unable to complete upload.", completed.status ?? 409);
      return ok({ recording: publicRecording(completed.recording) }, 201);
    }
    if (data.action === "discard-upload") {
      // An issued upload token cannot be revoked individually. Wait for expiry
      // plus a margin. Tombstone first: a timed-out storage operation can never
      // delete a recording that was concurrently finalized.
      try {
        const reserved = await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${meetingId} FOR UPDATE`;
          const locked = await tx.visionLeadershipMeeting.findUnique({ where: { id: meetingId }, select: uploadMeetingSelect });
          const denied = meetingUploadDenial(locked, user.id, isOwner, ministries);
          if (denied) return denied;
          const pending = await tx.visionMeetingRecording.findFirst({ where: { id, meetingId, uploadedById: user.id, source: { in: DIRECT_RECORDING_UNPUBLISHED } } });
          if (!pending || !validatedDirectRecordingPath(pending)) return { error: "Upload reservation not found.", status: 404 };
          if (Date.now() < pending.createdAt.getTime() + DIRECT_RECORDING_TOKEN_MS + 60_000) return { error: "Wait for the private upload authorization to expire before discarding.", status: 409 };
          if (pending.source !== DIRECT_RECORDING_CLEANUP) await tx.visionMeetingRecording.update({ where: { id }, data: { source: DIRECT_RECORDING_CLEANUP } });
          return { pending };
        });
        if ("error" in reserved) return fail(reserved.error ?? "Unable to discard upload.", reserved.status ?? 409);
        await deleteExpiredDirectVisionMeetingUpload(reserved.pending);
        await prisma.visionMeetingRecording.deleteMany({ where: { id, meetingId, uploadedById: user.id, source: DIRECT_RECORDING_CLEANUP, storageRef: reserved.pending.storageRef } });
        return ok({ discarded: true });
      } catch { return fail("Unable to discard the unfinished upload safely. Cleanup is tracked; retry later.", 503); }
    }
    return fail("Invalid upload action.");
  }

  // Small-file/local-storage compatibility path. Never send a 100 MiB body
  // through a Vercel Function; larger files use the direct private path.
  const contentLength = Number(request.headers.get("content-length"));
  if (contentLength > MAX_INLINE_RECORDING_BYTES + 100_000) return fail("Large recordings require a direct private upload.", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid upload payload.");
  const meetingId = safeVisionString(form.get("meetingId"), 100);
  if (!meetingId) return fail("Meeting id is required.");
  const meeting = await prisma.visionLeadershipMeeting.findUnique({ where: { id: meetingId }, select: uploadMeetingSelect });
  const denial = meetingUploadDenial(meeting, user.id, isOwner, ministries);
  if (denial) return fail(denial.error, denial.status);
  const file = form.get("audio");
  if (!(file instanceof File)) return fail("Audio file is required.");
  if (file.size > MAX_INLINE_RECORDING_BYTES) return fail("Large recordings require a direct private upload.", 413);
  const metadata = recordingUploadMetadata({ fileName: file.name, contentType: file.type, byteLength: file.size });
  if (!metadata) return fail("Choose a non-empty supported audio file.");
  const bytes = Buffer.from(await file.arrayBuffer());
  let storageRef: string;
  try {
    storageRef = await savePrivateVisionMeetingRecording({ meetingId, ...metadata, bytes });
  } catch { return fail("Unable to save the private recording.", 503); }
  try {
    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${meetingId} FOR UPDATE`;
      const locked = await tx.visionLeadershipMeeting.findUnique({ where: { id: meetingId }, select: uploadMeetingSelect });
      const denied = meetingUploadDenial(locked, user.id, isOwner, ministries);
      if (denied || !locked?.consentConfirmedAt) return denied || { error: "Consent is required.", status: 409 };
      const recording = await tx.visionMeetingRecording.create({
        data: { meetingId, uploadedById: user.id, source: "upload", ...metadata, storageRef, consentConfirmedAt: locked.consentConfirmedAt },
      });
      await tx.visionLeadershipMeeting.update({ where: { id: meetingId }, data: { recordingStatus: "uploaded" } });
      return { recording };
    });
    if ("error" in saved) {
      await deletePrivateVisionMeetingRecording(storageRef);
      return fail(saved.error ?? "Unable to save recording.", saved.status ?? 409);
    }
    return ok({ recording: publicRecording(saved.recording) }, 201);
  } catch {
    // A transaction response can be lost after commit. Never delete a blob
    // unless the database confirms it was not registered.
    try {
      const registered = await prisma.visionMeetingRecording.findFirst({ where: { meetingId, uploadedById: user.id, storageRef } });
      if (registered) return ok({ recording: publicRecording(registered) }, 201);
      await deletePrivateVisionMeetingRecording(storageRef);
    } catch { /* preserve the private object when commit outcome is uncertain */ }
    return fail("Unable to register the private recording. Retry the original file.", 503);
  }
}

export async function DELETE(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const params = new URL(request.url).searchParams;
  const meetingId = safeVisionString(params.get("meetingId"), 100);
  const recordingId = safeVisionString(params.get("recordingId"), 100);
  if (!meetingId || !recordingId) return fail("Meeting id and recording id are required.");
  const ministries = await visionAccessibleMinistries(user.id, isOwner, {
    includeCares: false,
    requirePastoralRole: !isOwner,
  });
  const meeting = await prisma.visionLeadershipMeeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      ministryKey: true,
      createdById: true,
      participants: true,
      transcriptStatus: true,
      recordingStatus: true,
    },
  });
  if (!meeting) return fail("Meeting not found.", 404);
  if (!canReadMeeting(meeting, user.id, isOwner)) return fail("Not authorized.", 403);
  if (!isOwner && !ministries.has(meeting.ministryKey)) return fail("Not authorized.", 403);
  if (processingLocked(meeting)) {
    return fail("Recording cannot be deleted while transcription is processing.", 409);
  }
  const target = await prisma.visionMeetingRecording.findFirst({
    where: { id: recordingId, meetingId, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
    select: { id: true, storageRef: true },
  });
  if (!target) return fail("Recording not found.", 404);
  const removal = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${meetingId} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "VisionMeetingRecording" WHERE "id" = ${recordingId} FOR UPDATE`;
    const lockedMeeting = await tx.visionLeadershipMeeting.findUnique({
      where: { id: meetingId },
      select: { transcriptStatus: true, recordingStatus: true },
    });
    if (!lockedMeeting) return { error: "Meeting not found." as const };
    if (processingLocked(lockedMeeting)) {
      return { error: "Recording cannot be deleted while transcription is processing." as const };
    }
    const hasDraft = await tx.visionMeetingTranscriptDraft.findFirst({
      where: { sourceRecordingId: recordingId },
      select: { id: true },
    });
    if (hasDraft) {
      return { error: "Delete linked transcript drafts before removing this recording." as const };
    }
    await tx.visionMeetingRecording.delete({ where: { id: recordingId } });
    const remaining = await tx.visionMeetingRecording.count({ where: { meetingId, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } } });
    await tx.visionLeadershipMeeting.update({
      where: { id: meetingId },
      data: { recordingStatus: remaining > 0 ? "uploaded" : "not_recorded" },
    });
    return { deleted: true };
  });
  if ("error" in removal) {
    const message = removal.error || "Unable to delete recording.";
    if (message === "Meeting not found.") return fail(message, 404);
    return fail(message, 409);
  }
  const storageRef = target.storageRef;
  await deletePrivateVisionMeetingRecording(storageRef);
  return ok({ deleted: true });
}
