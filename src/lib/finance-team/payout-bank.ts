import { centsFromInput } from "@/lib/finance-team/money";

export const PAYOUT_BANK_NOTE =
  "Anedot has no payout API. Import the Finance > Payouts CSV. A settled donation means a payout was sent. It does not confirm the bank deposit.";

export type PayoutStatus = "ready" | "sent" | "rejected" | "returned" | "notification_of_change";
export type PayoutType = "net_revenue" | "gross_revenue" | "anedot_fees" | "vendor_fees" | "stripe" | "other";
export type ReconciliationStage =
  | "verified_contribution"
  | "awaiting_settlement"
  | "settled_transaction"
  | "awaiting_payout"
  | "payout_recorded"
  | "awaiting_bank"
  | "bank_reconciled"
  | "discrepancy";

export type ParsedPayout = {
  processor: "anedot" | "stripe";
  payoutKey: string;
  transferId: string | null;
  payoutDate: string;
  bankLabel: string | null;
  status: PayoutStatus;
  payoutType: PayoutType;
  direction: "credit" | "debit";
  amountCents: number;
};

export type ParsedPayoutLine = {
  payoutKey: string;
  donationId: string;
  grossCents: number | null;
  donorFeeCents: number | null;
  processorFeeCents: number | null;
  refundCents: number | null;
  adjustmentCents: number | null;
  netCents: number | null;
};

export type ParsedDeposit = {
  depositDate: string;
  amountCents: number;
  reference: string;
  description: string | null;
};

export type ImportPlan<T> = {
  accepted: T[];
  duplicates: T[];
  invalid: { row: number; reason: string }[];
};

const STAGE_LABEL: Record<ReconciliationStage, string> = {
  verified_contribution: "Verified contribution",
  awaiting_settlement: "Awaiting settlement",
  settled_transaction: "Settled transaction",
  awaiting_payout: "Awaiting processor payout",
  payout_recorded: "Processor payout recorded",
  awaiting_bank: "Awaiting bank confirmation",
  bank_reconciled: "Bank deposit reconciled",
  discrepancy: "Reconciliation discrepancy",
};

