import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { actorAllows, FinanceAuthError, getFinanceActor } from "@/lib/finance-team/access-server";
import { buildCountPdf, buildReceiptPdf, buildReportPdf, buildReportSpreadsheet, buildStatementPdf } from "@/lib/finance-team/exports";
import type { ContributionReport } from "@/lib/finance-team/reports";
import { denverIsoDate, periodRange } from "@/lib/finance-team/periods";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { contributionReport, FinanceInputError, logExport, receiptForPdf, serviceCountForPdf, statementForPdf } from "@/lib/finance-team/workspace-server";
import { fundLabel } from "@/lib/finance-team/funds";
import { formatCents } from "@/lib/finance-team/money";
import { formatFinanceTimestamp } from "@/lib/finance-team/periods";
import { payoutStatusLabel } from "@/lib/finance-team/processor-settlement";

const PDF_HEADERS = {
  "Cache-Control": "private, no-store",
  "Pragma": "no-cache",
  "X-Robots-Tag": "noindex",
} as const;

const SERVICE_LABELS: Record<string, string> = {
  sunday_celebration: "Sunday Celebration",
  friday_glory: "Friday Glory Encounter",
  other: "Other service",
};

const PERIOD_TITLES: Record<string, string> = {
  week: "Weekly contribution report",
  month: "Monthly contribution report",
  quarter: "Quarterly contribution report",
  year: "Annual contribution report",
  custom: "Contribution report",
};

function pdfResponse(bytes: Uint8Array, filename: string) {
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      ...PDF_HEADERS,
    },
  });
}

