import { formatCents, presentRecordedTotal, sumCents } from "@/lib/finance-team/money";
import { formatFinanceDay, formatFinanceRange } from "@/lib/finance-team/periods";
import { fundLabel } from "@/lib/finance-team/funds";
import { renderFinancePdf, type FinancePdfDocument } from "@/lib/finance-team/pdf-layout";
import type { ContributionReport } from "@/lib/finance-team/reports";
import type { StatementLine } from "@/lib/finance-team/statements";

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  cashapp: "Cash App",
  zelle: "Zelle",
  venmo: "Venmo",
  check: "Check",
  other: "Other",
  stripe: "Stripe · Card",
  anedot: "Anedot · Card",
};

const RECONCILIATION_LABELS: Record<ContributionReport["reconciliation"], string> = {
  approved: "Service count approved",
  open: "Service count still open",
  none: "No service count for this period",
};

export const FINANCE_PDF_DISCLAIMER =
  "These totals are contributions and processor adjustments. They are not a complete accounting statement. Pending contributions are excluded from confirmed totals. Anonymous and unallocated gifts are reported together.";

function xml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function reportRows(report: ContributionReport): string[][] {
  const rows = [
    ["Shanah City contribution report"],
    ["Period", formatFinanceRange(report.start, report.end)],
    ["Gross contributions", formatCents(report.grossCents)],
    ["Net contributions", formatCents(report.netCents)],
    ["Additional donor-paid amounts", presentRecordedTotal(report.onlineCount ? report.additionalDonorPaidCents : null, report.additionalDonorPaidUnrecorded)],
    ["Actual processor fees", presentRecordedTotal(report.onlineCount ? report.feeCents : null, report.processorFeesUnrecorded)],
    ["Donor fee coverage applied", presentRecordedTotal(report.onlineCount ? report.donorFeeAppliedCents : null, report.donorFeeAppliedUnrecorded)],
    ["Church-absorbed fees", presentRecordedTotal(report.churchPaidFeeCents, report.churchFeesUnrecorded)],
    ["Excess donor fee coverage", presentRecordedTotal(report.onlineCount ? report.excessDonorFeeCoverageCents : null, report.excessDonorFeeCoverageUnrecorded)],
    ["Refunds and reversals", formatCents(report.refundCents)],
    ["Adjustments", presentRecordedTotal(report.adjustmentCents, report.adjustmentsUnrecorded)],
    ["Net processor proceeds", presentRecordedTotal(report.netProcessorProceedsCents, report.netProcessorProceedsUnrecorded)],
    ["Matched payouts", report.payoutsMatched == null ? "Not recorded" : String(report.payoutsMatched)],
    ["Confirmed bank deposits", report.bankSettlementCents == null ? "Not recorded" : formatCents(report.bankSettlementCents)],
    ["Named", formatCents(report.namedCents)],
    ["Anonymous and unallocated", formatCents(report.anonymousCents)],
    ["Pending, not in totals", formatCents(report.pendingCents)],
    ["Online gross", formatCents(report.onlineGrossCents)],
    ["Restricted funds", formatCents(report.restrictedCents)],
    ["Reconciliation", RECONCILIATION_LABELS[report.reconciliation]],
    ["Note", report.statementNote],
    [],
    ["Fund", "Amount"],
    ...Object.entries(report.byFund).map(([key, amount]) => [fundLabel(key), formatCents(amount)]),
    [],
    ["Payment method", "Amount"],
    ...Object.entries(report.byMethod).map(([key, amount]) => [METHOD_LABELS[key] ?? key, formatCents(amount)]),
  ];
  return rows;
}

