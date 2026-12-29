import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { performanceActor, readPerformance, performanceCurrentMonth } from "@/lib/vision-performance-server";
import { requestedPerformanceMinistry, parsePerformanceValues, validateCatalogReport, performanceMonth, reportActionAllowed, type PerformanceReport } from "@/lib/vision-performance";

export const dynamic = "force-dynamic";
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => response({ error }, status);
class Conflict extends Error {}
const note = (value: unknown) => typeof value === "string" && value.length <= 1500 ? value.trim() : null;

export async function GET(request: Request) {
  try {
    const actor = await performanceActor(requestedPerformanceMinistry(new URL(request.url).searchParams));
    if (!actor.user) return fail("Sign in required.", 401);
    if (!actor.allowed || !actor.catalog) return fail("Not authorized.", 403);
    return response(await readPerformance(actor));
  } catch {
    return fail("Performance records could not be loaded. Please try again.", 503);
  }
}
export async function POST(request: Request) {
  try {
    const actor = await performanceActor(requestedPerformanceMinistry(new URL(request.url).searchParams));
    if (!actor.user) return fail("Sign in required.", 401);
    if (!actor.allowed || !actor.catalog) return fail("Not authorized.", 403);
    const catalog = actor.catalog;
    if (!request.headers.get("content-type")?.includes("application/json")) return fail("Invalid request format.", 415);
    const url = new URL(request.url);
    const host = request.headers.get("host");
    const expectedOrigin = host ? url.protocol + "//" + host : url.origin;
    const origin = request.headers.get("origin");
    if (origin && origin !== expectedOrigin) return fail("Invalid request origin.", 403);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Invalid request.");
    const { action, revision } = body;
    if (!Number.isSafeInteger(revision) || revision < 0) return fail("Invalid revision.");
    if (!actor.plan) return fail("Create a ministry vision plan first.", 409);
    const planId = actor.plan.id;
    const userId = actor.user.id;

    if (action === "set-targets") {
      if (!actor.isOwner) return fail("Only the Senior Pastor may set targets.", 403);
      const values = parsePerformanceValues(body.values, catalog.targets);
      if (!values || Object.values(values).some(v => v === 0)) return fail("Targets must be positive whole numbers or blank.");
      await prisma.$transaction(async tx => {
        if (revision === 0) {
          await tx.visionPerformanceTarget.create({ data: { planId, values, updatedById: userId } });
        } else {
          const updated = await tx.visionPerformanceTarget.updateMany({ where: { planId, revision }, data: { values, updatedById: userId, revision: { increment: 1 } } });
          if (updated.count !== 1) throw new Conflict();
        }
        await tx.visionAuditEvent.create({ data: { planId, actorId: userId, action: "performance-targets-updated", detail: "2027 " + catalog.title + " performance targets" } });
      });
      return response(await readPerformance(actor));
    }

    if (!performanceMonth(body.month)) return fail("Select a valid 2027 month.");
    const month = body.month;
    if (month > performanceCurrentMonth()) return fail("Future months cannot contain actual results.", 409);
    if (actor.plan.status !== "approved") return fail("Approve the ministry vision before recording actual results.", 409);
    const existing = await prisma.visionPerformanceReport.findUnique({ where: { planId_month: { planId, month } }, select: { status: true, revision: true } });
    if ((existing?.revision ?? 0) !== revision) return fail("This record changed. Refresh before saving.", 409);
    if (!reportActionAllowed((existing?.status as PerformanceReport["status"] | undefined) ?? null, action, actor.isOwner)) {
      return fail("This report action is not available for your role or the current report status.", 403);
    }
    if (action === "review" || action === "return") {
      const reviewed = action === "review";
      await prisma.$transaction(async tx => {
        const updated = await tx.visionPerformanceReport.updateMany({
          where: { planId, month, revision, status: "submitted" },
          data: { status: reviewed ? "reviewed" : "draft", revision: { increment: 1 }, updatedById: userId,
            reviewedAt: reviewed ? new Date() : null, reviewedById: reviewed ? userId : null,
            ...(reviewed ? {} : { submittedAt: null }) },
        });
        if (updated.count !== 1) throw new Conflict();
        await tx.visionAuditEvent.create({ data: { planId, actorId: userId, action: reviewed ? "performance-report-reviewed" : "performance-report-returned", detail: month } });
      });
    } else {
      const values = parsePerformanceValues(body.values, catalog.fields);
      if (catalog.aggregateOnly && [body.summary, body.blockers, body.nextSteps].some(value => value !== undefined && value !== "")) {
        return fail("Shanah Cares reports accept anonymous numeric results only, not free-text notes.");
      }
      const summary = catalog.aggregateOnly ? "" : note(body.summary);
      const blockers = catalog.aggregateOnly ? "" : note(body.blockers);
      const nextSteps = catalog.aggregateOnly ? "" : note(body.nextSteps);
      if (!values || summary === null || blockers === null || nextSteps === null) return fail("Invalid counts or notes.");
      const issue = validateCatalogReport(catalog, values);
      if (issue) return fail(issue);
      if (action === "submit" && (!Object.keys(values).length || (!catalog.aggregateOnly && !summary))) {
        return fail(catalog.aggregateOnly ? "Enter at least one measured result." : "Enter at least one measured result and a monthly summary.");
      }
      const status = action === "submit" ? "submitted" : "draft";
      const data = { values, summary, blockers, nextSteps, status, updatedById: userId, submittedAt: status === "submitted" ? new Date() : null };
      await prisma.$transaction(async tx => {
        if (revision === 0) {
          await tx.visionPerformanceReport.create({ data: { planId, month, ...data } });
        } else {
          const updated = await tx.visionPerformanceReport.updateMany({ where: { planId, month, revision, status: "draft" }, data: { ...data, revision: { increment: 1 } } });
          if (updated.count !== 1) throw new Conflict();
        }
        await tx.visionAuditEvent.create({ data: { planId, actorId: userId, action: status === "submitted" ? "performance-report-submitted" : "performance-report-draft-saved", detail: month } });
      });
    }
    return response(await readPerformance(actor));
  } catch (error) {
    if (error instanceof Conflict || (typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) {
      return fail("This record changed. Refresh before saving.", 409);
    }
    return fail("Performance changes could not be saved. Refresh before trying again.", 503);
  }
}
