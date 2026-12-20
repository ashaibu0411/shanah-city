import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import {
  deletePrivateVisionMeetingRecording,
  savePrivateVisionMeetingRecording,
  isVisionMeetingStorageWritable,
  visionMeetingStorageConfigHint,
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
    where: { meetingId },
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
  return ok({ recordings });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const ministries = await visionAccessibleMinistries(user.id, isOwner, {
    includeCares: false,
    requirePastoralRole: !isOwner,
  });
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid upload payload.");
  const meetingId = safeVisionString(form.get("meetingId"), 100);
  if (!meetingId) return fail("Meeting id is required.");
  const meeting = await prisma.visionLeadershipMeeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      createdById: true,
      participants: true,
      ministryKey: true,
      consentConfirmedAt: true,
    },
  });
  if (!meeting) return fail("Meeting not found.", 404);
  if (!canReadMeeting(meeting, user.id, isOwner)) return fail("Not authorized.", 403);
  if (!isOwner && !ministries.has(meeting.ministryKey)) return fail("Not authorized.", 403);
  if (!meeting.consentConfirmedAt) return fail("Participant consent must be confirmed before upload.", 409);
  if (!isVisionMeetingStorageWritable()) return fail(visionMeetingStorageConfigHint(), 503);
  const file = form.get("audio");
  if (!(file instanceof File)) return fail("Audio file is required.");
  if (file.size > 100 * 1024 * 1024) return fail("Recording exceeds the 100 MB limit.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const storageRef = await savePrivateVisionMeetingRecording({
    meetingId,
    fileName: safeVisionString(file.name, 120) || "meeting-audio.webm",
    contentType: safeVisionString(file.type, 120) || "audio/webm",
    bytes,
  });
  const recording = await prisma.visionMeetingRecording.create({
    data: {
      meetingId,
      uploadedById: user.id,
      source: "upload",
      fileName: safeVisionString(file.name, 120) || "meeting-audio.webm",
      contentType: safeVisionString(file.type, 120) || "audio/webm",
      byteLength: bytes.length,
      storageRef,
      consentConfirmedAt: meeting.consentConfirmedAt,
    },
  });
  await prisma.visionLeadershipMeeting.update({
    where: { id: meetingId },
    data: { recordingStatus: "uploaded" },
  });
  return ok({
    recording: {
      id: recording.id,
      source: recording.source,
      fileName: recording.fileName,
      contentType: recording.contentType,
      byteLength: recording.byteLength,
      createdAt: recording.createdAt,
    },
  }, 201);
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
    where: { id: recordingId, meetingId },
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
    const remaining = await tx.visionMeetingRecording.count({ where: { meetingId } });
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
