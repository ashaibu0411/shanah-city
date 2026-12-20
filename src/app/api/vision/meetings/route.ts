import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { validMeetingDay, canAssignMeetingAction, meetingActionPeriod } from "@/lib/vision-meeting-policy";
import { canManageVisionPlan, visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { generateMinutesDraft } from "@/lib/vision-meeting-assistant";
import {
  generateVisionMeetingDraft,
  isVisionMeetingAIConfigured,
  visionMeetingAIConfigHint,
  transcribeVisionMeetingAudio,
} from "@/lib/vision-meeting-ai";
import { getAskShepherdAiCapabilities } from "@/lib/ask-shepherd-ai-server";
import {
  isVisionMeetingStorageWritable,
  readPrivateVisionMeetingRecording,
  visionMeetingStorageConfigHint,
} from "@/lib/vision-meeting-private-storage";

export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => response({ error }, status);
const transcriptionFailure = (error: string) => response({ error }, 502);

function participantHasUser(participants: unknown, userId: string) {
  if (!Array.isArray(participants)) return false;
  return participants.some((item) => {
    if (typeof item === "string") return item === userId;
    if (!item || typeof item !== "object") return false;
    const row = item as Record<string, unknown>;
    return row.userId === userId || row.id === userId || row.memberId === userId;
  });
}

function canAccessMeeting(
  meeting: { createdById: string; ministryKey: string; participants: unknown },
  userId: string,
  isOwner: boolean,
) {
  if (isOwner) return true;
  if (meeting.ministryKey === "cares") return false;
  if (meeting.createdById === userId) return true;
  return participantHasUser(meeting.participants, userId);
}

function meetingProcessingLocked(meeting: { transcriptStatus: string; recordingStatus: string }) {
  return meeting.transcriptStatus === "processing" || meeting.recordingStatus === "processing";
}

function requestedRecordingIds(input: unknown) {
  if (!Array.isArray(input)) return [];
  const values = input
    .map((item) => safeVisionString(item, 100))
    .filter((value): value is string => Boolean(value));
  return [...new Set(values)].slice(0, 12);
}

const meetingInclude = {
  actions: { orderBy: { createdAt: "asc" as const } },
  recordings: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      fileName: true,
      contentType: true,
      byteLength: true,
      source: true,
      createdAt: true,
    },
    take: 12,
  },
  transcriptDrafts: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      provider: true,
      model: true,
      status: true,
      extractedJson: true,
      createdAt: true,
    },
    take: 8,
  },
};

