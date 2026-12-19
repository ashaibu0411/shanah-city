import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { validMeetingDay, canAssignMeetingAction, meetingActionPeriod } from "@/lib/vision-meeting-policy";

export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => response({ error }, status);

export async function GET() {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  if (!isOwner) return fail("Not authorized.", 403);
  const meetings = await prisma.visionLeadershipMeeting.findMany({
    where: { createdById: user.id }, orderBy: { meetingOn: "desc" },
    select: { id: true, title: true, meetingOn: true }, take: 100,
  });
  return response({ meetings });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  if (!isOwner) return fail("Not authorized.", 403);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return fail("Invalid request.");
  const action = safeVisionString(data.action, 40);
  if (action === "create") {
    const title = safeVisionString(data.title, 180);
    if (!title || !validMeetingDay(data.meetingOn) || data.consent !== true) return fail("Enter title, date and confirm participant consent.");
    return response({ meeting: await prisma.visionLeadershipMeeting.create({ data: {
      title, meetingOn: data.meetingOn, createdById: user.id, consentConfirmedAt: new Date(),
    }, include: { actions: true } }) }, 201);
  }
  const id = safeVisionString(data.meetingId, 100);
  const meeting = await prisma.visionLeadershipMeeting.findFirst({ where: { id, createdById: user.id }, include: { actions: { orderBy: { createdAt: "asc" } } } });
  if (!meeting) return fail("Meeting not found.", 404);
  if (action === "open") return response({ meeting });
  if (action === "save-notes") {
    return response({ meeting: await prisma.visionLeadershipMeeting.update({ where: { id }, data: {
      minutes: safeVisionString(data.minutes, 60000), transcript: safeVisionString(data.transcript, 150000),
    }, include: { actions: { orderBy: { createdAt: "asc" } } } }) });
  }
  if (action === "draft-action") {
    const planId = safeVisionString(data.planId, 100);
    const assigneeId = safeVisionString(data.assigneeId, 130);
    const title = safeVisionString(data.title, 180);
    const description = safeVisionString(data.description, 1600);
    const sourceRef = safeVisionString(data.sourceRef, 200);
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { year: true } });
    const assigned = await prisma.visionAssignment.findUnique({ where: { planId_userId: { planId, userId: assigneeId } } });
    if (!title || !validMeetingDay(data.dueOn) || plan?.year !== 2027 || !assigned) return fail("Choose a 2027 ministry, assigned leader, title and valid due date.");
    await prisma.visionMeetingActionDraft.create({ data: { meetingId: id, planId, assigneeId, title, description, dueOn: data.dueOn, sourceRef } });
  } else {
    const draftId = safeVisionString(data.draftId, 100);
    if (!meeting.actions.some(item => item.id === draftId)) return fail("Action not found.", 404);
    if (action === "discard-action") {
      const removed = await prisma.visionMeetingActionDraft.deleteMany({ where: { id: draftId, meetingId: id, milestoneId: null } });
      if (!removed.count) return fail("Published actions cannot be discarded here.", 409);
    } else if (action === "approve-action") {
      const result = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT "id" FROM "VisionMeetingActionDraft" WHERE "id" = ${draftId} FOR UPDATE`;
        const current = await tx.visionMeetingActionDraft.findUnique({ where: { id: draftId } });
        if (!current || current.meetingId !== id) return false;
        if (current.milestoneId) return true;
        const plan = await tx.visionPlan.findUnique({ where: { id: current.planId }, select: { year: true, status: true } });
        const assigned = await tx.visionAssignment.findUnique({ where: { planId_userId: { planId: current.planId, userId: current.assigneeId } } });
        if (!canAssignMeetingAction(plan, Boolean(assigned))) return false;
        const milestone = await tx.visionMilestone.create({ data: {
          planId: current.planId, assigneeId: current.assigneeId, kind: "custom", period: meetingActionPeriod(current.id),
          title: current.title, description: current.description, dueOn: current.dueOn,
        } });
        await tx.visionMeetingActionDraft.update({ where: { id: current.id }, data: { milestoneId: milestone.id } });
        await tx.visionAuditEvent.create({ data: { planId: current.planId, actorId: user.id, action: "milestone-created", detail: milestone.id } });
        return true;
      });
      if (!result) return fail("Approve the ministry vision and confirm the leader assignment first.", 409);
    } else return fail("Invalid action.");
  }
  return response({ meeting: await prisma.visionLeadershipMeeting.findUnique({ where: { id }, include: { actions: { orderBy: { createdAt: "asc" } } } }) });
}
