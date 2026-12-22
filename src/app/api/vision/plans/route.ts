import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { VISION_2027_DRAFTS } from "@/lib/vision-2027-drafts";
import { notifyVisionLeader } from "@/lib/vision-center-notify-server";
import { visionManualReminderSlot } from "@/lib/vision-review-notifications";
import { notifyVisionFeedbackSubmitted, sendOutstandingVisionReviewReminder } from "@/lib/vision-review-notifications-server";
import { getUserById } from "@/lib/auth-server";
import { getGroups } from "@/lib/group-server";
import { getVisionActor, canReadVision, safeVisionString, VISION_MINISTRIES } from "@/lib/vision-center-access-server";
import { getPastoralRoleAssignments, getPastoralReviewerUserIds } from "@/lib/pastoral-roles-server";
import { normalizeVisionReferenceUrl } from "@/lib/vision-center-reference-url";
import { provisionVisionMilestones } from "@/lib/vision-milestones";

function deny(code = 403) { return NextResponse.json({ error: code === 401 ? "Sign in required." : "Not authorized." }, { status: code }); }
function invalid(message: string) { return NextResponse.json({ error: message }, { status: 400 }); }
function audit(planId: string, actorId: string, action: string, detail?: string) {
  return prisma.visionAuditEvent.create({ data: { planId, actorId, action, detail } });
}

