import { DIRECT_RECORDING_CLEANUP, DIRECT_RECORDING_UNPUBLISHED, PENDING_UPLOAD_CLEANUP_MS, pendingUploadCleanupAction } from "@/lib/vision-meeting-policy";
import { activeTranscriptionLease } from "@/lib/vision-meeting-transcription-checkpoint";
import { validatedDirectRecordingPath } from "@/lib/vision-meeting-upload-policy";
import { isAskShepherdMeetingIntelligenceEnabled, isAskShepherdMeetingIntelligenceVerified } from "@/lib/ask-shepherd-feature";
import { prisma } from "@/lib/db";
import {
  deletePrivateVisionMeetingRecording,
  visionMeetingRecordingRetentionDays,
  isDirectVisionMeetingUploadConfigured,
  inspectDirectVisionMeetingUpload,
  deleteExpiredDirectVisionMeetingUpload,
} from "@/lib/vision-meeting-private-storage";

type RetentionOptions = {
  dryRun?: boolean;
  batchSize?: number;
};

export async function applyVisionMeetingRecordingRetention(options: RetentionOptions = {}) {
  const dryRun = options.dryRun !== false;
  const batchSize = Math.min(Math.max(options.batchSize ?? 100, 1), 500);
  const retentionDays = visionMeetingRecordingRetentionDays();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const candidates = await prisma.visionMeetingRecording.findMany({
    where: {
      createdAt: { lt: cutoff },
      source: { notIn: DIRECT_RECORDING_UNPUBLISHED },
      meeting: {
        transcriptStatus: { not: "processing" },
        recordingStatus: { not: "processing" },
      },
    },
    select: {
      id: true,
      meetingId: true,
      storageRef: true,
      createdAt: true,
      _count: {
        select: { sourceDrafts: true },
      },
    },
    orderBy: { createdAt: "asc" },
    take: batchSize,
  });

  let removed = 0;
  let skippedReferenced = 0;
  const removedIds: string[] = [];
  const skippedIds: string[] = [];

  for (const candidate of candidates) {
    if (candidate._count.sourceDrafts > 0) {
      skippedReferenced += 1;
      skippedIds.push(candidate.id);
      continue;
    }
    if (dryRun) {
      removed += 1;
      removedIds.push(candidate.id);
      continue;
    }
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${candidate.meetingId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "VisionMeetingRecording" WHERE "id" = ${candidate.id} FOR UPDATE`;
      const locked = await tx.visionLeadershipMeeting.findUnique({
        where: { id: candidate.meetingId },
        select: { transcriptStatus: true, recordingStatus: true },
      });
      if (!locked) return "missing" as const;
      if (locked.transcriptStatus === "processing" || locked.recordingStatus === "processing") return "processing" as const;
      const countDrafts = await tx.visionMeetingTranscriptDraft.count({
        where: { sourceRecordingId: candidate.id },
      });
      if (countDrafts > 0) return "referenced" as const;
      const deleted = await tx.visionMeetingRecording.deleteMany({
        where: { id: candidate.id },
      });
      if (!deleted.count) return "missing" as const;
      const remaining = await tx.visionMeetingRecording.count({
        where: { meetingId: candidate.meetingId, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
      });
      await tx.visionLeadershipMeeting.update({
        where: { id: candidate.meetingId },
        data: { recordingStatus: remaining > 0 ? "uploaded" : "not_recorded" },
      });
      return "deleted" as const;
    });
    if (result === "deleted") {
      await deletePrivateVisionMeetingRecording(candidate.storageRef);
      removed += 1;
      removedIds.push(candidate.id);
    } else {
      skippedIds.push(candidate.id);
      if (result === "referenced") skippedReferenced += 1;
    }
  }

  return {
    dryRun,
    retentionDays,
    cutoffIso: cutoff.toISOString(),
    candidatesScanned: candidates.length,
    removed,
    skippedReferenced,
    removedIds,
    skippedIds,
  };
}


/** The existing recording-retention report remains dry-run by default.
 * This separate, bounded maintenance pass only handles never-published direct reservations. */
export async function cleanupExpiredPendingMeetingUploads(options: RetentionOptions = {}) {
  const dryRun = options.dryRun !== false;
  const report = { dryRun, scanned: 0, removedEmpty: 0, removedExpired: 0, retained: 0, failed: 0, disabled: false };
  // Preserve the feature gate; the cron never enables the feature or runs a test upload.
  if (!isAskShepherdMeetingIntelligenceEnabled() || !isAskShepherdMeetingIntelligenceVerified() ||
      !isDirectVisionMeetingUploadConfigured()) return { ...report, disabled: true };
  const now = Date.now();
  const retentionMs = visionMeetingRecordingRetentionDays() * 24 * 60 * 60 * 1000;
  const cutoff = new Date(now - PENDING_UPLOAD_CLEANUP_MS);
  const candidates = await prisma.visionMeetingRecording.findMany({
    where: { source: { in: DIRECT_RECORDING_UNPUBLISHED }, createdAt: { lte: cutoff } },
    // Oldest first; ready objects stay tracked through the configured retention window.
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: Math.min(Math.max(Math.trunc(options.batchSize ?? 20), 1), 20),
    select: { id: true, meetingId: true },
  });
  for (const candidate of candidates) {
    report.scanned++;
    try {
      // HEAD is outside the DB lock; the reservation is re-read under lock
      // before moving it to an irreversible cleanup state. A finalized upload
      // can never enter that state.
      const prior = await prisma.visionMeetingRecording.findFirst({
        where: { id: candidate.id, meetingId: candidate.meetingId, source: { in: DIRECT_RECORDING_UNPUBLISHED }, createdAt: { lte: cutoff } },
      });
      if (!prior || !validatedDirectRecordingPath(prior)) { report.retained++; continue; }
      const action = prior.source === DIRECT_RECORDING_CLEANUP ? "remove-expired-object" :
        pendingUploadCleanupAction({ createdAt: prior.createdAt, now, retentionMs, blob: await inspectDirectVisionMeetingUpload(prior) });
      if (action === "retain") { report.retained++; continue; }
      const reserved = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${candidate.meetingId} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "VisionMeetingRecording" WHERE "id" = ${candidate.id} FOR UPDATE`;
        const meeting = await tx.visionLeadershipMeeting.findUnique({
          where: { id: candidate.meetingId }, select: { recordingStatus: true, transcriptStatus: true },
        });
        if (!meeting || meeting.recordingStatus === "processing" || meeting.transcriptStatus === "processing") return null;
        const current = await tx.visionMeetingRecording.findFirst({
          where: { id: candidate.id, meetingId: candidate.meetingId, source: { in: DIRECT_RECORDING_UNPUBLISHED }, createdAt: { lte: cutoff } },
        });
        if (!current || current.storageRef !== prior.storageRef || current.contentType !== prior.contentType ||
            current.byteLength !== prior.byteLength || current.createdAt.getTime() !== prior.createdAt.getTime()) return null;
        const references = await tx.visionMeetingTranscriptDraft.count({ where: { sourceRecordingId: candidate.id } });
        if (references) return null;
        if (!dryRun && current.source !== DIRECT_RECORDING_CLEANUP) {
          await tx.visionMeetingRecording.update({ where: { id: current.id }, data: { source: DIRECT_RECORDING_CLEANUP } });
        }
        return current;
      });
      if (!reserved) { report.retained++; continue; }
      if (!dryRun) {
        // Strict and idempotent. If storage or DB is unavailable, preserve the
        // tombstone for retry without exposing it as a submitted recording.
        await deleteExpiredDirectVisionMeetingUpload(reserved);
        await prisma.visionMeetingRecording.deleteMany({ where: { id: reserved.id, meetingId: candidate.meetingId, source: DIRECT_RECORDING_CLEANUP, storageRef: reserved.storageRef } });
      }
      if (action === "remove-empty") report.removedEmpty++;
      else report.removedExpired++;
    } catch { report.failed++; }
  }
  // Only counts; no private paths, member identifiers, transcripts or credentials.
  return report;
}

