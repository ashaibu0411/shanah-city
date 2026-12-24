import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { DIRECT_RECORDING_UNPUBLISHED, ownsMeetingProcessing, canRecoverMeetingProcessing, validMeetingDay, canAssignMeetingAction, meetingActionPeriod, participantHasUser, canAccessMeeting } from "@/lib/vision-meeting-policy";
import { canManageVisionPlan, visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { generateMinutesDraft } from "@/lib/vision-meeting-assistant";
import {
  generateVisionMeetingDraft,
  isVisionMeetingAIConfigured,
  visionMeetingAIConfigHint,
  transcribeVisionMeetingPart,
} from "@/lib/vision-meeting-ai";
import { createTranscriptionCheckpoint, parseTranscriptionCheckpoint, nextTranscriptionRecording,
  prepareBoundedTranscriptionPart, appendTranscriptionPart, transcriptionProgress, completeTranscription, ownsTranscriptionJob, activeTranscriptionLease } from "@/lib/vision-meeting-transcription-checkpoint";
import { extractActionItemsFromImportedText, type MeetingImportFormat, type MeetingImportPlatform } from "@/lib/vision-meeting-import";
import { getAskShepherdAiCapabilities } from "@/lib/ask-shepherd-ai-server";
import {
  isVisionMeetingStorageWritable,
  readPrivateVisionMeetingRecording,
  visionMeetingStorageConfigHint,
} from "@/lib/vision-meeting-private-storage";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const response = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => response({ error }, status);
const transcriptionFailure = (error: string) => response({ error }, 502);

function meetingProcessingLocked(meeting: { transcriptStatus: string; recordingStatus: string }) {
  return meeting.transcriptStatus === "processing" || meeting.recordingStatus === "processing";
}

function requestedRecordingIds(input: unknown) {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length === 0 || input.length > 12 ||
      input.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > 100)) return null;
  return [...new Set(input.map((item: string) => item.trim()))];
}

