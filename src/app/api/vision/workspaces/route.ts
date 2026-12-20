import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getVisionActor, safeVisionString } from "@/lib/vision-center-access-server";
import { canManageVisionPlan, visionAccessibleMinistries } from "@/lib/vision-workspace-access";

export const dynamic = "force-dynamic";

const ok = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => ok({ error }, status);

function parseQuarter(value: unknown) {
  const quarter = safeVisionString(value, 16).toUpperCase();
  return /^Q[1-4]-20\d{2}$/.test(quarter) ? quarter : "";
}

function parseProgress(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function parsePriority(value: unknown) {
  const priority = safeVisionString(value, 20).toLowerCase();
  return ["low", "medium", "high", "critical"].includes(priority) ? priority : "medium";
}

function parseObjectiveStatus(value: unknown) {
  const status = safeVisionString(value, 24).toLowerCase();
  return ["planned", "active", "blocked", "complete", "archived"].includes(status) ? status : "planned";
}

function parseSupportStatus(value: unknown) {
  const status = safeVisionString(value, 24).toLowerCase();
  return ["open", "in_review", "approved", "declined", "resolved"].includes(status) ? status : "open";
}

export async function GET(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);

  const params = new URL(request.url).searchParams;
  const ministry = safeVisionString(params.get("ministry"), 64);
  const planId = safeVisionString(params.get("planId"), 100);
  const includeSensitive = params.get("includeSensitive") === "true";
  const allowedMinistries = await visionAccessibleMinistries(user.id, isOwner);

  const where = {
    year: 2027,
    ...(planId ? { id: planId } : {}),
    ...(ministry ? { ministryKey: ministry } : {}),
    ...(isOwner ? {} : { ministryKey: { in: [...allowedMinistries] } }),
  };

  const plans = await prisma.visionPlan.findMany({
    where,
    orderBy: { title: "asc" },
    include: {
      assignments: isOwner ? true : { where: { userId: user.id } },
      objectives: { orderBy: [{ priority: "desc" }, { createdAt: "asc" }] },
      quarterReports: { orderBy: [{ quarter: "desc" }, { createdAt: "desc" }] },
      supportRequests: {
        where: isOwner || includeSensitive ? {} : { confidential: false },
        orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "desc" }],
      },
      milestones: {
        where: isOwner ? {} : { assigneeId: user.id },
        orderBy: [{ dueOn: "asc" }, { createdAt: "asc" }],
      },
      _count: {
        select: {
          objectives: true,
          quarterReports: true,
          supportRequests: true,
          milestones: true,
        },
      },
    },
  });

  const filtered = isOwner
    ? plans
    : plans.filter((plan) => allowedMinistries.has(plan.ministryKey));

  const executive = isOwner
    ? {
        ministries: filtered.length,
        openObjectives: filtered.reduce(
          (sum, plan) => sum + plan.objectives.filter((item) => item.status !== "complete").length,
          0,
        ),
        overdueMilestones: filtered.reduce(
          (sum, plan) =>
            sum +
            plan.milestones.filter(
              (milestone) =>
                milestone.status !== "complete" && milestone.dueOn < new Date().toISOString().slice(0, 10),
            ).length,
          0,
        ),
        openSupportRequests: filtered.reduce(
          (sum, plan) => sum + plan.supportRequests.filter((request) => request.status !== "resolved").length,
          0,
        ),
      }
    : null;

  return ok({ plans: filtered, executive });
}