/** Intermediate, unpublished transcripts must not indefinitely block the
 * recording retention policy. Keep up to seven days of inactive progress,
 * never longer than the configured recording retention window. No provider calls. */
export async function cleanupExpiredTranscriptionJobs(options: RetentionOptions = {}) {
  const dryRun = options.dryRun !== false;
  const report = { dryRun, scanned: 0, expired: 0, retained: 0, failed: 0 };
  const now = Date.now();
  const retentionMs = Math.min(7, visionMeetingRecordingRetentionDays()) * 24 * 60 * 60 * 1000;
  const cutoff = new Date(now - retentionMs);
  const candidates = await prisma.visionMeetingTranscriptionJob.findMany({
    where: { updatedAt: { lte: cutoff } },
    select: { id: true, meetingId: true },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take: Math.min(Math.max(Math.trunc(options.batchSize ?? 20), 1), 20),
  });
  for (const candidate of candidates) {
    report.scanned++;
    try {
      const expired = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${candidate.meetingId} FOR UPDATE`;
        const job = await tx.visionMeetingTranscriptionJob.findUnique({
          where: { id: candidate.id }, select: { updatedAt: true, leaseAt: true },
        });
        if (!job || job.updatedAt > cutoff || activeTranscriptionLease(job.leaseAt, now)) return false;
        const meeting = await tx.visionLeadershipMeeting.findUnique({
          where: { id: candidate.meetingId }, select: { transcriptStatus: true, recordingStatus: true, approvedAt: true },
        });
        if (!meeting) return false;
        if (!dryRun) {
          await tx.visionMeetingTranscriptionJob.delete({ where: { id: candidate.id } });
          // Only clear this workflow's processing lock, never a published draft.
          if (meeting.transcriptStatus === "processing" && meeting.recordingStatus === "processing") {
            const remaining = await tx.visionMeetingRecording.count({ where: { meetingId: candidate.meetingId, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } } });
            await tx.visionLeadershipMeeting.update({
              where: { id: candidate.meetingId },
              data: { transcriptStatus: meeting.approvedAt ? "reviewed" : "draft", recordingStatus: remaining ? "uploaded" : "not_recorded" },
            });
          }
        }
        return true;
      });
      if (expired) report.expired++;
      else report.retained++;
    } catch { report.failed++; }
  }
  return report;
}
