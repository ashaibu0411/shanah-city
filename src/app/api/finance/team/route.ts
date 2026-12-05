import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { FinanceAuthError, getFinanceActor } from "@/lib/finance-team/access-server";
import { periodRange, previousRange } from "@/lib/finance-team/periods";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { FinanceInputError } from "@/lib/finance-team/workspace-server";
import * as finance from "@/lib/finance-team/workspace-server";
import type { ContributionDraft } from "@/lib/finance-team/entry";
import { centsFromInput } from "@/lib/finance-team/money";

async function actorFromRequest() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  const actor = await getFinanceActor(user);
  if (!actor) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  return { actor };
}

function denied(error: unknown) {
  if (error instanceof FinanceAuthError) return NextResponse.json({ error: error.message }, { status: 403 });
  if (error instanceof FinanceInputError) return NextResponse.json({ error: error.message }, { status: 400 });
  console.error("[finance-team]", error);
  return NextResponse.json({ error: "Finance request failed." }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const view = url.searchParams.get("view") ?? "dashboard";
  try {
    if (view === "dashboard") return NextResponse.json(await finance.financeDashboard(auth.actor));
    if (view === "pending") return NextResponse.json(await finance.listPending(auth.actor));
    if (view === "donors") return NextResponse.json({ donors: await finance.listDonors(auth.actor) });
    if (view === "thanks") return NextResponse.json({ acknowledgments: await finance.listAcknowledgments(auth.actor) });
    if (view === "sheets") return NextResponse.json(await finance.listSheets(auth.actor));
    if (view === "funds") return NextResponse.json(await finance.listFunds(auth.actor));
    if (view === "team") return NextResponse.json({ grants: await finance.listTeam(auth.actor) });
    if (view === "members") return NextResponse.json(await finance.searchMembers(auth.actor, url.searchParams.get("q") ?? "", Number(url.searchParams.get("offset") ?? 0)));
    if (view === "guests") return NextResponse.json(await finance.searchGuestDonors(auth.actor, url.searchParams.get("q") ?? ""));
    if (view === "report" || view === "statement") {
      const anchor = url.searchParams.get("anchor") || new Date().toISOString().slice(0, 10);
      const period = (url.searchParams.get("period") ?? "week") as "week" | "month" | "quarter" | "year" | "custom";
      const range = periodRange(period, anchor, { start: url.searchParams.get("start") || anchor, end: url.searchParams.get("end") || anchor });
      const previous = previousRange(range.start, range.end);
      const current = await finance.contributionReport(auth.actor, range.start, range.end);
      const prior = await finance.contributionReport(auth.actor, previous.start, previous.end);
      return NextResponse.json({ report: { ...current, comparisonCents: current.grossCents - prior.grossCents }, previous: { start: previous.start, end: previous.end, grossCents: prior.grossCents } });
    }
    return NextResponse.json({ error: "Unknown finance view." }, { status: 404 });
  } catch (error) {
    return denied(error);
  }
}

export async function POST(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  if (financePreviewWritesBlocked()) {
    return NextResponse.json({ error: "Preview deployments cannot change finance records or contact donors." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const action = String(body.action ?? "");
  try {
    if (action === "record") {
      const allocations = Array.isArray(body.allocations)
        ? body.allocations.map((line: { fundKey?: string; amount?: string }) => ({
            fundKey: String(line.fundKey ?? ""),
            amountCents: centsFromInput(String(line.amount ?? "")) ?? -1,
          }))
        : [];
      const amountCents = centsFromInput(String(body.amount ?? ""));
      const draft: ContributionDraft = {
        idempotencyKey: String(body.idempotencyKey ?? ""),
        donorKind: body.donorKind,
        userId: body.userId ? String(body.userId) : null,
        donorName: String(body.donorName ?? ""),
        donorEmail: body.donorEmail ? String(body.donorEmail) : null,
        donorPhone: body.donorPhone ? String(body.donorPhone) : null,
        amountCents: amountCents ?? -1,
        method: String(body.method ?? ""),
        reference: body.reference ? String(body.reference) : null,
        givenOn: String(body.givenOn ?? ""),
        allocations,
        acknowledgmentPreference: body.acknowledgmentPreference ?? "auto",
        notes: body.notes ? String(body.notes) : null,
      };
      const saved = await finance.recordContribution(auth.actor, draft, {
        requestedStatus: body.verificationStatus === "verified" ? "verified" : "pending",
        confirmDuplicate: Boolean(body.confirmDuplicate),
        confirmSplit: Boolean(body.confirmSplit),
        offPlatformIntentId: body.offPlatformIntentId ? String(body.offPlatformIntentId) : null,
        serviceCountId: body.serviceCountId ? String(body.serviceCountId) : null,
      });
      return NextResponse.json({ contribution: saved });
    }
    if (action === "verify") return NextResponse.json({ contribution: await finance.verifyContribution(auth.actor, String(body.contributionId ?? "")) });
    if (action === "correct") {
      return NextResponse.json(await finance.correctContribution(auth.actor, String(body.contributionId ?? ""), {
        kind: body.kind === "reversal" ? "reversal" : "adjustment",
        nextAmountCents: body.amount ? centsFromInput(String(body.amount)) ?? undefined : undefined,
        reason: String(body.reason ?? ""),
      }));
    }
    if (action === "resend") return NextResponse.json({ acknowledgment: await finance.resendAcknowledgment(auth.actor, String(body.contributionId ?? "")) });
    if (action === "save-count" || action === "submit-count") {
      const lines = Array.isArray(body.lines)
        ? body.lines.map((line: { fundKey?: string; method?: string; amount?: string }) => ({
            fundKey: String(line.fundKey ?? ""),
            method: String(line.method ?? ""),
            amountCents: centsFromInput(String(line.amount ?? "0")) ?? 0,
          })).filter((line: { amountCents: number }) => line.amountCents > 0)
        : [];
      const count = await finance.saveServiceCount(auth.actor, {
        serviceDate: String(body.serviceDate ?? ""),
        serviceKey: String(body.serviceKey ?? ""),
        lines,
        denominations: body.denominations ?? undefined,
        notes: body.notes ? String(body.notes) : undefined,
        discrepancyNotes: body.discrepancyNotes ? String(body.discrepancyNotes) : undefined,
        submit: action === "submit-count",
      });
      return NextResponse.json({ count });
    }
    if (action === "approve-count") return NextResponse.json({ count: await finance.approveServiceCount(auth.actor, String(body.countId ?? "")) });
    if (action === "reopen-count") return NextResponse.json({ count: await finance.reopenServiceCount(auth.actor, String(body.countId ?? ""), String(body.reason ?? "")) });
    if (action === "save-fund") {
      return NextResponse.json({ fund: await finance.saveFund(auth.actor, { key: String(body.key ?? ""), label: String(body.label ?? ""), restricted: Boolean(body.restricted) }) });
    }
    if (action === "add-count-fund") return NextResponse.json({ fund: await finance.addCountCategory(auth.actor, String(body.label ?? "")) });
    if (action === "rename-fund") return NextResponse.json({ fund: await finance.renameFund(auth.actor, String(body.key ?? ""), String(body.label ?? "")) });
    if (action === "archive-fund") return NextResponse.json({ fund: await finance.archiveFund(auth.actor, String(body.key ?? ""), body.active !== false) });
    if (action === "reorder-funds") return NextResponse.json(await finance.reorderFunds(auth.actor, Array.isArray(body.keys) ? body.keys.map(String) : []));
    if (action === "grant-role") {
      await finance.grantFinanceRole(auth.actor, String(body.userId ?? ""), String(body.role ?? ""), Boolean(body.enabled));
      return NextResponse.json({ ok: true });
    }
    if (action === "draft-statement") {
      return NextResponse.json(await finance.draftStatement(auth.actor, {
        donorName: String(body.donorName ?? ""),
        userId: body.userId ? String(body.userId) : undefined,
        email: body.email ? String(body.email) : undefined,
        start: String(body.start ?? ""),
        end: String(body.end ?? ""),
      }));
    }
    if (action === "issue-statement") return NextResponse.json({ issue: await finance.issueStatement(auth.actor, String(body.issueId ?? "")) });
    return NextResponse.json({ error: "Unknown finance action." }, { status: 404 });
  } catch (error) {
    return denied(error);
  }
}
