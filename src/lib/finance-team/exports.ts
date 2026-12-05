import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatCents } from "@/lib/finance-team/money";
import { fundLabel } from "@/lib/finance-team/funds";
import type { ContributionReport } from "@/lib/finance-team/reports";

function xml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function reportRows(report: ContributionReport): string[][] {
  const rows = [
    ["Shanah City contribution report"],
    ["Period", `${report.start} to ${report.end}`],
    ["Gross contributions", formatCents(report.grossCents)],
    ["Processor fees", formatCents(report.feeCents)],
    ["Refunds", formatCents(report.refundCents)],
    ["Net of fees and refunds", formatCents(report.netCents)],
    ["Named", formatCents(report.namedCents)],
    ["Anonymous and unallocated", formatCents(report.anonymousCents)],
    ["Pending, not in totals", formatCents(report.pendingCents)],
    ["Online gross", formatCents(report.onlineGrossCents)],
    ["Restricted funds", formatCents(report.restrictedCents)],
    ["Reconciliation", report.reconciliation],
    ["Note", report.statementNote],
    [],
    ["Fund", "Amount"],
    ...Object.entries(report.byFund).map(([key, amount]) => [fundLabel(key), formatCents(amount)]),
    [],
    ["Payment method", "Amount"],
    ...Object.entries(report.byMethod).map(([key, amount]) => [key, formatCents(amount)]),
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

export async function buildReportPdf(report: ContributionReport): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  page.drawText("Shanah City", { x: 54, y: 740, size: 18, font: bold, color: rgb(0.06, 0.15, 0.29) });
  page.drawText("Contribution report", { x: 54, y: 718, size: 13, font });
  let y = 688;
  for (const row of reportRows(report)) {
    if (y < 54) break;
    const line = row.filter(Boolean).join("  ");
    if (!line) {
      y -= 10;
      continue;
    }
    page.drawText(line.slice(0, 110), { x: 54, y, size: 10, font });
    y -= 16;
  }
  return doc.save();
}
