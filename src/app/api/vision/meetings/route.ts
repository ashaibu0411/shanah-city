import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { validMeetingDay, canAssignMeetingAction, meetingActionPeriod } from "@/lib/vision-meeting-policy";
import { canManageVisionPlan, visionAccessibleMinistries } from "@/lib/vision-workspace-access";
import { generateMinutesDraft } from "@/lib/vision-meeting-assistant";

export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => response({ error }, status);

export async function GET(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const ministries = await visionAccessibleMinistries(user.id, isOwner);
  const params = new URL(request.url).searchParams;
  const meetingId = safeVisionString(params.get("meetingId"), 100);

  if (meetingId) {
    const meeting = await prisma.visionLeadershipMeeting.findUnique({
      where: { id: meetingId },
      include: { actions: { orderBy: { createdAt: "asc" } } },
    });
    if (!meeting) return fail("Meeting not found.", 404);
    if (!isOwner && !ministries.has(meeting.ministryKey) && meeting.createdById !== user.id) {
      return fail("Not authorized.", 403);
    }
    return response({ meeting, isOwner });
  }

  const meetings = await prisma.visionLeadershipMeeting.findMany({
    where: isOwner
      ? {}
      : {
          OR: [
            { createdById: user.id },
            { ministryKey: { in: [...ministries] } },
          ],
        },
    orderBy: { meetingOn: "desc" },
    select: {
      id: true,
      title: true,
      meetingOn: true,
      ministryKey: true,
      minutesStatus: true,
      transcriptStatus: true,
    },
    take: 150,
  });
  return response({ meetings, isOwner });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return fail("Invalid request.");
  const action = safeVisionString(data.action, 40);
  const ministryKey = safeVisionString(data.ministryKey, 64) || "churchwide";
  const ministries = await visionAccessibleMinistries(user.id, isOwner);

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
            recordingStatus: "recorded",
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
    include: { actions: { orderBy: { createdAt: "asc" } } },
  });
  if (!meeting) return fail("Meeting not found.", 404);
  const canReadMeeting = isOwner || meeting.createdById === user.id || ministries.has(meeting.ministryKey);
  if (!canReadMeeting) return fail("Not authorized.", 403);
  const canEditMeeting = isOwner || meeting.createdById === user.id;

  if (action === "open") return response({ meeting });

  if (action === "save-notes") {
    if (!canEditMeeting) return fail("Only meeting owners can edit notes.", 403);
    const minutes = safeVisionString(data.minutes, 60000);
    const transcript = safeVisionString(data.transcript, 150000);
    return response({
      meeting: await prisma.visionLeadershipMeeting.update({
        where: { id },
        data: {
          minutes,
          transcript,
          transcriptStatus: transcript ? "draft" : meeting.transcriptStatus,
          minutesStatus: minutes ? "draft" : meeting.minutesStatus,
        },
        include: { actions: { orderBy: { createdAt: "asc" } } },
      }),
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
    return response({
      meeting: await prisma.visionLeadershipMeeting.update({
        where: { id },
        data: { minutes: draftMinutes, minutesStatus: "draft", transcriptStatus: "draft" },
        include: { actions: { orderBy: { createdAt: "asc" } } },
      }),
    });
  }

  if (action === "approve-minutes") {
    if (!isOwner) return fail("Only the Senior Pastor can approve minutes.", 403);
    return response({
      meeting: await prisma.visionLeadershipMeeting.update({
        where: { id },
        data: { approvedById: user.id, approvedAt: new Date(), minutesStatus: "approved", transcriptStatus: "reviewed" },
        include: { actions: { orderBy: { createdAt: "asc" } } },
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
      if (!meeting.approvedAt) return fail("Approve meeting minutes before releasing action steps.", 409);
      const result = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "VisionMeetingActionDraft" WHERE "id" = ${draftId} FOR UPDATE`;
        const current = await tx.visionMeetingActionDraft.findUnique({ where: { id: draftId } });
        if (!current || current.meetingId !== id) return false;
        if (current.milestoneId) return true;
        const plan = await tx.visionPlan.findUnique({ where: { id: current.planId }, select: { year: true, status: true } });
        const assigned = await tx.visionAssignment.findUnique({
          where: { planId_userId: { planId: current.planId, userId: current.assigneeId } },
        });
        if (!canAssignMeetingAction(plan, Boolean(assigned))) return false;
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
        return true;
      });
      if (!result) return fail("Approve the ministry vision and confirm the leader assignment first.", 409);
    } else {
      return fail("Invalid action.");
    }
  }

  return response({
    meeting: await prisma.visionLeadershipMeeting.findUnique({
      where: { id },
      include: { actions: { orderBy: { createdAt: "asc" } } },
    }),
  });
}
