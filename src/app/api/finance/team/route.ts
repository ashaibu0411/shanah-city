import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { FinanceAuthError, getFinanceActor } from "@/lib/finance-team/access-server";
import { periodRange, previousRange } from "@/lib/finance-team/periods";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { acceptPaymentDateException, applyProcessorSettlement, excludeTestProcessorGift, previewProcessorSettlement, ProcessorSettlementError } from "@/lib/finance-team/processor-reconciliation-server";
import { approveBankImport, approveDonationLinks, approvePayoutImport, matchPayoutToDeposit, payoutWorkspace, PayoutBankError, previewBankImport, previewDonationLinks, previewPayoutImport, recordBankDeposit, recordDepositDiscrepancy, reverseAllocation } from "@/lib/finance-team/payout-bank-server";
import { classifyAnedotReview } from "@/lib/finance-team/anedot-review-post";
import { FinanceInputError } from "@/lib/finance-team/workspace-server";
import * as finance from "@/lib/finance-team/workspace-server";
import type { ContributionDraft } from "@/lib/finance-team/entry";
import { centsFromInput } from "@/lib/finance-team/money";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function reconcileInput(value: unknown) {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Record<string, unknown>;
  const flags = ["view", "preview", "approve", "export", "history"] as const;
  if (!flags.some((flag) => typeof source[flag] === "boolean")) return undefined;
  return {
    view: source.view === true,
    preview: source.preview === true,
    approve: source.approve === true,
    export: source.export === true,
    history: source.history === true,
  };
}

function json(body: unknown, init?: { status?: number }) {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

async function actorFromRequest() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getUserFromSession(token);
  if (!user) return { error: json({ error: "Sign in required." }, { status: 401 }) };
  const actor = await getFinanceActor(user);
  if (!actor) return { error: json({ error: "Sign in required." }, { status: 401 }) };
  return { actor };
}