export function buildReportSpreadsheet(report: ContributionReport): string {
  const rows = reportRows(report)
    .map(
      (row) =>
        `<Row>${row.map((cell) => `<Cell><Data ss:Type="String">${xml(cell)}</Data></Cell>`).join("")}</Row>`,
    )
    .join("");
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Contributions"><Table>${rows}</Table></Worksheet>
</Workbook>`;
}

function moneyRows(entries: Record<string, number>, labelFor: (key: string) => string) {
  return Object.entries(entries)
    .filter(([, amount]) => amount !== 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, amount]) => [labelFor(key), formatCents(amount)]);
}

export function contributionPdfDocument(report: ContributionReport, options: { title?: string; kind?: "contributions" | "reconciliation" | "building"; generatedOn: string }): FinancePdfDocument {
  const empty = report.grossCents === 0
    && report.feeCents === 0
    && report.refundCents === 0
    && report.pendingCents === 0
    && Object.keys(report.byFund).length === 0
    && Object.keys(report.byMethod).length === 0;
  const kind = options.kind ?? "contributions";
  const title = options.title
    ?? (kind === "reconciliation" ? "Reconciliation report" : kind === "building" ? "Building Fund report" : "Contribution report");
  const fundRows = moneyRows(report.byFund, (key) => fundLabel(key));
  const methodRows = moneyRows(report.byMethod, (key) => METHOD_LABELS[key] ?? key);
  const buildingCents = report.byFund.building ?? 0;
  const blocks: FinancePdfDocument["blocks"] = [];
  if (empty) {
    blocks.push({ type: "empty", text: "No contributions were recorded for this period." });
  }
  if (kind === "building") {
    blocks.push({
      type: "pairs",
      pairs: {
        title: "Building Fund",
        rows: [["Building Fund contributions", formatCents(buildingCents)]],
      },
    });
    if (!buildingCents) blocks.push({ type: "empty", text: "No Building Fund contributions were recorded for this period." });
  }
  blocks.push({
    type: "pairs",
    pairs: {
      title: kind === "reconciliation" ? "Reconciliation" : "Contribution detail",
      rows: [
        ["Named contributions", formatCents(report.namedCents)],
        ["Anonymous and unallocated", formatCents(report.anonymousCents)],
        ["Pending, excluded from confirmed totals", formatCents(report.pendingCents)],
        ["Online gross", formatCents(report.onlineGrossCents)],
        ["Restricted funds", formatCents(report.restrictedCents)],
        ["Reconciliation status", RECONCILIATION_LABELS[report.reconciliation]],
      ],
    },
  });
  if (!empty) {
    blocks.push({ type: "table", table: { title: "Contributions by fund", columns: ["Fund", "Amount"], rows: fundRows, align: ["left", "right"] } });
    blocks.push({ type: "table", table: { title: "Contributions by payment method", columns: ["Method", "Amount"], rows: methodRows, align: ["left", "right"] } });
  }
  blocks.push({ type: "paragraph", text: report.statementNote });
  return {
    title,
    period: formatFinanceRange(report.start, report.end),
    generatedOn: formatFinanceDay(options.generatedOn),
    summary: [
      { label: "Gross contributions", value: formatCents(report.grossCents) },
      { label: "Net contributions", value: formatCents(report.netCents), emphasis: true },
      { label: "Actual processor fees", value: presentRecordedTotal(report.onlineCount ? report.feeCents : null, report.processorFeesUnrecorded) },
      { label: "Additional donor-paid", value: presentRecordedTotal(report.onlineCount ? report.additionalDonorPaidCents : null, report.additionalDonorPaidUnrecorded) },
      { label: "Donor fee coverage applied", value: presentRecordedTotal(report.onlineCount ? report.donorFeeAppliedCents : null, report.donorFeeAppliedUnrecorded) },
      { label: "Church-absorbed fees", value: presentRecordedTotal(report.churchPaidFeeCents, report.churchFeesUnrecorded) },
      { label: "Excess donor fee coverage", value: presentRecordedTotal(report.onlineCount ? report.excessDonorFeeCoverageCents : null, report.excessDonorFeeCoverageUnrecorded) },
      { label: "Refunds and reversals", value: formatCents(report.refundCents) },
      { label: "Adjustments", value: presentRecordedTotal(report.adjustmentCents, report.adjustmentsUnrecorded) },
      { label: "Net processor proceeds", value: presentRecordedTotal(report.netProcessorProceedsCents, report.netProcessorProceedsUnrecorded) },
      { label: "Matched payouts", value: report.payoutsMatched == null ? "Not recorded" : String(report.payoutsMatched) },
      { label: "Confirmed bank deposits", value: report.bankSettlementCents == null ? "Not recorded" : formatCents(report.bankSettlementCents) },
    ],
    blocks,
    disclaimer: FINANCE_PDF_DISCLAIMER,
  };
}

export async function buildReportPdf(report: ContributionReport, options?: { title?: string; kind?: "contributions" | "reconciliation" | "building"; generatedOn?: string }): Promise<Uint8Array> {
  return renderFinancePdf(contributionPdfDocument(report, {
    title: options?.title,
    kind: options?.kind,
    generatedOn: options?.generatedOn ?? new Date().toISOString().slice(0, 10),
  }));
}

export async function buildStatementPdf(input: {
  donorName: string;
  start: string;
  end: string;
  totalCents: number;
  lines: Array<StatementLine & { fundLabel?: string }>;
  funds?: { fundLabel: string; amountLabel: string }[];
  refunds?: { givenOn: string; amountCents: number; reason: string }[];
  adjustments?: { givenOn: string; deltaCents: number; reason: string }[];
  language: string;
  letterhead?: string;
  generatedOn: string;
  status?: string;
  format?: "summary" | "detail";
}): Promise<Uint8Array> {
  const detail = input.format !== "summary";
  const rows = input.lines.map((line) => [
    formatFinanceDay(line.givenOn),
    line.fundLabel || fundLabel(line.fundKey),
    METHOD_LABELS[line.method] ?? line.method,
    formatCents(line.amountCents),
  ]);
  const fundRows = (input.funds ?? []).map((fund) => [fund.fundLabel, fund.amountLabel]);
  const refundRows = (input.refunds ?? []).map((refund) => [formatFinanceDay(refund.givenOn), refund.reason, formatCents(refund.amountCents)]);
  const adjustmentRows = (input.adjustments ?? []).map((item) => [formatFinanceDay(item.givenOn), item.reason, formatCents(item.deltaCents)]);
  const issued = input.status === "issued";
  const personal = input.status === "personal";
  return renderFinancePdf({
    title: issued ? "Donor giving statement" : personal ? "Personal contribution statement" : "Draft donor giving statement",
    period: formatFinanceRange(input.start, input.end),
    generatedOn: formatFinanceDay(input.generatedOn),
    summary: [
      { label: "Giving credit after refunds", value: formatCents(input.totalCents), emphasis: true },
      ...(input.refunds?.length ? [{ label: "Refunds shown separately", value: formatCents(input.refunds.reduce((sum, row) => sum + row.amountCents, 0)) }] : []),
    ],
    blocks: [
      ...(input.letterhead ? [{ type: "paragraph" as const, text: input.letterhead }] : []),
      { type: "paragraph", text: `Donor  ${input.donorName}` },
      { type: "paragraph", text: "Charitable contributions are the verified gifts below. Processing fees and other non-contribution charges are not included in that total." },
      ...(fundRows.length
        ? [{ type: "table" as const, table: { title: "Funds", columns: ["Fund", "Giving credit"], rows: fundRows, align: ["left" as const, "right" as const] } }]
        : []),
      ...(detail && rows.length
        ? [{ type: "table" as const, table: { title: "Contributions", columns: ["Date", "Fund", "Method", "Giving credit"], rows, align: ["left" as const, "left" as const, "left" as const, "right" as const] } }]
        : []),
      ...(detail && !rows.length
        ? [{ type: "empty" as const, text: "No verified contributions were recorded for this donor in this period." }]
        : []),
      ...(detail && refundRows.length
        ? [{ type: "table" as const, table: { title: "Refunds", columns: ["Date", "Note", "Amount"], rows: refundRows, align: ["left" as const, "left" as const, "right" as const] } }]
        : []),
      ...(detail && adjustmentRows.length
        ? [{ type: "table" as const, table: { title: "Adjustments", columns: ["Date", "Note", "Change"], rows: adjustmentRows, align: ["left" as const, "left" as const, "right" as const] } }]
        : []),
      { type: "paragraph", text: input.language },
      { type: "paragraph", text: issued ? "Finance approved this statement. It was not sent automatically." : personal ? "This is your own verified giving. It does not include anyone else's gifts, and it is not a Finance-issued tax statement unless Finance has approved this period." : "This draft stays with Finance until a reviewer approves it. It has not been sent." },
    ],
    disclaimer: FINANCE_PDF_DISCLAIMER,
    letterhead: input.letterhead,
  });
}

export async function buildReceiptPdf(input: {
  donorName: string;
  when: string;
  method: string;
  status: string;
  contributionCents: number;
  coveredFeeCents: number | null;
  churchPaid: string;
  chargedCents: number | null;
  processorFee: string;
  appliedCoverage: string;
  excessCoverage: string;
  netCents: number;
  netProceeds: string;
  bankSettlement: string;
  payout: string;
  funds: string[];
  reference: string | null;
  generatedOn: string;
}): Promise<Uint8Array> {
  return renderFinancePdf({
    title: "Contribution receipt",
    period: input.when,
    generatedOn: formatFinanceDay(input.generatedOn),
    summary: [
      { label: "Contribution", value: formatCents(input.contributionCents), emphasis: true },
      { label: "Net contribution", value: formatCents(input.netCents) },
      { label: "Net processor proceeds", value: input.netProceeds },
    ],
    blocks: [
      {
        type: "pairs",
        pairs: {
          title: input.donorName,
          rows: [
            ["Status", input.status],
            ["Payment", input.method],
            ["Funds", input.funds.join(", ") || "Unassigned"],
            ["Additional donor-paid amounts", input.coveredFeeCents == null ? "Not recorded" : formatCents(input.coveredFeeCents)],
            ["Actual processor fees", input.processorFee],
            ["Donor fee coverage applied", input.appliedCoverage],
            ["Church-absorbed fees", input.churchPaid],
            ["Excess donor fee coverage", input.excessCoverage],
            ["Total charged", input.chargedCents == null ? "Not recorded" : formatCents(input.chargedCents)],
            ["Confirmed bank deposit", input.bankSettlement],
            ["Processor payout", input.payout],
            ["Reference", input.reference || "Not recorded"],
          ],
        },
      },
    ],
    disclaimer: "This receipt separates the contribution from processor fees and bank settlement. A missing fee is not zero.",
  });
}

export async function buildCountPdf(input: {
  serviceDate: string;
  serviceLabel: string;
  status: string;
  countedByName: string;
  lines: Array<{ fundKey: string; method: string; amountCents: number }>;
  generatedOn: string;
  notes?: string | null;
}): Promise<Uint8Array> {
  const total = sumCents(input.lines.map((line) => line.amountCents));
  const rows = input.lines.map((line) => [
    fundLabel(line.fundKey),
    METHOD_LABELS[line.method] ?? line.method,
    formatCents(line.amountCents),
  ]);
  return renderFinancePdf({
    title: "Sunday offering count",
    period: formatFinanceDay(input.serviceDate),
    generatedOn: formatFinanceDay(input.generatedOn),
    summary: [{ label: "Count total", value: formatCents(total), emphasis: true }],
    blocks: [
      {
        type: "pairs",
        pairs: {
          title: "Service",
          rows: [
            ["Service", input.serviceLabel],
            ["Status", input.status],
            ["Counted by", input.countedByName || "Counter"],
          ],
        },
      },
      ...(rows.length
        ? [{ type: "table" as const, table: { title: "Count lines", columns: ["Fund", "Method", "Amount"], rows, align: ["left" as const, "left" as const, "right" as const] } }]
        : [{ type: "empty" as const, text: "No offering lines are recorded on this count." }]),
      ...(input.notes ? [{ type: "paragraph" as const, text: input.notes }] : []),
    ],
    disclaimer: "This count lists the lines saved on the service sheet. It uses those saved amounts and does not recalculate gifts.",
  });
}
