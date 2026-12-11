import { formatCents, sumCents } from "@/lib/finance-team/money";
import { fundLabel } from "@/lib/finance-team/funds";
import { site } from "@/lib/site";
import { denverIsoDate } from "@/lib/finance-team/periods";

export type StatementLine = {
  givenOn: string;
  fundKey: string;
  method: string;
  amountCents: number;
};

export const CHURCH_STATEMENT_IDENTITY = `${site.heroChurchName}, ${site.address}. ${site.phone}. ${site.email}.`;

export const DEFAULT_STATEMENT_LANGUAGE =
  `This statement lists contributions recorded by ${CHURCH_STATEMENT_IDENTITY} Cash, check, and other in-person gifts are included after Finance verification. Online gifts are included after refunds. The total is giving credit, not the original charge before a refund. Processing fees and other non-contribution charges are not charitable contributions. No goods or services were provided in return, other than intangible religious benefits. Deductibility depends on your circumstances and on the church's tax-exempt status. A draft is not issued and is not sent until Finance approves it. This is not a complete accounting statement.`;

export type StatementPeriodKind = "month" | "quarter" | "year" | "custom" | "lifetime";

export function statementRange(kind: StatementPeriodKind, today = denverIsoDate(), custom?: { start: string; end: string }) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (kind === "lifetime") return { start: "2000-01-01", end: today };
  if (kind === "year") return { start: `${today.slice(0, 4)}-01-01`, end: `${today.slice(0, 4)}-12-31` };
  if (kind === "month") {
    const start = `${today.slice(0, 7)}-01`;
    const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return { start, end: `${today.slice(0, 7)}-${String(last).padStart(2, "0")}` };
  }
  if (kind === "quarter") {
    const quarter = Math.floor((month - 1) / 3);
    const startMonth = String(quarter * 3 + 1).padStart(2, "0");
    const endMonth = String(quarter * 3 + 3).padStart(2, "0");
    const last = new Date(Date.UTC(year, quarter * 3 + 3, 0)).getUTCDate();
    return { start: `${year}-${startMonth}-01`, end: `${year}-${endMonth}-${String(last).padStart(2, "0")}` };
  }
  return { start: custom?.start || `${today.slice(0, 4)}-01-01`, end: custom?.end || today };
}

/** Verified gifts only. Test rows, non-positive amounts, and a repeated processor reference are left out. */
export function statementEligibleRows<T extends { id: string; status?: string | null; reference?: string | null; amountCents: number; test?: boolean }>(rows: T[]) {
  const seen = new Set<string>();
  const eligible: T[] = [];
  for (const row of rows) {
    if (row.test) continue;
    if (row.status && row.status !== "verified") continue;
    if (row.amountCents <= 0) continue;
    const reference = row.reference?.trim();
    if (reference) {
      if (seen.has(reference)) continue;
      seen.add(reference);
    }
    eligible.push(row);
  }
  return eligible;
}

export function buildDonorStatement(input: {
  donorName: string;
  start: string;
  end: string;
  lines: StatementLine[];
  refunds?: { givenOn: string; amountCents: number; reason: string }[];
  adjustments?: { givenOn: string; deltaCents: number; reason: string }[];
  addendum?: string;
}) {
  const charitable = input.lines.filter((line) => line.amountCents > 0);
  const totalCents = sumCents(charitable.map((line) => line.amountCents));
  const byFund = new Map<string, number>();
  for (const line of charitable) byFund.set(line.fundKey, (byFund.get(line.fundKey) ?? 0) + line.amountCents);
  return {
    donorName: input.donorName,
    start: input.start,
    end: input.end,
    totalCents,
    lines: charitable.map((line) => ({
      ...line,
      fundLabel: fundLabel(line.fundKey),
      amountLabel: formatCents(line.amountCents),
      charitable: true,
    })),
    funds: [...byFund.entries()].map(([fundKey, amountCents]) => ({
      fundKey,
      fundLabel: fundLabel(fundKey),
      amountCents,
      amountLabel: formatCents(amountCents),
    })),
    refunds: input.refunds ?? [],
    adjustments: input.adjustments ?? [],
    language: input.addendum?.trim() || DEFAULT_STATEMENT_LANGUAGE,
    status: "draft" as const,
  };
}
