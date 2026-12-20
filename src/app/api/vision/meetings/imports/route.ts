import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import {
  extractActionItemsFromImportedText,
  extractMeetingImportText,
  type MeetingImportFormat,
  type MeetingImportPlatform,
} from "@/lib/vision-meeting-import";

const respond = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => respond({ error }, status);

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

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Invalid import payload.");

  const meetingId = safeVisionString(form.get("meetingId"), 100);
  if (!meetingId) return fail("Meeting id is required.");
  const mode = safeVisionString(form.get("mode"), 20).toLowerCase();
  if (mode !== "transcript" && mode !== "actions") return fail("Invalid import mode.");
  const sourceLabel = safeVisionString(form.get("sourceLabel"), 180);
  const sourcePlatformRaw = safeVisionString(form.get("sourcePlatform"), 40).toLowerCase();
  const sourcePlatform: MeetingImportPlatform = (
    ["native", "microsoft-teams", "zoom", "text", "document", "pasted"].includes(sourcePlatformRaw)
      ? sourcePlatformRaw
      : "pasted"
  ) as MeetingImportPlatform;

  const meeting = await prisma.visionLeadershipMeeting.findUnique({
    where: { id: meetingId },
    include: { actions: { orderBy: { createdAt: "asc" } } },
  });
  if (!meeting) return fail("Meeting not found.", 404);
  if (!canReadMeeting(meeting, user.id, isOwner)) return fail("Not authorized.", 403);
  const ministries = await visionAccessibleMinistries(user.id, isOwner, {
    includeCares: false,
    requirePastoralRole: !isOwner,
  });
  const canEdit =
    isOwner ||
    meeting.createdById === user.id ||
    (participantHasUser(meeting.participants, user.id) && ministries.has(meeting.ministryKey));
  if (!canEdit) return fail("Only authorized meeting editors can import.", 403);
  if (processingLocked(meeting)) return fail("Meeting processing is in progress.", 409);

  const pastedText = safeVisionString(form.get("text"), 200000);
  const file = form.get("file");
  let bytes: Buffer | undefined;
  let fileName = "";
  let contentType = "";
  if (file instanceof File) {
    bytes = Buffer.from(await file.arrayBuffer());
    fileName = safeVisionString(file.name, 120) || "meeting-import";
    contentType = safeVisionString(file.type, 120);
  }
  const extracted = await extractMeetingImportText({
    bytes,
    fileName,
    contentType,
    pastedText,
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unable to parse imported content.";
    return { error: message } as const;
  });
  if ("error" in extracted) return fail(extracted.error, 400);
  const sourceFormat = extracted.format as MeetingImportFormat;
  const transcriptText = extracted.text;

  if (mode === "actions") {
    const actionItems = extractActionItemsFromImportedText(transcriptText);
    if (!actionItems.length) return fail("No action items were found in the imported content.", 400);
    await prisma.visionMeetingTranscriptDraft.create({
      data: {
        meetingId,
        sourceRecordingId: null,
        provider: "import",
        model: "action-import",
        status: "draft",
        transcriptText,
        minutesMarkdown: "",
        extractedJson: {
          importedActionOnly: true,
          sourcePlatform,
          sourceFormat,
          sourceLabel,
          actionItems,
        },
        createdById: user.id,
      },
    });
    return respond({ actionItems, sourcePlatform, sourceFormat });
  }

  let approvalInvalidated = false;
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "VisionLeadershipMeeting" WHERE "id" = ${meetingId} FOR UPDATE`;
    const locked = await tx.visionLeadershipMeeting.findUnique({
      where: { id: meetingId },
      select: { approvedAt: true, transcriptStatus: true, recordingStatus: true },
    });
    if (!locked) throw new Error("Meeting not found.");
    if (processingLocked(locked)) throw new Error("Meeting processing is in progress.");
    approvalInvalidated = Boolean(locked.approvedAt);
    await tx.visionMeetingTranscriptDraft.create({
      data: {
        meetingId,
        sourceRecordingId: null,
        provider: "import",
        model: "transcript-import",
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
        where: { meetingId, milestoneId: null },
        data: { status: "draft", approvedById: null, approvedAt: null },
      });
    }
    return tx.visionLeadershipMeeting.update({
      where: { id: meetingId },
      data: {
        transcript: transcriptText,
        transcriptStatus: "draft",
        minutesStatus: "draft",
        sourcePlatform,
        sourceFormat,
        sourceLabel,
        ...(approvalInvalidated ? { approvedById: null, approvedAt: null, releasedAt: null } : {}),
      },
      include: {
        actions: { orderBy: { createdAt: "asc" } },
        recordings: {
          orderBy: { createdAt: "desc" },
          select: { id: true, fileName: true, contentType: true, byteLength: true, source: true, createdAt: true },
          take: 12,
        },
        transcriptDrafts: {
          orderBy: { createdAt: "desc" },
          select: { id: true, provider: true, model: true, status: true, extractedJson: true, createdAt: true },
          take: 8,
        },
      },
    });
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unable to import transcript.";
    return { error: message } as const;
  });
  if ("error" in updated) {
    if (updated.error === "Meeting not found.") return fail(updated.error, 404);
    if (updated.error === "Meeting processing is in progress.") return fail(updated.error, 409);
    return fail("Unable to import transcript.", 500);
  }
  return respond({ meeting: updated, approvalInvalidated, sourcePlatform, sourceFormat }, 201);
}

