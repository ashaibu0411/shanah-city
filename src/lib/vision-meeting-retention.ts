import { DIRECT_RECORDING_PENDING } from "@/lib/vision-meeting-policy";
import { prisma } from "@/lib/db";
import {
  deletePrivateVisionMeetingRecording,
  visionMeetingRecordingRetentionDays,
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
        where: { meetingId: candidate.meetingId, source: { not: DIRECT_RECORDING_PENDING } },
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