export async function GET(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return deny(401);
  const params = new URL(request.url).searchParams;
  // Owners can locate any registered member, not only group admins/role-holders.
  // Keep this private; never expose member directory through public vision links.
  if (params.has("memberSearch")) {
    if (!isOwner) return deny();
    const query = safeVisionString(params.get("memberSearch"), 120);
    if (query.length < 2) return NextResponse.json({ memberResults: [] });
    const users = await prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { email: { contains: query, mode: "insensitive" } },
          { displayName: { contains: query, mode: "insensitive" } },
        ],
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, displayName: true, email: true },
      take: 40,
    });
    return NextResponse.json({
      memberResults: users.map(u => ({
        id: u.id, name: u.displayName || u.name, email: u.email,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (params.has("feedbackInbox")) {
    if (!isOwner) return deny();
    const feedback = await prisma.visionComment.findMany({
      where: { plan: { year: 2027 }, authorId: { not: user.id } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 250,
      select: { id: true, planId: true, authorId: true, authorName: true, kind: true, sectionKey: true, body: true, decision: true, decisionNote: true, createdAt: true, plan: { select: { title: true } } },
    });
    return NextResponse.json({ feedback }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const planId = params.get("planId");
  if (planId) {
    if (!(await canReadVision(planId, user.id, isOwner))) return deny();
    const plan = await prisma.visionPlan.findUnique({
      where: { id: planId },
      include: {
        assignments: isOwner ? true : { where: { userId: user.id } },
        comments: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 250 },
        audits: isOwner ? { orderBy: { createdAt: "desc" }, take: 120 } : false,
      },
    });
    if (!plan) return NextResponse.json({ error: "Not found." }, { status: 404 });
    // Deep links still resolve older comments outside the latest discussion window.
    const commentId = safeVisionString(params.get("comment"), 120);
    if (commentId && !plan.comments.some(comment => comment.id === commentId)) {
      const target = await prisma.visionComment.findFirst({ where: { id: commentId, planId } });
      if (target) plan.comments.push(target);
    }
    return NextResponse.json({ plan, isOwner }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const plans = await prisma.visionPlan.findMany({
    where: isOwner ? { year: 2027 } : { year: 2027, assignments: { some: { userId: user.id } } },
    include: { assignments: isOwner ? true : { where: { userId: user.id } }, _count: { select: { comments: true } } },
    orderBy: { title: "asc" },
  });
  const leaders = isOwner ? await (async () => {
    const groups = await getGroups();
    const roles = await getPastoralRoleAssignments();
    const ids = [...new Set([roles.seniorPastorUserId, roles.associatePastorUserId, ...groups.flatMap(g => [...g.adminIds, ...(g.assistantAdminIds || [])]), ...plans.flatMap(p => p.assignments.map(assignment => assignment.userId))].filter(Boolean) as string[])];
    const users = await Promise.all(ids.map(getUserById));
    return users.filter((u): u is NonNullable<typeof u> => Boolean(u))
      .map(u => ({ id: u.id, name: u.name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  })() : [];
  const pastoralIds = isOwner ? await getPastoralReviewerUserIds() : [];
  const pastoralReviewers = leaders.filter(leader => pastoralIds.includes(leader.id) && leader.id !== user.id);
  return NextResponse.json({ plans, isOwner, ministries: isOwner ? VISION_MINISTRIES : [], leaders, pastoralReviewers });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return deny(401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return invalid("Invalid request.");
  const action = safeVisionString(body.action, 48);
  if (action === "comment") {
    const planId = safeVisionString(body.planId, 100);
    if (!(await canReadVision(planId, user.id, isOwner))) return deny();
    const currentPlan = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { status: true } });
    if (!currentPlan) return invalid("Vision plan not found.");
    // Discussion remains open after approval; approved pastoral content stays immutable.
    const text = safeVisionString(body.body, 8000);
    if (!text) return invalid("Enter a question or suggestion.");
    const kind = body.kind === "idea" || body.kind === "design" ? "idea" : "question";
    const sectionKey = safeVisionString(body.sectionKey, 100) || "general";
    const reference = normalizeVisionReferenceUrl(body.referenceUrl);
    if (reference.error) return invalid(reference.error);
    const referenceUrl = reference.url;
    const comment = await prisma.visionComment.create({ data: { planId, authorId: user.id, authorName: user.name, body: text, kind, sectionKey, referenceUrl } });
    await audit(planId, user.id, "comment", kind);
    // One shared discussion notification path for every author, including the Senior Pastor.
    await notifyVisionFeedbackSubmitted({ planId, authorId: user.id, authorName: user.name, commentId: comment.id });
    return NextResponse.json({ comment }, { status: 201 });
  }
  if (!isOwner) return deny();
  if (action === "initialize-2027") {
    let created = 0;
    for (const draft of VISION_2027_DRAFTS) {
      const existing = await prisma.visionPlan.findUnique({ where: { year_ministryKey: { year: 2027, ministryKey: draft.ministryKey } } });
      if (existing) continue;
      const plan = await prisma.visionPlan.create({
        data: { year: 2027, ministryKey: draft.ministryKey, title: draft.title, summary: draft.summary, content: draft.content, createdById: user.id },
      });
      await audit(plan.id, user.id, "initialized-working-draft");
      created++;
    }
    return NextResponse.json({ created });
  }
  if (action === "create") {
    const ministryKey = safeVisionString(body.ministryKey, 50);
    const ministry = VISION_MINISTRIES.find(x => x.key === ministryKey);
    if (!ministry) return invalid("Choose a ministry.");
    const summary = safeVisionString(body.summary, 1000);
    const content = safeVisionString(body.content, 20000);
    if (!content) return invalid("Enter the pastoral direction.");
    const plan = await prisma.visionPlan.create({
      data: { year: 2027, ministryKey, title: ministry.title, summary, content, createdById: user.id },
    }).catch(() => null);
    if (!plan) return invalid("A plan for this ministry may already exist.");
    await audit(plan.id, user.id, "created");
    return NextResponse.json({ plan }, { status: 201 });
  }
  if (action === "remind-outstanding-reviewers" || action === "resend-master-pastoral-notification") {
    const planId = safeVisionString(body.planId, 100);
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { id: true, year: true, ministryKey: true } });
    if (!plan || plan.year !== 2027 || plan.ministryKey !== "churchwide") {
      return invalid("Only the 2027 Master Vision can be resent to pastors.");
    }
    const delivery = await sendOutstandingVisionReviewReminder({
      planId,
      actorId: user.id,
      slot: visionManualReminderSlot(new Date()),
      cooldownMs: 15 * 60 * 1000,
    });
    if (delivery.cooldown) return NextResponse.json({ error: "A reminder was already attempted recently. Try again in 15 minutes." }, { status: 429 });
    if (!delivery.eligible) return NextResponse.json({ ...delivery, targeted: 0, message: "Every invited reviewer has already submitted feedback." });
    return NextResponse.json({ ...delivery, targeted: delivery.eligible });
  }
  if (action === "set-review-deadline") {
    const planId = safeVisionString(body.planId, 100);
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { id: true, status: true } });
    if (!plan || plan.status === "approved") return invalid("Review deadlines apply to working proposals only.");
    const dateText = safeVisionString(body.deadline, 10);
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(dateText) || Number.isNaN(Date.parse(dateText + "T23:59:59Z"))) {
      return invalid("Choose a valid review deadline.");
    }
    const due = new Date(dateText + "T23:59:59.000Z");
    if (due.getTime() < Date.now()) return invalid("Choose a future review deadline.");
    const assignmentIds = Array.isArray(body.assignmentIds)
      ? body.assignmentIds.filter((id: unknown): id is string => typeof id === "string" && id.length < 120).slice(0, 200)
      : null;
    const result = await prisma.visionAssignment.updateMany({
      where: { planId, ...(assignmentIds ? { id: { in: assignmentIds } } : {}) },
      data: { deadline: due },
    });
    await audit(planId, user.id, "review-deadline-updated", JSON.stringify({ deadline: dateText, count: result.count }));
    return NextResponse.json({ updatedCount: result.count });
  }
  if (action === "assign-pastoral-team") {
    const planId = safeVisionString(body.planId, 100);
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId } });
    if (!plan || plan.ministryKey !== "churchwide" || plan.year !== 2027 || plan.status === "approved") {
      return invalid("Pastoral sharing is available for the unapproved 2027 Master Vision only.");
    }
    const pastoralDeadlineText = safeVisionString(body.deadline, 10);
    const pastoralDeadline = /^\\d{4}-\\d{2}-\\d{2}$/.test(pastoralDeadlineText) && !Number.isNaN(Date.parse(pastoralDeadlineText + "T23:59:59Z")) ? new Date(pastoralDeadlineText + "T23:59:59.000Z") : null;
    if (pastoralDeadline && pastoralDeadline.getTime() < Date.now()) return invalid("Choose a future deadline.");
    const pastoralIds = (await getPastoralReviewerUserIds()).filter(id => id !== user.id);
    let assignedCount = 0;
    for (const reviewerId of [...new Set(pastoralIds)]) {
      if (!(await getUserById(reviewerId))) continue;
      const existing = await prisma.visionAssignment.findUnique({
        where: { planId_userId: { planId, userId: reviewerId } }, select: { id: true },
      });
      if (existing) { if (pastoralDeadline) await prisma.visionAssignment.update({ where: { id: existing.id }, data: { deadline: pastoralDeadline } }); continue; }
      await prisma.visionAssignment.create({ data: { planId, userId: reviewerId, deadline: pastoralDeadline } });
      await audit(planId, user.id, "pastoral-review-invited", reviewerId);
      await notifyVisionLeader(reviewerId, planId, "assigned");
      assignedCount++;
    }
    return NextResponse.json({ assignedCount });
  }
  if (action === "invite-reviewers") {
    const planId = safeVisionString(body.planId, 100);
    // Validate the entire batch before granting access to anyone.
    if (!Array.isArray(body.userIds) || body.userIds.length < 1 || body.userIds.length > 50 ||
        body.userIds.some((id: unknown) => typeof id !== "string" || !id.trim() || id.length > 120)) {
      return invalid("Choose between 1 and 50 registered member accounts.");
    }
    const userIds = [...new Set<string>(body.userIds)];
    if (userIds.includes(user.id)) return invalid("The Senior Pastor already has access.");
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { year: true, status: true } });
    if (!plan || plan.year !== 2027 || plan.status === "approved") return invalid("Choose a working 2027 vision proposal.");
    const members = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true } });
    if (members.length !== userIds.length) return invalid("One or more selected accounts no longer exist. Search again.");
    // Do not overwrite deadlines, submitted responses or existing assignments.
    // The unique plan/user constraint also prevents duplicate notifications on concurrent requests.
    const invited = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "VisionPlan" WHERE "id" = ${planId} FOR UPDATE`;
      const current = await tx.visionPlan.findUnique({ where: { id: planId }, select: { year: true, status: true } });
      if (!current || current.year !== 2027 || current.status === "approved") return null;
      const created = await tx.visionAssignment.createManyAndReturn({
        data: userIds.map(userId => ({ planId, userId })),
        skipDuplicates: true,
        select: { userId: true },
      });
      if (created.length) await tx.visionAuditEvent.createMany({
        data: created.map(({ userId }) => ({ planId, actorId: user.id, action: "assigned", detail: userId })),
      });
      return created.map(row => row.userId);
    });
    if (!invited) return invalid("This proposal is no longer open for review.");
    // Reuse the existing private invitation channel, only after assignments commit.
    await Promise.all(invited.map(id => notifyVisionLeader(id, planId, "assigned")));
    return NextResponse.json({ invitedCount: invited.length, existingCount: userIds.length - invited.length }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (action === "assign") {
    const planId = safeVisionString(body.planId, 100);
    const userId = safeVisionString(body.userId, 120);
    if (!userId || !(await getUserById(userId))) return invalid("Choose a valid Shanah City member account.");
    const plan = await prisma.visionPlan.findUnique({ where: { id: planId } });
    if (!plan) return invalid("Vision plan not found.");
    // Appointing an implementation leader after approval does not reopen the approved vision.
    const deadline = body.deadline && /^\d{4}-\d{2}-\d{2}$/.test(body.deadline)
      ? new Date(body.deadline + "T23:59:59.000Z") : null;
    const assignment = await prisma.visionAssignment.upsert({
      where: { planId_userId: { planId, userId } },
      create: { planId, userId, deadline },
      update: { deadline },
    });
    await audit(planId, user.id, plan.status === "approved" ? "implementation-leader-assigned" : "assigned", userId);
    await notifyVisionLeader(userId, planId, "assigned");
    return NextResponse.json({ assignment });
  }
  return invalid("Unknown action.");
}

export async function PATCH(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return deny(401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return invalid("Invalid request.");
  const planId = safeVisionString(body.planId, 100);
  const action = safeVisionString(body.action, 40);
  if (!(await canReadVision(planId, user.id, isOwner))) return deny();
  const plan = await prisma.visionPlan.findUnique({ where: { id: planId } });
  if (!plan) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (action === "acknowledge" || action === "save-response" || action === "submit") {
    const assignment = await prisma.visionAssignment.findUnique({ where: { planId_userId: { planId, userId: user.id } } });
    if (!assignment) return deny();
    // Approved vision content stays immutable, but a newly appointed leader must
    // still be able to confirm reading and accepting the implementation direction.
    if (plan.status === "approved" && action !== "acknowledge") return invalid("Approved vision proposals are closed. Track implementation through assigned tasks and monthly reports.");
    if (action === "acknowledge" && assignment.acknowledgedAt) return NextResponse.json({ assignment });
    if (action === "submit" && !assignment.acknowledgedAt) return invalid("Acknowledge the vision before submitting your response.");
    const update = action === "acknowledge"
      ? { acknowledgedAt: new Date(), status: "acknowledged" }
      : { capacity: safeVisionString(body.capacity, 100), proposal: safeVisionString(body.proposal, 12000), supportNeeds: safeVisionString(body.supportNeeds, 5000), status: action === "submit" ? "submitted" : "in_review", ...(action === "submit" ? { submittedAt: new Date() } : {}) };
    if (action === "submit" && !safeVisionString(body.proposal, 12000)) return invalid("Enter your proposed contribution before submitting.");
    const result = await prisma.visionAssignment.update({ where: { id: assignment.id }, data: update });
    await audit(planId, user.id, action);
    if (action === "submit") {
      await notifyVisionFeedbackSubmitted({
        planId,
        authorId: user.id,
        authorName: user.name,
        assignmentId: result.id,
      });
    }
    return NextResponse.json({ assignment: result });
  }
  if (!isOwner) return deny();
  if (action === "decide-comment") {
    // Pastors can continue reviewing implementation suggestions after approval.
    const commentId = safeVisionString(body.commentId, 100);
    const decision = safeVisionString(body.decision, 20);
    if (!["accepted", "declined", "deferred"].includes(decision)) return invalid("Invalid decision.");
    const current = await prisma.visionComment.findFirst({ where: { id: commentId, planId } });
    if (!current || current.kind !== "idea") return invalid("This suggestion cannot be reviewed.");
    const updated = await prisma.visionComment.update({
      where: { id: commentId },
      data: { decision, decisionNote: safeVisionString(body.note, 1000), decidedById: user.id, decidedAt: new Date() },
    });
    await audit(planId, user.id, "idea-" + decision, commentId);
    if (updated.authorId !== user.id) await notifyVisionLeader(updated.authorId, planId, "decision", updated.id);
    return NextResponse.json({ comment: updated });
  }
  if (action === "update-plan") {
    if (plan.status === "approved") return invalid("An approved plan cannot be overwritten.");
    const content = safeVisionString(body.content, 20000);
    if (!content) return invalid("Vision content cannot be empty.");
    const updated = await prisma.visionPlan.update({ where: { id: planId }, data: { content, summary: safeVisionString(body.summary, 1000), version: { increment: 1 } } });
    await audit(planId, user.id, "revised", String(updated.version));
    return NextResponse.json({ plan: updated });
  }
  if (action === "approve" || action === "request-revision") {
    if (plan.status === "approved") return invalid("This plan is already approved.");
    if (action === "approve") {
      const submissions = await prisma.visionAssignment.count({ where: { planId, status: "submitted" } });
      if (submissions === 0) return invalid("At least one leader submission is required.");
    }
    const updated = await prisma.visionPlan.update({
      where: { id: planId },
      data: action === "approve" ? { status: "approved", approvedAt: new Date(), approvedById: user.id } : { status: "in_review" },
    });
    if (action === "request-revision") {
      await prisma.visionAssignment.updateMany({ where: { planId, status: "submitted" }, data: { status: "revision_requested" } });
      const note = safeVisionString(body.note, 1000);
      if (note) await prisma.visionComment.create({
        data: { planId, authorId: user.id, authorName: user.name, sectionKey: "pastoral-review", kind: "review", body: note },
      });
    }
    await audit(planId, user.id, action, safeVisionString(body.note, 1000));
    if (action === "approve") await provisionVisionMilestones(planId);
    const assigned = await prisma.visionAssignment.findMany({ where: { planId }, select: { userId: true } });
    await Promise.all(assigned.map(a => notifyVisionLeader(a.userId, planId, action === "request-revision" ? "revision" : "decision")));
    return NextResponse.json({ plan: updated });
  }
  return invalid("Unknown action.");
}
