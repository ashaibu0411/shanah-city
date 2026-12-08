import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { decodePDFRawStream } from "pdf-lib/cjs/core/streams/decode.js";

function visibleText(content: string) {
  return [...content.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].map((item) => Buffer.from(item[1], "hex").toString("latin1")).join(" ");
}

async function pdfText(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes);
  const parts: string[] = [];
  for (const [, object] of document.context.enumerateIndirectObjects()) {
    if (object?.constructor?.name !== "PDFRawStream") continue;
    const decoded = Buffer.from(decodePDFRawStream(object).decode()).toString("latin1");
    if (!decoded.includes(" Tj")) continue;
    parts.push(visibleText(decoded));
  }
  return parts.join("\n");
}
import { buildCountPdf, buildReportPdf, buildStatementPdf } from "../src/lib/finance-team/exports";
import { buildContributionReport } from "../src/lib/finance-team/reports";
import { buildDonorStatement } from "../src/lib/finance-team/statements";

const stripeReport = buildContributionReport({
  start: "2026-12-01",
  end: "2026-12-07",
  gifts: [],
  batches: [],
  processors: [{ givenOn: "2026-12-06", fundKey: "tithe", method: "stripe", grossCents: 10000, feeCents: 300, refundCents: 200 }],
});

test("contribution PDFs print the same figures as the report", async () => {
  assert.equal(stripeReport.grossCents, 10000);
  assert.equal(stripeReport.feeCents, 300);
  assert.equal(stripeReport.refundCents, 200);
  assert.equal(stripeReport.netCents, 9800);
  assert.equal(stripeReport.netProcessorProceedsCents, null);
  const pdf = Buffer.from(await buildReportPdf(stripeReport, { generatedOn: "2026-12-07" }));
  const text = await pdfText(pdf);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert.match(text, /\$100\.00/);
  assert.match(text, /\$3\.00/);
  assert.match(text, /\$2\.00/);
  assert.match(text, /\$98\.00/);
  assert.match(text, /Net processor proceeds/);
  assert.match(text, /Not recorded/);
  assert.match(text, /Gross/);
  assert.match(text, /Finance Department/);
  assert.match(text, /shanahcity\.org/);
  assert.match(text, /Confidential/);
  assert.match(text, /Pending, excluded from confirmed totals/);
});

test("an empty period says there were no contributions", async () => {
  const report = buildContributionReport({
    start: "2026-12-01",
    end: "2026-12-07",
    gifts: [],
    batches: [],
    processors: [],
  });
  const pdf = await pdfText(await buildReportPdf(report));
  assert.match(pdf, /No contributions were recorded for this period/);
  assert.doesNotMatch(pdf, /Contributions by fund/);
});

test("long reports continue onto another page with the same totals", async () => {
  const byFund: Record<string, number> = {};
  for (let index = 0; index < 48; index += 1) byFund[`fund-${index}`] = 1000 + index;
  const report = buildContributionReport({
    start: "2026-01-01",
    end: "2026-12-31",
    gifts: [],
    batches: [],
    processors: Object.entries(byFund).map(([fundKey, grossCents]) => ({
      givenOn: "2026-06-01",
      fundKey,
      method: "stripe",
      grossCents,
      feeCents: 0,
      refundCents: 0,
    })),
  });
  const bytes = await buildReportPdf(report, { title: "Annual contribution report", generatedOn: "2026-12-31" });
  const document = await PDFDocument.load(bytes);
  assert.ok(document.getPageCount() > 1);
  const text = await pdfText(bytes);
  assert.match(text, /Page 1 of/);
  assert.match(text, /Page 2 of/);
  assert.match(text, /Contributions by fund/);
});

test("statements and counts print the amounts they were given", async () => {
  const statement = buildDonorStatement({
    donorName: "Ada Mensah",
    start: "2026-01-01",
    end: "2026-12-31",
    lines: [{ givenOn: "2026-12-06", fundKey: "tithe", method: "cash", amountCents: 15000 }],
    addendum: "Approved before it is issued.",
  });
  const statementPdf = await pdfText(await buildStatementPdf({ ...statement, generatedOn: "2026-12-31" }));
  assert.match(statementPdf, /Draft donor giving statement/);
  assert.match(statementPdf, /\$150\.00/);
  const countPdf = await pdfText(await buildCountPdf({
    serviceDate: "2026-12-06",
    serviceLabel: "Sunday Celebration",
    status: "approved",
    countedByName: "Jordan Cole",
    lines: [
      { fundKey: "offering", method: "cash", amountCents: 4000 },
      { fundKey: "tithe", method: "check", amountCents: 6000 },
    ],
    generatedOn: "2026-12-06",
  }));
  assert.match(countPdf, /Sunday offering count/);
  assert.match(countPdf, /\$100\.00/);
});

test("finance PDFs stay behind the signed-in export route", () => {
  const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
  const route = read("src/app/api/finance/team/export/route.ts");
  const viewer = read("src/components/finance-team/FinancePdfViewer.tsx");
  const workspace = read("src/components/finance-team/FinanceWorkspace.tsx");
  const covenant = read("src/app/api/finance/covenant/route.ts");
  assert.match(route, /getFinanceActor/);
  assert.match(route, /private, no-store/);
  assert.match(route, /VERCEL_ENV === "production"/);
  assert.match(route, /status: 404/);
  assert.match(route, /Sign in required/);
  assert.match(covenant, /private, no-store/);
  assert.match(viewer, /credentials: "same-origin"/);
  assert.match(viewer, /backLabel = "Back"/);
  assert.match(workspace, /Back to Reports/);
  assert.match(viewer, />Close</);
  assert.match(viewer, />Download</);
  assert.match(viewer, />Share</);
  assert.doesNotMatch(workspace, /href=\{`\/api\/finance\/team\/export\?format=pdf/);
  assert.match(workspace, /View this report/);
});