export async function POST(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Invalid request.");

  const action = safeVisionString(body.action, 40);
  const planId = safeVisionString(body.planId, 100);
  if (!planId) return fail("Missing plan.");
  const plan = await prisma.visionPlan.findUnique({
    where: { id: planId },
    select: { ministryKey: true, year: true },
  });
  if (!plan || plan.year !== 2027) return fail("Vision plan not found.", 404);
  if (!isOwner && plan.ministryKey === "cares") {
    return fail("Only the Senior Pastor can manage Shanah Care workspace records.", 403);
  }
  const canManage = await canManageVisionPlan(planId, user.id, isOwner);
  if (!canManage) return fail("Not authorized.", 403);

  if (action === "create-objective") {
    const title = safeVisionString(body.title, 180);
    if (!title) return fail("Objective title is required.");
    const objective = await prisma.visionWorkspaceObjective.create({
      data: {
        planId,
        title,
        description: safeVisionString(body.description, 3000),
        priority: parsePriority(body.priority),
        status: parseObjectiveStatus(body.status),
        targetQuarter: parseQuarter(body.targetQuarter) || null,
        dueOn: safeVisionString(body.dueOn, 12) || null,
        progressPercent: parseProgress(body.progressPercent) ?? 0,
        ownerId: safeVisionString(body.ownerId, 130) || null,
        createdById: user.id,
      },
    });
    await prisma.visionAuditEvent.create({
      data: { planId, actorId: user.id, action: "workspace-objective-created", detail: objective.id },
    });
    return ok({ objective }, 201);
  }

  if (action === "create-quarter-report") {
    const quarter = parseQuarter(body.quarter);
    const summary = safeVisionString(body.summary, 8000);
    if (!quarter || !summary) return fail("Quarter and summary are required.");
    const report = await prisma.visionWorkspaceQuarterReport
      .create({
        data: {
          planId,
          quarter,
          summary,
          growthNotes: safeVisionString(body.growthNotes, 6000),
          blockers: safeVisionString(body.blockers, 6000),
          nextSteps: safeVisionString(body.nextSteps, 6000),
          status: safeVisionString(body.status, 24) || "draft",
          submittedById: user.id,
          submittedAt: new Date(),
        },
      })
      .catch(() => null);
    if (!report) return fail("A report for this quarter already exists.");
    await prisma.visionAuditEvent.create({
      data: { planId, actorId: user.id, action: "workspace-quarter-report-created", detail: report.id },
    });
    return ok({ report }, 201);
  }

  if (action === "create-support-request") {
    const summary = safeVisionString(body.summary, 280);
    const details = safeVisionString(body.details, 6000);
    if (!summary || !details) return fail("Support summary and details are required.");
    const requestRow = await prisma.visionWorkspaceSupportRequest.create({
      data: {
        planId,
        requesterId: user.id,
        category: safeVisionString(body.category, 40) || "pastoral-support",
        priority: parsePriority(body.priority),
        summary,
        details,
        confidential: Boolean(body.confidential),
        neededBy: safeVisionString(body.neededBy, 12) || null,
      },
    });
    await prisma.visionAuditEvent.create({
      data: { planId, actorId: user.id, action: "workspace-support-request-created", detail: requestRow.id },
    });
    return ok({ request: requestRow }, 201);
  }

  return fail("Unknown action.");
}