function sampleReport(): ContributionReport {
  return {
    start: "2026-11-30",
    end: "2026-12-06",
    grossCents: 80000,
    feeCents: 0,
    processorFeesUnrecorded: 0,
    coveredFeeCents: 0,
    additionalDonorPaidCents: 0,
    additionalDonorPaidUnrecorded: 0,
    donorFeeAppliedCents: 0,
    donorFeeAppliedUnrecorded: 0,
    excessDonorFeeCoverageCents: 0,
    excessDonorFeeCoverageUnrecorded: 0,
    churchFeesUnavailable: false,
    churchPaidFeeCents: null,
    churchFeesUnrecorded: 0,
    adjustmentCents: null,
    adjustmentsUnrecorded: 0,
    bankSettlementCents: null,
    payoutsMatched: null,
    refundCents: 0,
    netCents: 80000,
    netProcessorProceedsCents: null,
    netProcessorProceedsUnrecorded: 0,
    onlineCount: 0,
    namedCents: 50000,
    anonymousCents: 30000,
    pendingCents: 0,
    onlineGrossCents: 0,
    byFund: { offering: 50000, tithe: 22000, missions: 8000 },
    byMethod: { cash: 45000, check: 20000, zelle: 15000 },
    restrictedCents: 8000,
    reconciliation: "approved",
    comparisonCents: null,
    statementNote: "These totals are contributions and processor adjustments. They are not a complete accounting statement.",
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const generatedOn = denverIsoDate();
  if (url.searchParams.get("sample") === "1") {
    if (process.env.VERCEL_ENV === "production") return NextResponse.json({ error: "Not found." }, { status: 404 });
    if (url.searchParams.get("doc") === "receipt") {
      const bytes = await buildReceiptPdf({
        donorName: "Guest donor",
        when: "Dec 7, 2026 · 4:07 PM",
        method: "Stripe · Card",
        status: "Completed",
        contributionCents: 22400,
        coveredFeeCents: 0,
        churchPaid: "Not recorded",
        chargedCents: 22400,
        processorFee: "Not recorded",
        appliedCoverage: "Not recorded",
        excessCoverage: "Not recorded",
        netCents: 22400,
        netProceeds: "Not recorded",
        bankSettlement: "Not recorded",
        payout: "Not recorded",
        funds: ["Tithes $224.00"],
        reference: "Sample reference",
        generatedOn,
      });
      return pdfResponse(bytes, "shanah-receipt-sample.pdf");
    }
    const bytes = await buildReportPdf(sampleReport(), { title: "Weekly contribution report", generatedOn });
    return pdfResponse(bytes, "shanah-contributions-sample.pdf");
  }
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const actor = await getFinanceActor(user);
  if (!actor) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (financePreviewWritesBlocked()) {
    return NextResponse.json({ error: "Preview deployments cannot export production finance records." }, { status: 403 });
  }
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "xlsx";
  const doc = url.searchParams.get("doc") || "contributions";
  const anchor = url.searchParams.get("anchor") || generatedOn;
  const period = (url.searchParams.get("period") ?? "week") as "week" | "month" | "quarter" | "year" | "custom";
  const range = periodRange(period, anchor, { start: url.searchParams.get("start") || anchor, end: url.searchParams.get("end") || anchor });
  try {
    if (format === "pdf" && doc === "receipt") {
      const row = await receiptForPdf(actor, url.searchParams.get("id") || "");
      const card = row.method === "stripe" || row.method === "anedot";
      const bytes = await buildReceiptPdf({
        donorName: row.donorName,
        when: formatFinanceTimestamp(row.occurredAt),
        method: row.method === "stripe" ? "Stripe · Card" : row.method === "anedot" ? "Anedot · Card" : row.method,
        status: row.status,
        contributionCents: row.amountCents,
        coveredFeeCents: card ? (row.additionalDonorPaidCents ?? null) : row.coveredFeeCents,
        churchPaid: !card ? "Not a card settlement" : row.churchFeeKnown && row.churchAbsorbedFeeCents != null ? formatCents(row.churchAbsorbedFeeCents) : "Not recorded",
        chargedCents: card && row.processorFeeCents == null && row.netProceedsCents == null ? null : row.chargedCents,
        processorFee: !card ? "Not a card settlement" : row.processorFeeCents == null ? "Not recorded" : formatCents(row.processorFeeCents),
        appliedCoverage: !card ? "Not a card settlement" : row.donorFeeAppliedCents == null ? "Not recorded" : formatCents(row.donorFeeAppliedCents),
        excessCoverage: !card ? "Not a card settlement" : row.excessDonorFeeCoverageCents == null ? "Not recorded" : formatCents(row.excessDonorFeeCoverageCents),
        netCents: row.netCents,
        netProceeds: !card ? "Not a card settlement" : row.netProceedsCents == null ? "Not recorded" : formatCents(row.netProceedsCents),
        bankSettlement: !card ? "Not a card settlement" : "Not recorded",
        payout: payoutStatusLabel(row.payoutStatus),
        funds: row.allocations.map((line) => `${fundLabel(line.fundKey)} ${formatCents(line.amountCents)}`),
        reference: row.reference,
        generatedOn,
      });
      if (actorAllows(actor, "export")) await logExport(actor, "receipt", "pdf", row.givenOn, row.givenOn);
      return pdfResponse(bytes, `shanah-receipt-${row.givenOn}.pdf`);
    }
    if (format === "pdf" && doc === "count") {
      const count = await serviceCountForPdf(actor, url.searchParams.get("id") || "");
      const bytes = await buildCountPdf({
        serviceDate: count.serviceDate,
        serviceLabel: SERVICE_LABELS[count.serviceKey] ?? count.serviceKey,
        status: count.status,
        countedByName: count.countedByName || "Counter",
        lines: count.lines,
        notes: count.notes,
        generatedOn,
      });
      if (actorAllows(actor, "export")) await logExport(actor, "service", "pdf", count.serviceDate, count.serviceDate);
      return pdfResponse(bytes, `shanah-count-${count.serviceDate}.pdf`);
    }
    if (format === "pdf" && doc === "statement") {
      const statement = await statementForPdf(actor, {
        donorName: url.searchParams.get("name") || "Donor",
        userId: url.searchParams.get("userId") || undefined,
        email: url.searchParams.get("email") || undefined,
        start: range.start,
        end: range.end,
      });
      const bytes = await buildStatementPdf({
        ...statement,
        generatedOn,
        status: statement.status,
        format: url.searchParams.get("layout") === "summary" ? "summary" : "detail",
      });
      if (actorAllows(actor, "export")) await logExport(actor, period, "pdf", range.start, range.end);
      return pdfResponse(bytes, `shanah-statement-${range.start}.pdf`);
    }
    const report = await contributionReport(actor, range.start, range.end);
    if (actorAllows(actor, "export")) await logExport(actor, period, format, range.start, range.end);
    if (format === "pdf") {
      const kind = doc === "building" ? "building" : doc === "reconciliation" ? "reconciliation" : "contributions";
      const title = kind === "building"
        ? "Building Fund report"
        : kind === "reconciliation"
          ? "Reconciliation report"
          : PERIOD_TITLES[period] ?? "Contribution report";
      const bytes = await buildReportPdf(report, { title, kind, generatedOn });
      return pdfResponse(bytes, `shanah-contributions-${range.start}.pdf`);
    }
    const xml = buildReportSpreadsheet(report);
    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="shanah-contributions-${range.start}.xls"`,
        ...PDF_HEADERS,
      },
    });
  } catch (error) {
    if (error instanceof FinanceAuthError) return NextResponse.json({ error: error.message }, { status: 403 });
    if (error instanceof FinanceInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("[finance-export]", error);
    return NextResponse.json({ error: "Export failed." }, { status: 500 });
  }
}