export async function GET(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const capabilities = {
    storageReady: isVisionMeetingStorageWritable(),
    aiReady: isVisionMeetingAIConfigured(),
    storageHint: visionMeetingStorageConfigHint(),
    aiHint: visionMeetingAIConfigHint(),
    aiProvider: getAskShepherdAiCapabilities(),
  };
  const params = new URL(request.url).searchParams;
  const meetingId = safeVisionString(params.get("meetingId"), 100);

  if (meetingId) {
    const meeting = await prisma.visionLeadershipMeeting.findUnique({
      where: { id: meetingId },
      include: meetingInclude,
    });
    if (!meeting) return fail("Meeting not found.", 404);
    if (!canAccessMeeting(meeting, user.id, isOwner)) {
      return fail("Not authorized.", 403);
    }
    return response({ meeting, isOwner, capabilities });
  }

  const meetings = await prisma.visionLeadershipMeeting.findMany({
    where: isOwner ? {} : {},
    orderBy: { meetingOn: "desc" },
    select: {
      id: true,
      title: true,
      meetingOn: true,
      ministryKey: true,
      createdById: true,
      participants: true,
      minutesStatus: true,
      transcriptStatus: true,
    },
    take: isOwner ? 150 : 300,
  });
  const visibleMeetings = isOwner
    ? meetings
    : meetings.filter((meeting) => canAccessMeeting(meeting, user.id, false));
  return response({
    meetings: visibleMeetings.map((meeting) => ({
      id: meeting.id,
      title: meeting.title,
      meetingOn: meeting.meetingOn,
      ministryKey: meeting.ministryKey,
      minutesStatus: meeting.minutesStatus,
      transcriptStatus: meeting.transcriptStatus,
    })),
    isOwner,
    capabilities,
  });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const capabilities = {
    storageReady: isVisionMeetingStorageWritable(),
    aiReady: isVisionMeetingAIConfigured(),
    storageHint: visionMeetingStorageConfigHint(),
    aiHint: visionMeetingAIConfigHint(),
    aiProvider: getAskShepherdAiCapabilities(),
  };
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return fail("Invalid request.");
  const action = safeVisionString(data.action, 40);
  const ministryKey = safeVisionString(data.ministryKey, 64) || "churchwide";
  const ministries = await visionAccessibleMinistries(user.id, isOwner, {
    includeCares: false,
    requirePastoralRole: !isOwner,
  });

  if (action === "create") {
    if (!isOwner && !ministries.has(ministryKey)) return fail("Not authorized.", 403);
    const title = safeVisionString(data.title, 180);
    if (!title || !validMeetingDay(data.meetingOn) || data.consent !== true) {
      return fail("Enter title, date and confirm participant consent.");
    }
    return response(
      {
        meeting: await prisma.visionLeadershipMeeting.create({
          data: {
            title,
            meetingOn: data.meetingOn,
            ministryKey,
            participants: Array.isArray(data.participants) ? data.participants.slice(0, 100) : null,
            createdById: user.id,
            consentConfirmedAt: new Date(),
            recordingStatus: "not_recorded",
            transcriptStatus: "draft",
            minutesStatus: "draft",
          },
          include: { actions: { orderBy: { createdAt: "asc" } } },
        }),
        capabilities,
      },
      201,
    );
  }

  const id = safeVisionString(data.meetingId, 100);
  const meeting = await prisma.visionLeadershipMeeting.findUnique({
    where: { id },
    include: meetingInclude,
  });
  if (!meeting) return fail("Meeting not found.", 404);
  const canReadMeeting = canAccessMeeting(meeting, user.id, isOwner);
  if (!canReadMeeting) return fail("Not authorized.", 403);
  const canEditMeeting =
    isOwner ||
    meeting.createdById === user.id ||
    (participantHasUser(meeting.participants, user.id) && ministries.has(meeting.ministryKey));

  if (action === "open") return response({ meeting, capabilities });

  if (action === "save-notes") {
    if (!canEditMeeting) return fail("Only meeting owners can edit notes.", 403);
    const minutes = safeVisionString(data.minutes, 60000);
    const transcript = safeVisionString(data.transcript, 150000);
    let approvalInvalidated = false;
    let updated: Awaited<ReturnType<typeof prisma.visionLeadershipMeeting.update>>;
    try {
      updated = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: {
            approvedAt: true,
            minutes: true,
            transcript: true,
            transcriptStatus: true,
            recordingStatus: true,
          },
        });
        if (!locked) throw new Error("Meeting not found.");
        if (meetingProcessingLocked(locked)) throw new Error("Meeting processing is in progress.");
        const minutesChanged = minutes !== locked.minutes;
        const transcriptChanged = transcript !== locked.transcript;
        approvalInvalidated = Boolean(locked.approvedAt && (minutesChanged || transcriptChanged));
        const nextMeeting = await tx.visionLeadershipMeeting.update({
          where: { id },
          data: {
            minutes,
            transcript,
            transcriptStatus: transcript ? "draft" : locked.transcriptStatus,
            minutesStatus: "draft",
            ...(approvalInvalidated ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
          },
          include: meetingInclude,
        });
        if (approvalInvalidated) {
          await tx.visionMeetingActionDraft.updateMany({
            where: { meetingId: id, milestoneId: null },
            data: { status: "draft", approvedById: null, approvedAt: null },
          });
        }
        return nextMeeting;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save notes.";
      if (message === "Meeting not found.") return fail(message, 404);
      if (message === "Meeting processing is in progress.") return fail(message, 409);
      return fail("Unable to save notes.", 500);
    }
    return response({
      meeting: updated,
      approvalInvalidated,
      capabilities,
    });
  }

  if (action === "generate-minutes-draft") {
    if (!canEditMeeting) return fail("Only meeting owners can generate draft minutes.", 403);
    const draftMinutes = generateMinutesDraft({
      title: meeting.title,
      meetingOn: meeting.meetingOn,
      transcript: safeVisionString(data.transcript, 150000) || meeting.transcript,
      existingMinutes: meeting.minutes,
    });
    let approvalInvalidated = false;
    let updated: Awaited<ReturnType<typeof prisma.visionLeadershipMeeting.update>>;
    try {
      updated = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { approvedAt: true, transcriptStatus: true, recordingStatus: true },
        });
        if (!locked) throw new Error("Meeting not found.");
        if (meetingProcessingLocked(locked)) throw new Error("Meeting processing is in progress.");
        approvalInvalidated = Boolean(locked.approvedAt);
        const nextMeeting = await tx.visionLeadershipMeeting.update({
          where: { id },
          data: {
            minutes: draftMinutes,
            minutesStatus: "draft",
            transcriptStatus: "draft",
            ...(approvalInvalidated ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
          },
          include: meetingInclude,
        });
        if (approvalInvalidated) {
          await tx.visionMeetingActionDraft.updateMany({
            where: { meetingId: id, milestoneId: null },
            data: { status: "draft", approvedById: null, approvedAt: null },
          });
        }
        return nextMeeting;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to generate minutes draft.";
      if (message === "Meeting not found.") return fail(message, 404);
      if (message === "Meeting processing is in progress.") return fail(message, 409);
      return fail("Unable to generate minutes draft.", 500);
    }
    return response({
      meeting: updated,
      approvalInvalidated,
      capabilities,
    });
  }

  if (action === "request-transcription") {
    if (!canEditMeeting) return fail("Only authorized meeting editors can request transcription.", 403);
    if (!isVisionMeetingAIConfigured()) {
      return fail(visionMeetingAIConfigHint(), 503);
    }
    const requestedRecordingId = safeVisionString(data.recordingId, 100);
    const requestedIds = requestedRecordingIds(data.recordingIds);
    const start = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
      const lockedMeeting = await tx.visionLeadershipMeeting.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          meetingOn: true,
          consentConfirmedAt: true,
          transcriptStatus: true,
          recordingStatus: true,
        },
      });
      if (!lockedMeeting) return { error: "Meeting not found." as const };
      if (!lockedMeeting.consentConfirmedAt) {
        return { error: "Recording and transcription require documented participant consent." as const };
      }
      if (meetingProcessingLocked(lockedMeeting)) {
        return { error: "Another transcription or recording workflow is already processing for this meeting." as const };
      }
      const recordings = requestedIds.length
        ? await tx.visionMeetingRecording.findMany({
            where: { meetingId: id, id: { in: requestedIds } },
            orderBy: { createdAt: "asc" },
          })
        : requestedRecordingId
          ? await tx.visionMeetingRecording.findMany({
              where: { meetingId: id, id: requestedRecordingId },
              orderBy: { createdAt: "asc" },
              take: 1,
            })
          : await tx.visionMeetingRecording.findMany({
              where: { meetingId: id },
              orderBy: { createdAt: "desc" },
              take: 1,
            });
      if (requestedIds.length && recordings.length !== requestedIds.length) {
        return { error: "One or more selected recording segments were not found." as const };
      }
      if (!recordings.length) return { error: "Upload a recording before requesting transcription." as const };
      await tx.visionLeadershipMeeting.update({
        where: { id },
        data: { transcriptStatus: "processing", recordingStatus: "processing" },
      });
      return {
        meetingTitle: lockedMeeting.title,
        meetingOn: lockedMeeting.meetingOn,
        recordings: recordings.map((recording) => ({
          id: recording.id,
          storageRef: recording.storageRef,
          fileName: recording.fileName,
          contentType: recording.contentType,
        })),
      };
    });
    if ("error" in start) {
      const message = start.error || "Unable to start transcription.";
      return fail(message, message === "Meeting not found." ? 404 : 409);
    }
    const transcriptParts: string[] = [];
    const transcriptionModels: string[] = [];
    try {
      for (const recording of start.recordings) {
        const bytes = await readPrivateVisionMeetingRecording(recording.storageRef);
        if (!bytes) {
          throw new Error(`Uploaded recording segment could not be read from private storage (${recording.fileName}).`);
        }
        const transcriptResult = await transcribeVisionMeetingAudio({
          bytes,
          fileName: recording.fileName,
          contentType: recording.contentType,
        });
        transcriptionModels.push(transcriptResult.model);
        transcriptParts.push(
          start.recordings.length > 1
            ? `Segment: ${recording.fileName}\n${transcriptResult.transcript}`
            : transcriptResult.transcript,
        );
      }
      const combinedTranscript = transcriptParts.join("\n\n");
      const knownMinistries = await prisma.visionPlan.findMany({
        where: { year: 2027 },
        select: { ministryKey: true },
      });
      const aiDraft = await generateVisionMeetingDraft({
        transcript: combinedTranscript,
        meetingTitle: start.meetingTitle,
        meetingOn: start.meetingOn,
        knownMinistries: knownMinistries.map((plan) => plan.ministryKey),
      });
      let approvalInvalidated = false;
      const updated = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { approvedAt: true, transcriptStatus: true, recordingStatus: true },
        });
        if (!locked) throw new Error("Meeting not found.");
        if (!meetingProcessingLocked(locked)) throw new Error("Meeting is no longer in transcription processing state.");
        approvalInvalidated = Boolean(locked.approvedAt);
        const sourceRecordingId = start.recordings.length === 1 ? start.recordings[0]?.id : null;
        const sourceRecordingIds = start.recordings.map((recording) => recording.id);
        const existingDraft = sourceRecordingId
          ? await tx.visionMeetingTranscriptDraft.findFirst({
              where: {
                meetingId: id,
                sourceRecordingId,
                status: "draft",
              },
              orderBy: { createdAt: "desc" },
            })
          : await tx.visionMeetingTranscriptDraft.findFirst({
              where: {
                meetingId: id,
                status: "draft",
              },
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                extractedJson: true,
              },
            });
        const existingMultiDraftId =
          sourceRecordingId || !existingDraft ? null : (() => {
            const payload = existingDraft.extractedJson;
            if (!payload || typeof payload !== "object" || !("sourceRecordingIds" in payload)) return null;
            const prior = (payload as { sourceRecordingIds?: unknown }).sourceRecordingIds;
            if (!Array.isArray(prior)) return null;
            const normalizedPrior = [...new Set(prior.map((item) => safeVisionString(item, 100)).filter(Boolean))];
            return normalizedPrior.join(",") === sourceRecordingIds.join(",") ? existingDraft.id : null;
          })();
        const transcriptDraftData = {
          meetingId: id,
          sourceRecordingId,
          provider: "openai+openai",
          model: [...new Set([...transcriptionModels, aiDraft.model])].join("+"),
          status: "draft",
          transcriptText: combinedTranscript,
          minutesMarkdown: aiDraft.minutesMarkdown,
          extractedJson: {
            executiveSummary: aiDraft.executiveSummary,
            ministrySummaries: aiDraft.ministrySummaries,
            ministries: aiDraft.ministries,
            decisions: aiDraft.decisions,
            recommendations: aiDraft.recommendations,
            outstandingQuestions: aiDraft.outstandingQuestions,
            followUpItems: aiDraft.followUpItems,
            actionItems: aiDraft.actionItems,
            sourceRecordingIds,
          },
          createdById: user.id,
        } as const;
        if (existingDraft && sourceRecordingId) {
          await tx.visionMeetingTranscriptDraft.update({
            where: { id: existingDraft.id },
            data: transcriptDraftData,
          });
        } else if (existingMultiDraftId) {
          await tx.visionMeetingTranscriptDraft.update({
            where: { id: existingMultiDraftId },
            data: transcriptDraftData,
          });
        } else {
          await tx.visionMeetingTranscriptDraft.create({
            data: transcriptDraftData,
          });
        }
        if (approvalInvalidated) {
          await tx.visionMeetingActionDraft.updateMany({
            where: { meetingId: id, milestoneId: null },
            data: { status: "draft", approvedById: null, approvedAt: null },
          });
        }
        return tx.visionLeadershipMeeting.update({
          where: { id },
          data: {
            transcript: combinedTranscript,
            minutes: aiDraft.minutesMarkdown,
            transcriptStatus: "draft",
            minutesStatus: "draft",
            recordingStatus: "uploaded",
            ...(approvalInvalidated ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
          },
          include: meetingInclude,
        });
      });
      return response({
        meeting: updated,
        approvalInvalidated,
        capabilities,
      });
    } catch (error) {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { transcriptStatus: true, recordingStatus: true },
        });
        if (!locked) return;
        if (!meetingProcessingLocked(locked)) return;
        await tx.visionLeadershipMeeting.update({
          where: { id },
          data: { transcriptStatus: "draft", recordingStatus: "uploaded" },
        });
      });
      const message =
        error instanceof Error ? error.message : "Transcription failed. Retry with a shorter recording or try again.";
      if (message === "Meeting is no longer in transcription processing state.") {
        return fail("Transcription state changed. Re-open the meeting and retry.", 409);
      }
      return transcriptionFailure(message);
    }
  }

  if (action === "approve-minutes") {
    if (!isOwner) return fail("Only the Senior Pastor can approve minutes.", 403);
    let updated: Awaited<ReturnType<typeof prisma.visionLeadershipMeeting.update>>;
    try {
      updated = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { transcriptStatus: true, recordingStatus: true, minutes: true },
        });
        if (!locked) throw new Error("Meeting not found.");
        if (meetingProcessingLocked(locked)) throw new Error("Wait for processing to finish before approving minutes.");
        if (!safeVisionString(locked.minutes, 60000)) {
          throw new Error("Add minutes before requesting approval.");
        }
        return tx.visionLeadershipMeeting.update({
          where: { id },
          data: { approvedById: user.id, approvedAt: new Date(), minutesStatus: "approved", transcriptStatus: "reviewed" },
          include: meetingInclude,
        });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to approve minutes.";
      if (message === "Meeting not found.") return fail(message, 404);
      if (message === "Wait for processing to finish before approving minutes.") return fail(message, 409);
      if (message === "Add minutes before requesting approval.") return fail(message, 409);
      return fail("Unable to approve minutes.", 500);
    }
    return response({ meeting: updated, capabilities });
  }

  if (action === "draft-action") {
    if (!canEditMeeting) return fail("Only meeting owners can draft actions.", 403);
    if (meetingProcessingLocked(meeting)) {
      return fail("Wait for transcription processing to complete before drafting action items.", 409);
    }
    const planId = safeVisionString(data.planId, 100);
    const assigneeId = safeVisionString(data.assigneeId, 130);
    const title = safeVisionString(data.title, 180);
    const description = safeVisionString(data.description, 1600);
    const sourceRef = safeVisionString(data.sourceRef, 200);
    const priority = safeVisionString(data.priority, 24).toLowerCase();
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { year: true, ministryKey: true } });
    const assigned = await prisma.visionAssignment.findUnique({ where: { planId_userId: { planId, userId: assigneeId } } });
    if (!title || !validMeetingDay(data.dueOn) || plan?.year !== 2027 || !assigned) {
      return fail("Choose a 2027 ministry, assigned leader, title and valid due date.");
    }
    if (meeting.ministryKey !== "churchwide" && meeting.ministryKey !== plan.ministryKey) {
      return fail("Meeting ministry does not match selected vision plan.");
    }
    if (!(await canManageVisionPlan(planId, user.id, isOwner))) return fail("Not authorized for this ministry workspace.", 403);
    await prisma.visionMeetingActionDraft.create({
      data: {
        meetingId: id,
        planId,
        assigneeId,
        title,
        description,
        dueOn: data.dueOn,
        sourceRef,
        priority: ["low", "medium", "high", "critical"].includes(priority) ? priority : "medium",
      },
    });
  } else {
    const draftId = safeVisionString(data.draftId, 100);
    if (!meeting.actions.some((item) => item.id === draftId)) return fail("Action not found.", 404);
    if (action === "discard-action") {
      if (!canEditMeeting) return fail("Only meeting owners can discard draft actions.", 403);
      if (meetingProcessingLocked(meeting)) {
        return fail("Wait for transcription processing to complete before changing action drafts.", 409);
      }
      const removed = await prisma.visionMeetingActionDraft.deleteMany({
        where: { id: draftId, meetingId: id, milestoneId: null },
      });
      if (!removed.count) return fail("Published actions cannot be discarded here.", 409);
    } else if (action === "review-action") {
      if (!isOwner) return fail("Only the Senior Pastor can review action release.", 403);
      if (meetingProcessingLocked(meeting)) {
        return fail("Wait for transcription processing to complete before reviewing action release.", 409);
      }
      await prisma.visionMeetingActionDraft.update({
        where: { id: draftId },
        data: { status: "reviewed", approvedById: user.id, approvedAt: new Date() },
      });
    } else if (action === "approve-action") {
      if (!isOwner) return fail("Only the Senior Pastor can approve action release.", 403);
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "VisionMeetingActionDraft" WHERE "id" = ${draftId} FOR UPDATE`;
        const lockedMeeting = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { approvedAt: true, transcriptStatus: true, recordingStatus: true },
        });
        if (!lockedMeeting?.approvedAt) return "reapproval-required";
        if (meetingProcessingLocked(lockedMeeting)) return "processing";
        const current = await tx.visionMeetingActionDraft.findUnique({ where: { id: draftId } });
        if (!current || current.meetingId !== id) return "invalid";
        if (current.milestoneId || current.status === "released") return "already-released";
        const plan = await tx.visionPlan.findUnique({ where: { id: current.planId }, select: { year: true, status: true } });
        const assigned = await tx.visionAssignment.findUnique({
          where: { planId_userId: { planId: current.planId, userId: current.assigneeId } },
        });
        if (!canAssignMeetingAction(plan, Boolean(assigned))) return "blocked";
        const milestone = await tx.visionMilestone.create({
          data: {
            planId: current.planId,
            assigneeId: current.assigneeId,
            kind: "custom",
            period: meetingActionPeriod(current.id),
            title: current.title,
            description: current.description,
            dueOn: current.dueOn,
          },
        });
        await tx.visionMeetingActionDraft.update({
          where: { id: current.id },
          data: {
            milestoneId: milestone.id,
            status: "released",
            approvedById: user.id,
            approvedAt: new Date(),
            releasedAt: new Date(),
          },
        });
        await tx.visionLeadershipMeeting.update({ where: { id }, data: { releasedAt: new Date() } });
        await tx.visionAuditEvent.create({
          data: { planId: current.planId, actorId: user.id, action: "milestone-created", detail: milestone.id },
        });
        return "released";
      });
      if (result === "reapproval-required") {
        return fail("Minutes or transcript changed after approval. Senior Pastor must approve again before release.", 409);
      }
      if (result === "blocked") {
        return fail("Approve the ministry vision and confirm the leader assignment first.", 409);
      }
      if (result === "processing") {
        return fail("Wait for transcription processing to finish before releasing actions.", 409);
      }
      if (result === "invalid") {
        return fail("Action not found.", 404);
      }
    } else {
      return fail("Invalid action.");
    }
  }

  return response({
    meeting: await prisma.visionLeadershipMeeting.findUnique({
      where: { id },
      include: meetingInclude,
    }),
    capabilities,
  });
}
