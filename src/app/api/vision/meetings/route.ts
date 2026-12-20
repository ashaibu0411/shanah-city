import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { validMeetingDay, canAssignMeetingAction, meetingActionPeriod } from "@/lib/vision-meeting-policy";
import { canManageVisionPlan, visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { generateMinutesDraft } from "@/lib/vision-meeting-assistant";
import {
  generateVisionMeetingDraft,
  isVisionMeetingAIConfigured,
  transcribeVisionMeetingAudio,
} from "@/lib/vision-meeting-ai";
import { readPrivateVisionMeetingRecording } from "@/lib/vision-meeting-private-storage";

export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => response({ error }, status);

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
  if (meeting.createdById === userId) return true;
  return participantHasUser(meeting.participants, userId);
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
    return response({ meeting, isOwner });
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
  });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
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

  if (action === "open") return response({ meeting });

  if (action === "save-notes") {
    if (!canEditMeeting) return fail("Only meeting owners can edit notes.", 403);
    const minutes = safeVisionString(data.minutes, 60000);
    const transcript = safeVisionString(data.transcript, 150000);
    const minutesChanged = minutes !== meeting.minutes;
    const transcriptChanged = transcript !== meeting.transcript;
    const approvalInvalidated = Boolean(meeting.approvedAt && (minutesChanged || transcriptChanged));
    const updated = await prisma.$transaction(async (tx) => {
      const nextMeeting = await tx.visionLeadershipMeeting.update({
        where: { id },
        data: {
          minutes,
          transcript,
          transcriptStatus: transcript ? "draft" : meeting.transcriptStatus,
          minutesStatus: minutes ? "draft" : meeting.minutesStatus,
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
    return response({
      meeting: updated,
      approvalInvalidated,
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
    const updated = await prisma.$transaction(async (tx) => {
      const nextMeeting = await tx.visionLeadershipMeeting.update({
        where: { id },
        data: {
          minutes: draftMinutes,
          minutesStatus: "draft",
          transcriptStatus: "draft",
          ...(meeting.approvedAt ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
        },
        include: meetingInclude,
      });
      if (meeting.approvedAt) {
        await tx.visionMeetingActionDraft.updateMany({
          where: { meetingId: id, milestoneId: null },
          data: { status: "draft", approvedById: null, approvedAt: null },
        });
      }
      return nextMeeting;
    });
    return response({
      meeting: updated,
      approvalInvalidated: Boolean(meeting.approvedAt),
    });
  }

  if (action === "request-transcription") {
    if (!canEditMeeting) return fail("Only authorized meeting editors can request transcription.", 403);
    const hasConsent = Boolean(meeting.consentConfirmedAt);
    if (!hasConsent) return fail("Recording and transcription require documented participant consent.");
    if (!isVisionMeetingAIConfigured()) {
      return fail("AI transcription is not configured for this environment.", 503);
    }
    const requestedRecordingId = safeVisionString(data.recordingId, 100);
    const recording = requestedRecordingId
      ? await prisma.visionMeetingRecording.findFirst({
          where: { id: requestedRecordingId, meetingId: id },
          orderBy: { createdAt: "desc" },
        })
      : await prisma.visionMeetingRecording.findFirst({
          where: { meetingId: id },
          orderBy: { createdAt: "desc" },
        });
    if (!recording) return fail("Upload a recording before requesting transcription.", 409);
    const bytes = await readPrivateVisionMeetingRecording(recording.storageRef);
    if (!bytes) return fail("Uploaded recording could not be read from private storage.", 409);
    await prisma.visionLeadershipMeeting.update({
      where: { id },
      data: { transcriptStatus: "processing", recordingStatus: "processing" },
    });
    const transcriptResult = await transcribeVisionMeetingAudio({
      bytes,
      fileName: recording.fileName,
      contentType: recording.contentType,
    });
    const knownMinistries = await prisma.visionPlan.findMany({
      where: { year: 2027 },
      select: { ministryKey: true },
    });
    const aiDraft = await generateVisionMeetingDraft({
      transcript: transcriptResult.transcript,
      meetingTitle: meeting.title,
      meetingOn: meeting.meetingOn,
      knownMinistries: knownMinistries.map((plan) => plan.ministryKey),
    });
    const approvalInvalidated = Boolean(meeting.approvedAt);
    const updated = await prisma.$transaction(async (tx) => {
      await tx.visionMeetingTranscriptDraft.create({
        data: {
          meetingId: id,
          sourceRecordingId: recording.id,
          provider: `${transcriptResult.provider}+${aiDraft.provider}`,
          model: `${transcriptResult.model}+${aiDraft.model}`,
          status: "draft",
          transcriptText: transcriptResult.transcript,
          minutesMarkdown: aiDraft.minutesMarkdown,
          extractedJson: {
            ministries: aiDraft.ministries,
            decisions: aiDraft.decisions,
            recommendations: aiDraft.recommendations,
            actionItems: aiDraft.actionItems,
          },
          createdById: user.id,
        },
      });
      if (approvalInvalidated) {
        await tx.visionMeetingActionDraft.updateMany({
          where: { meetingId: id, milestoneId: null },
          data: { status: "draft", approvedById: null, approvedAt: null },
        });
      }
      return tx.visionLeadershipMeeting.update({
        where: { id },
        data: {
          transcript: transcriptResult.transcript,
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
    });
  }

  if (action === "approve-minutes") {
    if (!isOwner) return fail("Only the Senior Pastor can approve minutes.", 403);
    return response({
      meeting: await prisma.visionLeadershipMeeting.update({
        where: { id },
        data: { approvedById: user.id, approvedAt: new Date(), minutesStatus: "approved", transcriptStatus: "reviewed" },
        include: meetingInclude,
      }),
    });
  }

  if (action === "draft-action") {
    if (!canEditMeeting) return fail("Only meeting owners can draft actions.", 403);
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
      const removed = await prisma.visionMeetingActionDraft.deleteMany({
        where: { id: draftId, meetingId: id, milestoneId: null },
      });
      if (!removed.count) return fail("Published actions cannot be discarded here.", 409);
    } else if (action === "review-action") {
      if (!isOwner) return fail("Only the Senior Pastor can review action release.", 403);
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
          select: { approvedAt: true },
        });
        if (!lockedMeeting?.approvedAt) return "reapproval-required";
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
  });
}