function denied(error: unknown) {
  if (error instanceof FinanceAuthError) return json({ error: error.message }, { status: 403 });
  if (error instanceof FinanceInputError || error instanceof ProcessorSettlementError || error instanceof PayoutBankError) return json({ error: error.message }, { status: 400 });
  console.error("[finance-team]", error);
  return json({ error: "Finance request failed." }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const url = new URL(request.url);
  const view = url.searchParams.get("view") ?? "dashboard";
  try {
    if (view === "dashboard") return json(await finance.financeDashboard(auth.actor));
    if (view === "pending") return json(await finance.listPending(auth.actor));
    if (view === "donors") return json(await finance.listDonors(auth.actor));
    if (view === "statements") return json({ issues: await finance.listStatementIssues(auth.actor) });
    if (view === "church-legal") return json({ churchLegal: await finance.churchLegalSettings(auth.actor) });
    if (view === "activity") return json(await finance.listActivity(auth.actor));
    if (view === "payouts") {
      return json(await payoutWorkspace(auth.actor, {
        processor: url.searchParams.get("processor") ?? "",
        start: url.searchParams.get("start") ?? "",
        end: url.searchParams.get("end") ?? "",
        q: url.searchParams.get("q") ?? "",
      }));
    }
    if (view === "thanks") return json({ acknowledgments: await finance.listAcknowledgments(auth.actor) });
    if (view === "sheets") return json(await finance.listSheets(auth.actor));
    if (view === "funds") return json(await finance.listFunds(auth.actor));
    if (view === "team") return json(await finance.listTeam(auth.actor));
    if (view === "access-history") return json(await finance.listAccessHistory(auth.actor));
    if (view === "members") return json(await finance.searchMembers(auth.actor, url.searchParams.get("q") ?? "", Number(url.searchParams.get("offset") ?? 0)));
    if (view === "guests") return json(await finance.searchGuestDonors(auth.actor, url.searchParams.get("q") ?? ""));
    if (view === "report" || view === "statement") {
      const anchor = url.searchParams.get("anchor") || new Date().toISOString().slice(0, 10);
      const period = (url.searchParams.get("period") ?? "week") as "week" | "month" | "quarter" | "year" | "custom";
      const range = periodRange(period, anchor, { start: url.searchParams.get("start") || anchor, end: url.searchParams.get("end") || anchor });
      const previous = previousRange(range.start, range.end);
      const current = await finance.contributionReport(auth.actor, range.start, range.end);
      const prior = await finance.contributionReport(auth.actor, previous.start, previous.end);
      return json({ report: { ...current, comparisonCents: current.grossCents - prior.grossCents }, previous: { start: previous.start, end: previous.end, grossCents: prior.grossCents } });
    }
    return json({ error: "Unknown finance view." }, { status: 404 });
  } catch (error) {
    return denied(error);
  }
}

export async function POST(request: Request) {
  const auth = await actorFromRequest();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid request." }, { status: 400 });
  const action = String(body.action ?? "");
  const previewAction = action === "preview-processor-settlement" || action === "preview-payout-import" || action === "preview-donation-links" || action === "preview-bank-import";
  if (!previewAction && financePreviewWritesBlocked()) {
    return json({ error: "Preview deployments cannot change finance records or contact donors." }, { status: 403 });
  }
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
        covenantApply: body.applyToCovenant && body.covenantPeriodKey ? { periodKey: String(body.covenantPeriodKey), reason: body.covenantReason ? String(body.covenantReason) : "" } : null,
      });
      return json({ contribution: saved });
    }
    if (action === "verify") return json({ contribution: await finance.verifyContribution(auth.actor, String(body.contributionId ?? "")) });
    if (action === "correct") {
      return json(await finance.correctContribution(auth.actor, String(body.contributionId ?? ""), {
        kind: body.kind === "reversal" ? "reversal" : "adjustment",
        nextAmountCents: body.amount ? centsFromInput(String(body.amount)) ?? undefined : undefined,
        reason: String(body.reason ?? ""),
      }));
    }
    if (action === "resend") return json({ acknowledgment: await finance.resendAcknowledgment(auth.actor, String(body.contributionId ?? "")) });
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
      return json({ count });
    }
    if (action === "approve-count") return json({ count: await finance.approveServiceCount(auth.actor, String(body.countId ?? "")) });
    if (action === "reopen-count") return json({ count: await finance.reopenServiceCount(auth.actor, String(body.countId ?? ""), String(body.reason ?? "")) });
    if (action === "save-fund") {
      return json({ fund: await finance.saveFund(auth.actor, { key: String(body.key ?? ""), label: String(body.label ?? ""), restricted: Boolean(body.restricted) }) });
    }
    if (action === "add-count-fund") return json({ fund: await finance.addCountCategory(auth.actor, String(body.label ?? "")) });
    if (action === "rename-fund") return json({ fund: await finance.renameFund(auth.actor, String(body.key ?? ""), String(body.label ?? "")) });
    if (action === "archive-fund") return json({ fund: await finance.archiveFund(auth.actor, String(body.key ?? ""), body.active !== false) });
    if (action === "reorder-funds") return json(await finance.reorderFunds(auth.actor, Array.isArray(body.keys) ? body.keys.map(String) : []));
    if (action === "grant-role") {
      await finance.grantFinanceRole(auth.actor, String(body.userId ?? ""), String(body.role ?? ""), Boolean(body.enabled));
      return json({ ok: true });
    }
    if (action === "set-access") {
      const status = body.status === "suspended" || body.status === "revoked" ? body.status : "active";
      await finance.setFinanceAccess(auth.actor, String(body.userId ?? ""), {
        status,
        level: typeof body.level === "string" ? body.level : undefined,
        accessAdministrator: typeof body.accessAdministrator === "boolean" ? body.accessAdministrator : undefined,
        reconcile: reconcileInput(body.reconcile),
      });
      return json({ ok: true });
    }
    if (action === "draft-statement") {
      return json(await finance.draftStatement(auth.actor, {
        donorName: String(body.donorName ?? ""),
        userId: body.userId ? String(body.userId) : undefined,
        email: body.email ? String(body.email) : undefined,
        start: String(body.start ?? ""),
        end: String(body.end ?? ""),
      }));
    }
    if (action === "issue-statement") return json({ issue: await finance.issueStatement(auth.actor, String(body.issueId ?? "")) });
    if (action === "correct-statement") return json(await finance.correctStatement(auth.actor, String(body.issueId ?? "")));
    if (action === "draft-annual-statements") return json(await finance.draftAnnualStatements(auth.actor, String(body.year ?? "")));
    if (action === "save-church-ein") return json({ churchLegal: await finance.saveChurchEin(auth.actor, String(body.ein ?? "")) });
    if (action === "preview-processor-settlement") {
      return json(await previewProcessorSettlement(auth.actor, Number(body.offset ?? 0), Number(body.limit ?? 6)));
    }
    if (action === "apply-processor-settlement") {
      return json(await applyProcessorSettlement(auth.actor, String(body.approval ?? ""), Array.isArray(body.parts) ? body.parts : []));
    }
    if (action === "accept-payment-date") {
      return json(await acceptPaymentDateException(auth.actor, String(body.givingRecordId ?? ""), String(body.reason ?? "")));
    }
    if (action === "exclude-test-gift") {
      return json(await excludeTestProcessorGift(auth.actor, String(body.givingRecordId ?? ""), String(body.approval ?? "")));
    }
    if (action === "classify-anedot-review") {
      return json(await classifyAnedotReview(auth.actor, String(body.donationId ?? ""), String(body.fund ?? "")));
    }
    if (action === "preview-payout-import") return json(await previewPayoutImport(auth.actor, String(body.csv ?? ""), body.processor === "stripe" ? "stripe" : "anedot"));
    if (action === "approve-payout-import") return json(await approvePayoutImport(auth.actor, String(body.csv ?? ""), body.processor === "stripe" ? "stripe" : "anedot"));
    if (action === "preview-donation-links") return json(await previewDonationLinks(auth.actor, String(body.csv ?? ""), body.processor === "stripe" ? "stripe" : "anedot"));
    if (action === "approve-donation-links") return json(await approveDonationLinks(auth.actor, String(body.csv ?? ""), body.processor === "stripe" ? "stripe" : "anedot"));
    if (action === "preview-bank-import") return json(await previewBankImport(auth.actor, String(body.csv ?? "")));
    if (action === "approve-bank-import") return json(await approveBankImport(auth.actor, String(body.csv ?? ""), String(body.evidenceNote ?? "")));
    if (action === "record-bank-deposit") {
      return json(await recordBankDeposit(auth.actor, {
        depositDate: String(body.depositDate ?? ""),
        amountCents: Number(body.amountCents),
        reference: String(body.reference ?? ""),
        description: body.description ? String(body.description) : null,
        evidenceNote: String(body.evidenceNote ?? ""),
      }));
    }
    if (action === "match-payout-deposit") {
      return json(await matchPayoutToDeposit(auth.actor, {
        payoutId: String(body.payoutId ?? ""),
        depositId: String(body.depositId ?? ""),
        amountCents: Number(body.amountCents),
        note: String(body.note ?? ""),
      }));
    }
    if (action === "record-deposit-discrepancy") return json(await recordDepositDiscrepancy(auth.actor, String(body.depositId ?? ""), String(body.note ?? "")));
    if (action === "reverse-allocation") return json(await reverseAllocation(auth.actor, String(body.allocationId ?? ""), String(body.reason ?? "")));
    if (action === "save-reconciliation-summary") {
      return json({ reconciliationSummary: await finance.saveProcessorSummarySchedule(auth.actor, Number(body.weekday), Number(body.hour)) });
    }
    return json({ error: "Unknown finance action." }, { status: 404 });
  } catch (error) {
    return denied(error);
  }
}