export async function PATCH(request: Request) {
  const { user, isOwner } = await getVisionActor();
  if (!user) return fail("Sign in required.", 401);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return fail("Invalid request.");

  const action = safeVisionString(body.action, 40);

  if (action === "update-objective") {
    const objectiveId = safeVisionString(body.objectiveId, 100);
    const existing = await prisma.visionWorkspaceObjective.findUnique({
      where: { id: objectiveId },
      select: { planId: true, plan: { select: { ministryKey: true } } },
    });
    if (!existing) return fail("Objective not found.", 404);
    if (!isOwner && existing.plan.ministryKey === "cares") {
      return fail("Only the Senior Pastor can manage Shanah Care workspace records.", 403);
    }
    const canManage = await canManageVisionPlan(existing.planId, user.id, isOwner);
    if (!canManage) return fail("Not authorized.", 403);
    const objective = await prisma.visionWorkspaceObjective.update({
      where: { id: objectiveId },
      data: {
        title: safeVisionString(body.title, 180) || undefined,
        description: safeVisionString(body.description, 3000) || undefined,
        priority: body.priority ? parsePriority(body.priority) : undefined,
        status: body.status ? parseObjectiveStatus(body.status) : undefined,
        targetQuarter: body.targetQuarter ? parseQuarter(body.targetQuarter) || null : undefined,
        dueOn: body.dueOn ? safeVisionString(body.dueOn, 12) || null : undefined,
        progressPercent:
          typeof body.progressPercent === "number"
            ? (parseProgress(body.progressPercent) ?? undefined)
            : undefined,
        ownerId: body.ownerId !== undefined ? safeVisionString(body.ownerId, 130) || null : undefined,
      },
    });
    await prisma.visionAuditEvent.create({
      data: { planId: existing.planId, actorId: user.id, action: "workspace-objective-updated", detail: objective.id },
    });
    return ok({ objective });
  }

  if (action === "update-quarter-report") {
    const reportId = safeVisionString(body.reportId, 100);
    const existing = await prisma.visionWorkspaceQuarterReport.findUnique({
      where: { id: reportId },
      select: { planId: true, plan: { select: { ministryKey: true } } },
    });
    if (!existing) return fail("Quarter report not found.", 404);
    if (!isOwner && existing.plan.ministryKey === "cares") {
      return fail("Only the Senior Pastor can manage Shanah Care workspace records.", 403);
    }
    const canManage = await canManageVisionPlan(existing.planId, user.id, isOwner);
    if (!canManage) return fail("Not authorized.", 403);
    const status = safeVisionString(body.status, 24).toLowerCase();
    const report = await prisma.visionWorkspaceQuarterReport.update({
      where: { id: reportId },
      data: {
        summary: safeVisionString(body.summary, 8000) || undefined,
        growthNotes: safeVisionString(body.growthNotes, 6000) || undefined,
        blockers: safeVisionString(body.blockers, 6000) || undefined,
        nextSteps: safeVisionString(body.nextSteps, 6000) || undefined,
        status: status || undefined,
        ...(status === "approved" && isOwner ? { approvedById: user.id, approvedAt: new Date() } : {}),
      },
    });
    await prisma.visionAuditEvent.create({
      data: { planId: existing.planId, actorId: user.id, action: "workspace-quarter-report-updated", detail: report.id },
    });
    return ok({ report });
  }

  if (action === "update-support-request") {
    const requestId = safeVisionString(body.requestId, 100);
    const existing = await prisma.visionWorkspaceSupportRequest.findUnique({
      where: { id: requestId },
      select: { planId: true, requesterId: true, plan: { select: { ministryKey: true } } },
    });
    if (!existing) return fail("Support request not found.", 404);
    if (!isOwner && existing.plan.ministryKey === "cares") {
      return fail("Only the Senior Pastor can manage Shanah Care workspace records.", 403);
    }
    const canManage = await canManageVisionPlan(existing.planId, user.id, isOwner);
    const isRequester = existing.requesterId === user.id;
    if (!canManage && !isRequester) return fail("Not authorized.", 403);
    const status = body.status ? parseSupportStatus(body.status) : undefined;
    const requestRow = await prisma.visionWorkspaceSupportRequest.update({
      where: { id: requestId },
      data: {
        summary: safeVisionString(body.summary, 280) || undefined,
        details: safeVisionString(body.details, 6000) || undefined,
        priority: body.priority ? parsePriority(body.priority) : undefined,
        category: safeVisionString(body.category, 40) || undefined,
        confidential: typeof body.confidential === "boolean" ? body.confidential : undefined,
        neededBy: body.neededBy !== undefined ? safeVisionString(body.neededBy, 12) || null : undefined,
        status,
        ...(status === "resolved" && canManage
          ? { resolvedById: user.id, resolvedAt: new Date() }
          : {}),
      },
    });
    await prisma.visionAuditEvent.create({
      data: {
        planId: existing.planId,
        actorId: user.id,
        action: "workspace-support-request-updated",
        detail: requestRow.id,
      },
    });
    return ok({ request: requestRow });
  }

  return fail("Unknown action.");
}