export function reconciliationStageLabel(stage: ReconciliationStage) {
  return STAGE_LABEL[stage];
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];
    if (quoted && char === "\"" && next === "\"") {
      cell += "\"";
      index += 1;
      continue;
    }
    if (char === "\"") {
      quoted = !quoted;
      continue;
    }
    if (!quoted && char === ",") {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function headerIndex(headers: string[], names: string[]) {
  const normalized = headers.map((header) => header.toLowerCase().replace(/[_-]+/g, " ").trim());
  return names.map((name) => normalized.findIndex((header) => header === name));
}

function signedCents(value: string): number | null {
  const trimmed = value.trim().replace(/[$,\s]/g, "");
  if (!trimmed) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const negative = trimmed.startsWith("-");
  const cents = centsFromInput(trimmed.slice(negative ? 1 : 0));
  if (cents == null) return null;
  return negative ? -cents : cents;
}

function isoDate(value: string): string | null {
  const trimmed = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (!us) return null;
  return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
}

function payoutStatus(value: string): PayoutStatus | null {
  const token = value.toLowerCase().replace(/[_-]+/g, " ").trim();
  if (token === "ready") return "ready";
  if (token === "sent") return "sent";
  if (token === "rejected") return "rejected";
  if (token === "returned") return "returned";
  if (token === "notification of change") return "notification_of_change";
  return null;
}

function payoutType(value: string): PayoutType {
  const token = value.toLowerCase().trim();
  if (token.startsWith("net revenue")) return "net_revenue";
  if (token.startsWith("gross revenue")) return "gross_revenue";
  if (token.startsWith("anedot fees")) return "anedot_fees";
  if (token.startsWith("vendor fees")) return "vendor_fees";
  if (token === "stripe") return "stripe";
  return "other";
}

/** Anedot's bank column is a name plus the last four digits. A full account number is refused. */
export function safeBankLabel(value: string): { ok: true; label: string | null } | { ok: false; reason: string } {
  const label = value.trim();
  if (!label) return { ok: true, label: null };
  if (/\d{6,}/.test(label.replace(/[*\s-]/g, ""))) {
    return { ok: false, reason: "The bank column includes more than the last four digits." };
  }
  return { ok: true, label: label.slice(0, 80) };
}

export function parseAnedotPayoutCsv(text: string, processor: "anedot" | "stripe" = "anedot"): ImportPlan<ParsedPayout> {
  const table = parseCsv(text).slice(0, 501);
  const accepted: ParsedPayout[] = [];
  const duplicates: ParsedPayout[] = [];
  const invalid: { row: number; reason: string }[] = [];
  if (table.length < 2) return { accepted, duplicates, invalid: [{ row: 1, reason: "The file needs a header and one payout." }] };
  const [payoutId, date, bank, status, type, amount, transfer] = headerIndex(table[0], [
    "payout id",
    "date",
    "bank",
    "status",
    "type",
    "amount",
    "transfer id",
  ]);
  if (payoutId < 0 || date < 0 || amount < 0) {
    return { accepted, duplicates, invalid: [{ row: 1, reason: "Use the Anedot payout export columns: Payout ID, Date, and Amount." }] };
  }
  const seen = new Set<string>();
  table.slice(1, 501).forEach((cells, index) => {
    const row = index + 2;
    const key = (cells[payoutId] ?? "").trim();
    const payoutDate = isoDate(cells[date] ?? "");
    const cents = signedCents(cells[amount] ?? "");
    const parsedStatus = status < 0 ? "sent" : payoutStatus(cells[status] ?? "");
    const bankLabel = bank < 0 ? { ok: true as const, label: null } : safeBankLabel(cells[bank] ?? "");
    if (!key || !payoutDate || cents == null || cents === 0 || !parsedStatus || !bankLabel.ok) {
      invalid.push({
        row,
        reason: !bankLabel.ok ? bankLabel.reason : "Each payout needs an id, date, status, and nonzero amount.",
      });
      return;
    }
    const kind = type < 0 ? (processor === "stripe" ? "stripe" : "net_revenue") : payoutType(cells[type] ?? "");
    const identity = `${processor}:${key}:${kind}`;
    const payout: ParsedPayout = {
      processor,
      payoutKey: key.slice(0, 80),
      transferId: transfer >= 0 && cells[transfer] ? cells[transfer].slice(0, 80) : null,
      payoutDate,
      bankLabel: bankLabel.label,
      status: parsedStatus,
      payoutType: kind,
      direction: cents < 0 ? "debit" : "credit",
      amountCents: cents,
    };
    if (seen.has(identity)) {
      duplicates.push(payout);
      return;
    }
    seen.add(identity);
    accepted.push(payout);
  });
  return { accepted, duplicates, invalid };
}

export function parseDonationLinkCsv(text: string): ImportPlan<ParsedPayoutLine> {
  const table = parseCsv(text).slice(0, 501);
  const accepted: ParsedPayoutLine[] = [];
  const duplicates: ParsedPayoutLine[] = [];
  const invalid: { row: number; reason: string }[] = [];
  if (table.length < 2) return { accepted, duplicates, invalid: [{ row: 1, reason: "The file needs a header and one donation." }] };
  const [donation, payout, gross, donorFee, processorFee, refund, adjustment, net] = headerIndex(table[0], [
    "donation id",
    "payout id",
    "gross",
    "donor fee",
    "processor fee",
    "refund",
    "adjustment",
    "net",
  ]);
  if (donation < 0 || payout < 0) {
    return { accepted, duplicates, invalid: [{ row: 1, reason: "Use Donation ID and Payout ID columns." }] };
  }
  const seen = new Set<string>();
  table.slice(1, 501).forEach((cells, index) => {
    const donationId = (cells[donation] ?? "").trim();
    const payoutKey = (cells[payout] ?? "").trim();
    if (!donationId || !payoutKey) {
      invalid.push({ row: index + 2, reason: "Donation ID and Payout ID are required." });
      return;
    }
    const line: ParsedPayoutLine = {
      payoutKey: payoutKey.slice(0, 80),
      donationId: donationId.slice(0, 80),
      grossCents: gross < 0 ? null : signedCents(cells[gross] ?? ""),
      donorFeeCents: donorFee < 0 ? null : signedCents(cells[donorFee] ?? ""),
      processorFeeCents: processorFee < 0 ? null : signedCents(cells[processorFee] ?? ""),
      refundCents: refund < 0 ? null : signedCents(cells[refund] ?? ""),
      adjustmentCents: adjustment < 0 ? null : signedCents(cells[adjustment] ?? ""),
      netCents: net < 0 ? null : signedCents(cells[net] ?? ""),
    };
    const identity = `${line.payoutKey}:${line.donationId}`;
    if (seen.has(identity)) {
      duplicates.push(line);
      return;
    }
    seen.add(identity);
    accepted.push(line);
  });
  return { accepted, duplicates, invalid };
}

export function parseBankCsv(text: string): ImportPlan<ParsedDeposit> {
  const table = parseCsv(text).slice(0, 501);
  const accepted: ParsedDeposit[] = [];
  const duplicates: ParsedDeposit[] = [];
  const invalid: { row: number; reason: string }[] = [];
  if (table.length < 2) return { accepted, duplicates, invalid: [{ row: 1, reason: "The file needs a header and one deposit." }] };
  const [date, amount, reference, description] = headerIndex(table[0], ["date", "amount", "reference", "description"]);
  if (date < 0 || amount < 0 || reference < 0) {
    return { accepted, duplicates, invalid: [{ row: 1, reason: "Use Date, Amount, and Reference columns." }] };
  }
  const seen = new Set<string>();
  table.slice(1, 501).forEach((cells, index) => {
    const depositDate = isoDate(cells[date] ?? "");
    const cents = signedCents(cells[amount] ?? "");
    const ref = (cells[reference] ?? "").trim();
    if (!depositDate || cents == null || cents === 0 || !ref) {
      invalid.push({ row: index + 2, reason: "Each deposit needs a date, nonzero amount, and reference." });
      return;
    }
    const deposit: ParsedDeposit = {
      depositDate,
      amountCents: cents,
      reference: ref.slice(0, 80),
      description: description < 0 || !cells[description] ? null : cells[description].slice(0, 160),
    };
    const identity = `${deposit.depositDate}:${deposit.amountCents}:${deposit.reference}`;
    if (seen.has(identity)) {
      duplicates.push(deposit);
      return;
    }
    seen.add(identity);
    accepted.push(deposit);
  });
  return { accepted, duplicates, invalid };
}

export function knownImport<T>(plan: ImportPlan<T>, existing: Set<string>, key: (row: T) => string): ImportPlan<T> {
  const accepted: T[] = [];
  const duplicates = [...plan.duplicates];
  for (const row of plan.accepted) {
    if (existing.has(key(row))) duplicates.push(row);
    else accepted.push(row);
  }
  return { accepted, duplicates, invalid: plan.invalid };
}

export function donationAlreadyAllocated(existingDonationIds: Set<string>, lines: ParsedPayoutLine[]) {
  return lines.filter((line) => existingDonationIds.has(line.donationId));
}

export function matchAllocation(input: {
  payoutAmountCents: number;
  payoutAllocatedCents: number;
  depositAmountCents: number;
  depositAllocatedCents: number;
  amountCents: number;
  duplicatePair: boolean;
}) {
  if (input.duplicatePair) return { ok: false as const, reason: "This payout is already allocated to that deposit." };
  if (!Number.isInteger(input.amountCents) || input.amountCents === 0) return { ok: false as const, reason: "Enter the allocated amount." };
  const sameDirection = Math.sign(input.amountCents) === Math.sign(input.payoutAmountCents) && Math.sign(input.amountCents) === Math.sign(input.depositAmountCents);
  if (!sameDirection) return { ok: false as const, reason: "The allocation has to match the payout and deposit direction." };
  const payoutRoom = Math.abs(input.payoutAmountCents) - Math.abs(input.payoutAllocatedCents);
  const depositRoom = Math.abs(input.depositAmountCents) - Math.abs(input.depositAllocatedCents);
  if (Math.abs(input.amountCents) > payoutRoom) return { ok: false as const, reason: "That amount is larger than the payout balance." };
  if (Math.abs(input.amountCents) > depositRoom) return { ok: false as const, reason: "That amount is larger than the deposit balance." };
  return { ok: true as const };
}

export function contributionStage(input: {
  settled: boolean;
  payoutStatus: PayoutStatus | null;
  payoutAmountCents: number;
  allocatedCents: number;
  openDiscrepancy: boolean;
}): ReconciliationStage {
  if (input.openDiscrepancy || input.payoutStatus === "rejected" || input.payoutStatus === "returned") return "discrepancy";
  if (!input.settled) return "awaiting_settlement";
  if (!input.payoutStatus) return "awaiting_payout";
  if (input.payoutStatus === "ready" || input.payoutStatus === "notification_of_change") return "payout_recorded";
  if (Math.abs(input.allocatedCents) >= Math.abs(input.payoutAmountCents) && input.payoutAmountCents !== 0) return "bank_reconciled";
  return "awaiting_bank";
}

/** A gift can carry more than one fact. Settlement never counts as a bank deposit. */
export function contributionMarks(input: {
  settled: boolean;
  payoutStatus: PayoutStatus | null;
  payoutAmountCents: number;
  allocatedCents: number;
  openDiscrepancy: boolean;
}): ReconciliationStage[] {
  const marks: ReconciliationStage[] = ["verified_contribution"];
  if (!input.settled) marks.push("awaiting_settlement");
  else marks.push("settled_transaction");
  const stage = contributionStage(input);
  if (input.payoutStatus && input.payoutStatus !== "rejected" && input.payoutStatus !== "returned") marks.push("payout_recorded");
  if (!marks.includes(stage)) marks.push(stage);
  return marks;
}

export function depositStage(input: { amountCents: number; allocatedCents: number; openDiscrepancy: boolean }): ReconciliationStage | "unmatched_deposit" {
  if (input.openDiscrepancy) return "discrepancy";
  if (input.allocatedCents === 0) return "unmatched_deposit";
  if (Math.abs(input.allocatedCents) === Math.abs(input.amountCents)) return "bank_reconciled";
  return "awaiting_bank";
}

export type PayoutDashboard = {
  awaitingSettlementCents: number;
  settledAwaitingPayoutCents: number;
  payoutsAwaitingBankCents: number;
  reconciledBankCents: number;
  discrepancyCount: number;
  processorFeeCents: number;
  refundCents: number;
};

export function summarizePayoutDashboard(input: {
  gifts: { settled: boolean; contributionCents: number; payoutStatus: PayoutStatus | null; payoutAmountCents: number; allocatedCents: number; openDiscrepancy: boolean }[];
  payouts: { status: PayoutStatus; amountCents: number; allocatedCents: number; feeCents?: number; lineFeeCents?: number; batchFeeCents?: number }[];
  deposits: { amountCents: number; allocatedCents: number; openDiscrepancy: boolean }[];
  refundCents: number;
}): PayoutDashboard {
  let awaitingSettlementCents = 0;
  let settledAwaitingPayoutCents = 0;
  for (const gift of input.gifts) {
    const stage = contributionStage(gift);
    if (stage === "awaiting_settlement") awaitingSettlementCents += gift.contributionCents;
    if (stage === "awaiting_payout" || stage === "settled_transaction") settledAwaitingPayoutCents += gift.contributionCents;
  }
  const payoutsAwaitingBankCents = input.payouts
    .filter((payout) => payout.status === "sent" && Math.abs(payout.allocatedCents) < Math.abs(payout.amountCents))
    .reduce((sum, payout) => sum + (Math.abs(payout.amountCents) - Math.abs(payout.allocatedCents)), 0);
  const reconciledBankCents = input.deposits
    .filter((deposit) => depositStage(deposit) === "bank_reconciled")
    .reduce((sum, deposit) => sum + Math.abs(deposit.amountCents), 0);
  const discrepancyCount = input.gifts.filter((gift) => contributionStage(gift) === "discrepancy").length
    + input.deposits.filter((deposit) => depositStage(deposit) === "discrepancy").length
    + input.payouts.filter((payout) => payout.status === "rejected" || payout.status === "returned").length;
  return {
    awaitingSettlementCents,
    settledAwaitingPayoutCents,
    payoutsAwaitingBankCents,
    reconciledBankCents,
    discrepancyCount,
    processorFeeCents: (() => {
      const lineFees = input.payouts.reduce((sum, payout) => sum + (payout.lineFeeCents ?? 0), 0);
      const batchFees = input.payouts.reduce((sum, payout) => sum + (payout.batchFeeCents ?? 0), 0);
      if (lineFees > 0) return lineFees;
      if (batchFees > 0) return batchFees;
      return input.payouts.reduce((sum, payout) => sum + (payout.feeCents ?? 0), 0);
    })(),
    refundCents: input.refundCents,
  };
}

export function reconciliationReportRows(payouts: {
  processor: string;
  payoutKey: string;
  payoutDate: string;
  status: string;
  payoutType: string;
  amountCents: number;
  allocatedCents: number;
  bankLabel: string | null;
}[]) {
  return [
    ["Processor", "Payout ID", "Date", "Status", "Type", "Amount", "Allocated to bank", "Bank label"],
    ...payouts.map((payout) => [
      payout.processor,
      payout.payoutKey,
      payout.payoutDate,
      payout.status,
      payout.payoutType,
      (payout.amountCents / 100).toFixed(2),
      (payout.allocatedCents / 100).toFixed(2),
      payout.bankLabel ?? "",
    ]),
  ];
}
