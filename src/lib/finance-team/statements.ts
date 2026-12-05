import { formatCents, sumCents } from "@/lib/finance-team/money";
import { fundLabel } from "@/lib/finance-team/funds";

export type StatementLine = {
  givenOn: string;
  fundKey: string;
  method: string;
  amountCents: number;
};

export const DEFAULT_STATEMENT_LANGUAGE =
  "This statement lists contributions recorded by Shanah City for the period shown. Cash, check, and other in-person gifts are included after Finance verification. Online gifts are included from the payment processor after refunds. No goods or services were provided in return, other than intangible religious benefits. Deductibility depends on your circumstances and on Shanah City's tax-exempt status. This draft must be approved before it is issued. This is not a complete accounting statement.";

export function buildDonorStatement(input: {
  donorName: string;
  start: string;
  end: string;
  lines: StatementLine[];
  addendum?: string;
}) {
  const totalCents = sumCents(input.lines.map((line) => line.amountCents));
  return {
    donorName: input.donorName,
    start: input.start,
    end: input.end,
    totalCents,
    lines: input.lines.map((line) => ({
      ...line,
      fundLabel: fundLabel(line.fundKey),
      amountLabel: formatCents(line.amountCents),
    })),
    language: input.addendum?.trim() || DEFAULT_STATEMENT_LANGUAGE,
    status: "draft" as const,
  };
}
