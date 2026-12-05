import { mkdir, writeFile } from "node:fs/promises";
import { acknowledgmentBody, smsThankYouBody } from "../src/lib/finance-team/acknowledgments";
import { buildReportPdf, buildReportSpreadsheet } from "../src/lib/finance-team/exports";
import { buildContributionReport } from "../src/lib/finance-team/reports";
import { buildDonorStatement } from "../src/lib/finance-team/statements";

const gifts = [
  { id: "cash", givenOn: "2026-12-06", method: "cash", fundKey: "offering", amountCents: 50000, donorKind: "member" as const, serviceCountId: "sunday", status: "verified" as const },
  { id: "app", givenOn: "2026-12-06", method: "cashapp", fundKey: "tithe", amountCents: 7500, donorKind: "non_app" as const, serviceCountId: "sunday", status: "verified" as const },
];
const batches = [{
  id: "sunday",
  serviceDate: "2026-12-06",
  serviceKey: "sunday_celebration",
  status: "approved" as const,
  lines: [
    { fundKey: "offering", method: "cash", amountCents: 80000 },
    { fundKey: "tithe", method: "cashapp", amountCents: 7500 },
  ],
}];
const processors = [{ givenOn: "2026-12-06", fundKey: "tithe", method: "stripe" as const, grossCents: 10000, feeCents: 300, refundCents: 0 }];
const weekly = buildContributionReport({ start: "2026-11-30", end: "2026-12-06", gifts, batches, processors, restrictedFunds: ["building", "missions"] });
const monthly = buildContributionReport({ start: "2026-12-01", end: "2026-12-31", gifts, batches, processors, restrictedFunds: ["building", "missions"] });
const annual = buildContributionReport({ start: "2026-01-01", end: "2026-12-31", gifts, batches, processors, restrictedFunds: ["building", "missions"] });
const statement = buildDonorStatement({
  donorName: "Ada Mensah",
  start: "2026-01-01",
  end: "2026-12-31",
  lines: [{ givenOn: "2026-12-06", fundKey: "tithe", method: "cash", amountCents: 15000 }],
});

async function main() {
await mkdir("docs/finance-team-workspace/samples", { recursive: true });
await writeFile("docs/finance-team-workspace/samples/weekly-report.pdf", Buffer.from(await buildReportPdf(weekly)));
await writeFile("docs/finance-team-workspace/samples/weekly-report.xls", buildReportSpreadsheet(weekly));
await writeFile("docs/finance-team-workspace/samples/monthly-report.xls", buildReportSpreadsheet(monthly));
await writeFile("docs/finance-team-workspace/samples/annual-report.xls", buildReportSpreadsheet(annual));
await writeFile("docs/finance-team-workspace/samples/acknowledgments.txt", [
  "In-app and email",
  acknowledgmentBody(),
  "",
  "SMS",
  smsThankYouBody(),
  "",
  "Amounts are omitted from the in-app preview and the text message.",
  "",
  "Draft statement",
  statement.language,
  `Total recorded for the sample donor: ${statement.lines[0]?.amountLabel ?? ""}`,
].join("\n"));
console.log("samples written");
}

main();