const meetingInclude = {
  transcriptionJob: { select: { id: true, completedRecordings: true, totalRecordings: true, completedParts: true, readyForAnalysis: true, leaseAt: true } },
  actions: { orderBy: { createdAt: "asc" as const } },
  recordings: {
    where: { source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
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

function meetingContinuitySummary(input: {
  priorMinutes: string[];
  openActions: Array<{ title: string; dueOn: string; status: string }>;
}) {
  const decisions = input.priorMinutes
    .flatMap((entry) => entry.split(/\r?\n/))
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line) || /\b(decision|decide|approved|agreed)\b/i.test(line))
    .slice(0, 8)
    .map((line) => line.replace(/^[-*]\s+/, ""));
  const outstanding = input.openActions
    .filter((item) => item.status !== "complete")
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
    .slice(0, 12);
  return { decisions, outstanding };
}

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
    const priorMeetingCandidates = await prisma.visionLeadershipMeeting.findMany({
      where: {
        id: { not: meeting.id },
        ministryKey: meeting.ministryKey,
        meetingOn: { lte: meeting.meetingOn },
      },
      orderBy: [{ meetingOn: "desc" }],
      ...(isOwner ? { take: 3 } : {}),
      select: { id: true, meetingOn: true, title: true, minutes: true, createdById: true, ministryKey: true, participants: true },
    });
    const priorMeetings = priorMeetingCandidates.filter((item) => canAccessMeeting(item, user.id, isOwner)).slice(0, 3);
    const linkedActions = await prisma.visionMeetingActionDraft.findMany({
      where: { meetingId: { in: priorMeetings.map((item) => item.id) }, milestoneId: { not: null } },
      select: { milestoneId: true, title: true, dueOn: true },
    });
    const milestones = await prisma.visionMilestone.findMany({
      where: { id: { in: linkedActions.map((item) => item.milestoneId!).filter(Boolean) } },
      select: { id: true, status: true },
    });
    const milestoneStatus = new Map(milestones.map((item) => [item.id, item.status]));
    const continuity = meetingContinuitySummary({
      priorMinutes: priorMeetings.map((item) => item.minutes).filter(Boolean),
      openActions: linkedActions.map((item) => ({
        title: item.title,
        dueOn: item.dueOn,
        status: item.milestoneId ? milestoneStatus.get(item.milestoneId) || "pending" : "pending",
      })),
    });
    return response({ meeting, isOwner, capabilities, continuity });
  }

  const meetings = await prisma.visionLeadershipMeeting.findMany({
    where: isOwner ? {} : {},
    orderBy: { meetingOn: "desc" },
    select: {
      id: true,
      title: true,
      meetingOn: true,
      ministryKey: true,
      sourcePlatform: true,
      sourceFormat: true,
      createdById: true,
      participants: true,
      minutesStatus: true,
      transcriptStatus: true,
      approvedAt: true,
      actions: {
        select: {
          id: true,
          status: true,
          dueOn: true,
          milestoneId: true,
        },
      },
    },
    take: isOwner ? 150 : 300,
  });
  const visibleMeetings = isOwner
    ? meetings
    : meetings.filter((meeting) => canAccessMeeting(meeting, user.id, false));
  return response({
    meetings: visibleMeetings.map((meeting) => {
      const totalActions = meeting.actions.length;
      const openActions = meeting.actions.filter((item) => item.status !== "released").length;
      const overdueActions = meeting.actions.filter(
        (item) => item.status !== "released" && item.dueOn < new Date().toISOString().slice(0, 10),
      ).length;
      const releasedActions = meeting.actions.filter((item) => item.status === "released").length;
      return {
        id: meeting.id,
        title: meeting.title,
        meetingOn: meeting.meetingOn,
        ministryKey: meeting.ministryKey,
        sourcePlatform: meeting.sourcePlatform,
        sourceFormat: meeting.sourceFormat,
        approvedAt: meeting.approvedAt,
        minutesStatus: meeting.minutesStatus,
        transcriptStatus: meeting.transcriptStatus,
        actionSummary: {
          total: totalActions,
          open: openActions,
          overdue: overdueActions,
          released: releasedActions,
        },
      };
    }),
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
            sourcePlatform: "native",
            sourceFormat: "manual",
            sourceLabel: "",
            participants: Array.isArray(data.participants) ? data.participants.slice(0, 100) : null,
            createdById: user.id,
            consentConfirmedAt: new Date(),
            recordingStatus: "not_recorded",
            transcriptStatus: "draft",
            minutesStatus: "draft",
          },
          include: meetingInclude,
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

  if (action === "recover-processing") {
    if (!canEditMeeting || (!isOwner && !ministries.has(meeting.ministryKey))) return fail("Only authorized meeting editors can recover processing.", 403);
    const recovered = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
      const locked = await tx.visionLeadershipMeeting.findUnique({
        where: { id },
        select: { createdById: true, participants: true, ministryKey: true, transcriptStatus: true, recordingStatus: true, updatedAt: true, approvedAt: true },
      });
      if (!locked) return { error: "Meeting not found.", status: 404 };
      if (!canAccessMeeting(locked, user.id, isOwner) || (!isOwner && !ministries.has(locked.ministryKey))) return { error: "Not authorized.", status: 403 };
      const pendingJob = await tx.visionMeetingTranscriptionJob.findUnique({ where: { meetingId: id }, select: { id: true } });
      if (pendingJob) return { error: "This transcription has saved progress. Resume it or explicitly discard it instead.", status: 409 };
      if (!canRecoverMeetingProcessing(locked)) return { error: "Recovery is available only after processing has been interrupted for at least 15 minutes. Re-open the meeting to check its current state.", status: 409 };
      const remaining = await tx.visionMeetingRecording.count({ where: { meetingId: id, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } } });
      const updated = await tx.visionLeadershipMeeting.update({
        where: { id },
        data: {
          transcriptStatus: locked.approvedAt ? "reviewed" : "draft",
          recordingStatus: remaining > 0 ? "uploaded" : "not_recorded",
        },
        include: meetingInclude,
      });
      return { meeting: updated };
    });
    if ("error" in recovered) return fail(recovered.error ?? "Unable to recover processing.", recovered.status ?? 409);
    return response({ meeting: recovered.meeting, capabilities });
  }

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

  if (action === "import-transcript") {
    if (!canEditMeeting) return fail("Only meeting owners can import transcript text.", 403);
    const transcriptText = safeVisionString(data.transcript, 150000);
    if (!transcriptText) return fail("Transcript text is required.");
    const platformRaw = safeVisionString(data.sourcePlatform, 40).toLowerCase();
    const formatRaw = safeVisionString(data.sourceFormat, 40).toLowerCase();
    const sourceLabel = safeVisionString(data.sourceLabel, 180);
    const sourcePlatform: MeetingImportPlatform = (
      ["native", "microsoft-teams", "zoom", "text", "document", "pasted"].includes(platformRaw)
        ? platformRaw
        : "pasted"
    ) as MeetingImportPlatform;
    const sourceFormat: MeetingImportFormat = (
      ["txt", "vtt", "srt", "docx", "pdf", "pasted"].includes(formatRaw) ? formatRaw : "pasted"
    ) as MeetingImportFormat;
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
      await tx.visionMeetingTranscriptDraft.create({
        data: {
          meetingId: id,
          sourceRecordingId: null,
          provider: "import",
          model: "none",
          status: "draft",
          transcriptText,
          minutesMarkdown: "",
          extractedJson: {
            imported: true,
            sourcePlatform,
            sourceFormat,
            sourceLabel,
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
          transcript: transcriptText,
          transcriptStatus: "draft",
          minutesStatus: "draft",
          sourcePlatform,
          sourceFormat,
          sourceLabel,
          ...(approvalInvalidated ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
        },
        include: meetingInclude,
      });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to import transcript.";
      if (message === "Meeting not found.") return fail(message, 404);
      if (message === "Meeting processing is in progress.") return fail(message, 409);
      return fail("Unable to import transcript.", 500);
    }
    return response({ meeting: updated, approvalInvalidated, capabilities, imported: true });
  }

  if (action === "analyze-transcript") {
    if (!canEditMeeting || (!isOwner && !ministries.has(meeting.ministryKey))) return fail("Only authorized meeting editors can run transcript analysis.", 403);
    if (!isVisionMeetingAIConfigured()) return fail(visionMeetingAIConfigHint(), 503);
    const transcriptInput = safeVisionString(data.transcript, 150000) || meeting.transcript;
    if (!transcriptInput) return fail("Import or enter transcript text before AI analysis.");
    const start = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
      const lockedMeeting = await tx.visionLeadershipMeeting.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          meetingOn: true,
          createdById: true, participants: true, ministryKey: true, consentConfirmedAt: true,
          transcriptStatus: true,
          recordingStatus: true,
        },
      });
      if (!lockedMeeting) return { error: "Meeting not found." as const };
      if (!canAccessMeeting(lockedMeeting, user.id, isOwner) || (!isOwner && !ministries.has(lockedMeeting.ministryKey))) return { error: "Not authorized." as const };
      if (!lockedMeeting.consentConfirmedAt) return { error: "Documented participant consent is required." as const };
      if (meetingProcessingLocked(lockedMeeting)) {
        return { error: "Another transcription or recording workflow is already processing for this meeting." as const };
      }
      const lease = await tx.visionLeadershipMeeting.update({
        where: { id },
        data: { transcriptStatus: "processing" },
        select: { updatedAt: true },
      });
      return {
        lease: lease.updatedAt,
        meetingTitle: lockedMeeting.title,
        meetingOn: lockedMeeting.meetingOn,
      };
    });
    if ("error" in start) {
      const message = start.error || "Unable to start transcript analysis.";
      return fail(message, message === "Meeting not found." ? 404 : message === "Not authorized." ? 403 : 409);
    }
    let aiDraft: Awaited<ReturnType<typeof generateVisionMeetingDraft>>;
    try {
      const knownMinistries = await prisma.visionPlan.findMany({ where: { year: 2027 }, select: { ministryKey: true } });
      aiDraft = await generateVisionMeetingDraft({
        transcript: transcriptInput,
        meetingTitle: start.meetingTitle,
        meetingOn: start.meetingOn,
        knownMinistries: knownMinistries.map((plan) => plan.ministryKey),
      });
    } catch (error) {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { transcriptStatus: true, recordingStatus: true, updatedAt: true, approvedAt: true },
        });
        if (!locked || !ownsMeetingProcessing(locked, start.lease)) return;
        await tx.visionLeadershipMeeting.update({
          where: { id },
          data: { transcriptStatus: locked.approvedAt ? "reviewed" : "draft" },
        });
      });
      const message = error instanceof Error ? error.message : "AI analysis failed.";
      return transcriptionFailure(message);
    }
    let approvalInvalidated = false;
    let updated: Awaited<ReturnType<typeof prisma.visionLeadershipMeeting.update>>;
    try {
      updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
      const locked = await tx.visionLeadershipMeeting.findUnique({
        where: { id },
        select: { approvedAt: true, transcriptStatus: true, recordingStatus: true, updatedAt: true, createdById: true, participants: true, ministryKey: true, consentConfirmedAt: true },
      });
      if (!locked) throw new Error("Meeting not found.");
      if (!ownsMeetingProcessing(locked, start.lease) || !locked.consentConfirmedAt || !canAccessMeeting(locked, user.id, isOwner) || (!isOwner && !ministries.has(locked.ministryKey))) throw new Error("Meeting analysis state changed. Re-open the meeting and retry.");
      approvalInvalidated = Boolean(locked.approvedAt);
      await tx.visionMeetingTranscriptDraft.create({
        data: {
          meetingId: id,
          sourceRecordingId: null,
          provider: "ask-shepherd",
          model: aiDraft.model,
          status: "draft",
          transcriptText: aiDraft.transcript,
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
            imported: true,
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
          transcript: aiDraft.transcript,
          minutes: aiDraft.minutesMarkdown,
          transcriptStatus: "draft",
          minutesStatus: "draft",
          ...(approvalInvalidated ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
        },
        include: meetingInclude,
      });
      });
    } catch (error) {
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { transcriptStatus: true, recordingStatus: true, updatedAt: true, approvedAt: true },
        });
        if (!locked || !ownsMeetingProcessing(locked, start.lease)) return;
        await tx.visionLeadershipMeeting.update({
          where: { id },
          data: { transcriptStatus: locked.approvedAt ? "reviewed" : "draft" },
        });
      });
      const message = error instanceof Error ? error.message : "Unable to save AI analysis.";
      if (message === "Meeting not found.") return fail(message, 404);
      if (message === "Meeting analysis state changed. Re-open the meeting and retry.") return fail(message, 409);
      return fail("Unable to save AI analysis.", 500);
    }
    return response({ meeting: updated, approvalInvalidated, capabilities, analyzed: true });
  }

  if (action === "import-action-items") {
    if (!canEditMeeting) return fail("Only meeting owners can import action items.", 403);
    if (meetingProcessingLocked(meeting)) {
      return fail("Wait for processing to finish before importing action items.", 409);
    }
    const rawText = safeVisionString(data.actionText, 150000);
    const provided = Array.isArray(data.actionItems) ? data.actionItems : null;
    const parsed =
      provided?.map((item: Record<string, unknown>) => ({
        title: safeVisionString(item?.title, 180),
        detail: safeVisionString(item?.detail, 800),
        suggestedOwnerName: safeVisionString(item?.suggestedOwnerName, 120),
        suggestedDueDate: safeVisionString(item?.suggestedDueDate, 20),
        ministryKey: safeVisionString(item?.ministryKey, 64),
        priority: safeVisionString(item?.priority, 16),
      })) ||
      (rawText ? extractActionItemsFromImportedText(rawText) : []);
    const filtered = parsed
      .map((item: { title: string; detail: string; suggestedOwnerName: string; suggestedDueDate: string; ministryKey: string; priority: string }) => ({
        title: item.title,
        detail: item.detail || item.title,
        suggestedOwnerName: item.suggestedOwnerName,
        suggestedDueDate: /^\d{4}-\d{2}-\d{2}$/.test(item.suggestedDueDate) ? item.suggestedDueDate : "",
        ministryKey: item.ministryKey,
        priority: ["low", "medium", "high", "critical"].includes(item.priority) ? item.priority : "medium",
      }))
      .filter((item: { title: string }) => item.title.length > 0)
      .slice(0, 40);
    if (!filtered.length) return fail("No action items found in import.");
    await prisma.visionMeetingTranscriptDraft.create({
      data: {
        meetingId: id,
        sourceRecordingId: null,
        provider: "import",
        model: "manual-action-import",
        status: "draft",
        transcriptText: rawText || "",
        minutesMarkdown: "",
        extractedJson: { actionItems: filtered, importedActionOnly: true },
        createdById: user.id,
      },
    });
    return response({ meeting: await prisma.visionLeadershipMeeting.findUnique({ where: { id }, include: meetingInclude }), importedActions: filtered, capabilities });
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
    if (!canEditMeeting || (!isOwner && !ministries.has(meeting.ministryKey))) return fail("Only authorized meeting editors can request transcription.", 403);
    if (!isVisionMeetingAIConfigured()) {
      return fail(visionMeetingAIConfigHint(), 503);
    }
    const requestedRecordingId = safeVisionString(data.recordingId, 100);
    const requestedIds = requestedRecordingIds(data.recordingIds);
    const allRecordings = data.allRecordings === true;
    if (!requestedIds || (allRecordings && (requestedRecordingId || requestedIds.length))) {
      return fail("Choose all recordings or up to 12 valid recording segment IDs. No partial selection was started.");
    }
    const start = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
      const lockedMeeting = await tx.visionLeadershipMeeting.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          meetingOn: true,
          consentConfirmedAt: true, createdById: true, participants: true, ministryKey: true,
          transcriptStatus: true,
          recordingStatus: true,
        },
      });
      if (!lockedMeeting) return { error: "Meeting not found." as const };
      if (!canAccessMeeting(lockedMeeting, user.id, isOwner) || (!isOwner && !ministries.has(lockedMeeting.ministryKey))) return { error: "Not authorized." as const };
      if (!lockedMeeting.consentConfirmedAt) {
        return { error: "Recording and transcription require documented participant consent." as const };
      }
      if (meetingProcessingLocked(lockedMeeting)) {
        return { error: "Another transcription or recording workflow is already processing for this meeting." as const };
      }
      const pending = await tx.visionMeetingRecording.findFirst({ where: { meetingId: id, source: { in: DIRECT_RECORDING_UNPUBLISHED } }, select: { id: true } });
      if (pending) return { error: "A recording upload is unfinished. Complete or discard it before transcription; no audio was omitted." as const };
      const recordings = allRecordings
        ? await tx.visionMeetingRecording.findMany({
            where: { meetingId: id, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            take: 13,
          })
        : requestedIds.length
        ? await tx.visionMeetingRecording.findMany({
            where: { meetingId: id, id: { in: requestedIds }, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          })
        : requestedRecordingId
          ? await tx.visionMeetingRecording.findMany({
              where: { meetingId: id, id: requestedRecordingId, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
              orderBy: { createdAt: "asc" },
              take: 1,
            })
          : await tx.visionMeetingRecording.findMany({
              where: { meetingId: id, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
              orderBy: { createdAt: "desc" },
              take: 1,
            });
      if (recordings.length > 12) {
        return { error: "More than 12 recording segments are present. A complete transcription cannot be started yet; no segments were omitted." as const };
      }
      if (requestedIds.length && recordings.length !== requestedIds.length) {
        return { error: "One or more selected recording segments were not found." as const };
      }
      if (!recordings.length) return { error: "Upload a recording before requesting transcription." as const };
      let checkpoint: ReturnType<typeof createTranscriptionCheckpoint>;
      try { checkpoint = createTranscriptionCheckpoint(recordings); }
      catch { return { error: "The selected recording metadata is invalid. No transcription was started." as const }; }
      await tx.visionMeetingTranscriptionJob.create({
        data: { meetingId: id, requestedById: user.id, checkpoint, ...transcriptionProgress(checkpoint) },
      });
      return { meeting: await tx.visionLeadershipMeeting.update({
        where: { id }, data: { transcriptStatus: "processing", recordingStatus: "processing" }, include: meetingInclude,
      }) };
    });
    if ("error" in start) {
      const message = start.error || "Unable to start transcription.";
      return fail(message, message === "Meeting not found." ? 404 : message === "Not authorized." ? 403 : 409);
    }
    return response({ meeting: start.meeting, capabilities });
  }

  // All provider work is explicitly initiated by an authorized meeting editor.
  // A request advances at most one bounded audio part, or one final analysis.
  if (action === "advance-transcription" || action === "discard-transcription") {
    if (!canEditMeeting || (!isOwner && !ministries.has(meeting.ministryKey))) return fail("Only authorized meeting editors can manage this transcription.", 403);
    if (action === "advance-transcription" && !isVisionMeetingAIConfigured()) return fail(visionMeetingAIConfigHint(), 503);
    const jobId = safeVisionString(data.jobId, 100);
    if (!jobId) return fail("Open the meeting to find its current transcription.");
    const leaseToken = randomUUID();
    const start = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
      const locked = await tx.visionLeadershipMeeting.findUnique({ where: { id } });
      if (!locked) return { error: "Meeting not found.", status: 404 };
      if (!canAccessMeeting(locked, user.id, isOwner) || (!isOwner && !ministries.has(locked.ministryKey))) return { error: "Not authorized.", status: 403 };
      const job = await tx.visionMeetingTranscriptionJob.findUnique({ where: { meetingId: id } });
      if (!job || job.id !== jobId || !meetingProcessingLocked(locked)) return { error: "Transcription state changed. Re-open the meeting.", status: 409 };
      if (activeTranscriptionLease(job.leaseAt)) {
        return { error: "Another request is processing this meeting. Re-open it or wait for interrupted processing to become recoverable.", status: 409 };
      }
      if (action === "discard-transcription") {
        if (data.confirm !== true) return { error: "Confirm discarding the unpublished transcription progress.", status: 400 };
        await tx.visionMeetingTranscriptionJob.delete({ where: { id: job.id } });
        const remaining = await tx.visionMeetingRecording.count({ where: { meetingId: id, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } } });
        return { discarded: await tx.visionLeadershipMeeting.update({
          where: { id }, data: { transcriptStatus: locked.approvedAt ? "reviewed" : "draft", recordingStatus: remaining ? "uploaded" : "not_recorded" }, include: meetingInclude,
        }) };
      }
      if (!locked.consentConfirmedAt) return { error: "Recording and transcription require documented participant consent.", status: 403 };
      let checkpoint: ReturnType<typeof parseTranscriptionCheckpoint>;
      try { checkpoint = parseTranscriptionCheckpoint(job.checkpoint); }
      catch { return { error: "Saved transcription progress is invalid. Discard the unpublished progress to retry from the original recordings.", status: 409 }; }
      await tx.visionMeetingTranscriptionJob.update({ where: { id: job.id }, data: { leaseToken, leaseAt: new Date() } });
      return { checkpoint, meetingTitle: locked.title, meetingOn: locked.meetingOn, requestedById: job.requestedById };
    });
    if ("error" in start) return fail(start.error ?? "Unable to advance transcription.", start.status ?? 409);
    if ("discarded" in start) return response({ meeting: start.discarded, capabilities });
    // Lock and verify the exact job and lease immediately before saving any provider result.
    // A worker whose lease expired or was discarded cannot publish a stale result.
    const stateChanged = "Meeting is no longer in transcription processing state.";
    async function confirmScope() {
      const currentActor = await getVisionActor();
      if (currentActor.user?.id !== user!.id || currentActor.isOwner !== isOwner) throw new Error(stateChanged);
      if (isOwner) return;
      const currentMinistries = await visionAccessibleMinistries(user!.id, isOwner, { includeCares: false, requirePastoralRole: true });
      if (!currentMinistries.has(meeting!.ministryKey)) throw new Error(stateChanged);
    }
    try {
      const source = nextTranscriptionRecording(start.checkpoint);
      if (source) {
        const recording = await prisma.visionMeetingRecording.findFirst({
          where: { id: source.id, meetingId: id, source: { notIn: DIRECT_RECORDING_UNPUBLISHED } },
        });
        if (!recording) throw new Error("The selected recording is unavailable. No partial draft was published.");
        const bytes = await readPrivateVisionMeetingRecording(recording.storageRef);
        if (!bytes) throw new Error("The selected private recording could not be read. Saved progress was retained.");
        const part = await prepareBoundedTranscriptionPart(start.checkpoint, recording, bytes);
        const result = await transcribeVisionMeetingPart(part.audio, part.identity.index + 1);
        const checkpoint = appendTranscriptionPart(start.checkpoint, { ...part.identity, transcript: result.transcript, model: result.model });
        await confirmScope();
        const updated = await prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
          const locked = await tx.visionLeadershipMeeting.findUnique({ where: { id } });
          const job = await tx.visionMeetingTranscriptionJob.findUnique({ where: { meetingId: id }, select: { id: true, leaseToken: true } });
          if (!locked || !meetingProcessingLocked(locked) || !locked.consentConfirmedAt ||
              !canAccessMeeting(locked, user.id, isOwner) || (!isOwner && !ministries.has(locked.ministryKey)) ||
              !ownsTranscriptionJob(job, jobId, leaseToken)) throw new Error(stateChanged);
          await tx.visionMeetingTranscriptionJob.update({
            where: { id: jobId }, data: { checkpoint, ...transcriptionProgress(checkpoint), leaseAt: null, leaseToken: null },
          });
          return tx.visionLeadershipMeeting.findUniqueOrThrow({ where: { id }, include: meetingInclude });
        });
        return response({ meeting: updated, capabilities });
      }

      const complete = completeTranscription(start.checkpoint);
      const combinedTranscript = complete.transcript;
      const transcriptionModels = complete.models;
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
      await confirmScope();
      let approvalInvalidated = false;
      const updated = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${id} FOR UPDATE`;
        const locked = await tx.visionLeadershipMeeting.findUnique({
          where: { id },
          select: { approvedAt: true, transcriptStatus: true, recordingStatus: true, updatedAt: true, createdById: true, participants: true, ministryKey: true, consentConfirmedAt: true },
        });
        if (!locked) throw new Error("Meeting not found.");
        const job = await tx.visionMeetingTranscriptionJob.findUnique({ where: { meetingId: id }, select: { id: true, leaseToken: true } });
        if (!meetingProcessingLocked(locked) || !locked.consentConfirmedAt || !canAccessMeeting(locked, user.id, isOwner) || (!isOwner && !ministries.has(locked.ministryKey)) || !ownsTranscriptionJob(job, jobId, leaseToken)) throw new Error(stateChanged);
        approvalInvalidated = Boolean(locked.approvedAt);
        const sourceRecordingId = start.checkpoint.recordings.length === 1 ? start.checkpoint.recordings[0]?.id : null;
        const sourceRecordingIds = start.checkpoint.recordings.map((recording) => recording.id);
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
          provider: "ask-shepherd",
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
          createdById: start.requestedById,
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
        await tx.visionMeetingTranscriptionJob.delete({ where: { id: jobId } });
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
      // Release only this worker's lease; leave earlier successful parts intact.
      // If a function dies before this runs, a stale lease can be reclaimed after 15 minutes.
      await prisma.visionMeetingTranscriptionJob.updateMany({
        where: { id: jobId, meetingId: id, leaseToken }, data: { leaseAt: null, leaseToken: null },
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
