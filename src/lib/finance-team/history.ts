import { canonicalFundKey } from "@/lib/finance-team/funds";
import { centsFromLegacyFloat } from "@/lib/finance-team/money";
import { denverWeek } from "@/lib/finance-team/periods";
import type { ReportBatch, ReportGift } from "@/lib/finance-team/reports";

const COUNTED_METHODS = new Set(["cash", "check", "zelle", "cashapp", "venmo", "paypal"]);

export function normalizeProcessorAmounts(input: {
  amount: number;
  effectiveAmount?: number | null;
  feeCents?: number;
}) {
  const grossCents = centsFromLegacyFloat(input.amount);
  const remainingCents = input.effectiveAmount == null ? grossCents : centsFromLegacyFloat(input.effectiveAmount);
  const refundCents = Math.max(0, grossCents - remainingCents);
  const feeCents = input.feeCents ?? 0;
  return { grossCents, refundCents, feeCents, netCents: grossCents - refundCents - feeCents };
}

export type LegacySheet = {
  id: string;
  weekEnding: string;
  status: string;
  lines: { fund?: string; method?: string; amount?: number }[];
};

/** Submitted weekly sheets remain the income for weeks that have no approved service count. */
export function legacySheetsAsBatches(sheets: LegacySheet[], serviceCounts: { serviceDate: string; status: string }[]): ReportBatch[] {
  const covered = new Set(
    serviceCounts
      .filter((count) => count.status === "approved")
      .map((count) => denverWeek(count.serviceDate).endSunday),
  );
  return sheets
    .filter((sheet) => sheet.status === "submitted" && !covered.has(sheet.weekEnding))
    .map((sheet) => ({
      id: `sheet:${sheet.id}`,
      serviceDate: sheet.weekEnding,
      serviceKey: "legacy_week",
      status: "approved" as const,
      lines: (sheet.lines ?? [])
        .filter((line) => line.fund && line.method && typeof line.amount === "number" && line.amount > 0)
        .map((line) => ({
          fundKey: canonicalFundKey(line.fund!) ?? line.fund!,
          method: line.method!,
          amountCents: centsFromLegacyFloat(line.amount!),
        })),
    }));
}

export type HistoricalRecord = {
  id: string;
  userId?: string | null;
  donorName: string;
  donorEmail?: string | null;
  amount: number;
  effectiveAmount?: number | null;
  fund: string;
  method: string;
  givenOn: string;
  source?: string | null;
};

export function historicalManualGifts(records: HistoricalRecord[], linkedGivingRecordIds: Set<string>): ReportGift[] {
  return records
    .filter((record) => !linkedGivingRecordIds.has(record.id))
    .filter((record) => record.source !== "stripe" && record.source !== "anedot")
    .map((record) => {
      const amountCents = record.effectiveAmount == null
        ? centsFromLegacyFloat(record.amount)
        : centsFromLegacyFloat(record.effectiveAmount);
      const anonymous = record.donorName.trim().toLowerCase() === "anonymous";
      return {
        id: `history:${record.id}`,
        givenOn: record.givenOn,
        method: record.method,
        fundKey: canonicalFundKey(record.fund) ?? record.fund,
        amountCents,
        donorKind: record.userId ? "member" as const : anonymous ? "anonymous" as const : "non_app" as const,
        status: amountCents > 0 ? "verified" as const : "reversed" as const,
      };
    })
    .filter((gift) => gift.status === "verified");
}

/** Named history inside a legacy count week is classified, not added on top of the sheet. */
export function attachGiftsToLegacyBatches(gifts: ReportGift[], batches: ReportBatch[]): ReportGift[] {
  const legacy = batches.filter((batch) => batch.id.startsWith("sheet:"));
  return gifts.map((gift) => {
    if (gift.serviceCountId || !COUNTED_METHODS.has(gift.method)) return gift;
    const batch = legacy.find((item) => {
      const week = denverWeek(item.serviceDate);
      return gift.givenOn >= week.startMonday && gift.givenOn <= week.endSunday;
    });
    return batch ? { ...gift, serviceCountId: batch.id } : gift;
  });
}

export function donorIdentityKey(input: { userId?: string | null; email?: string | null }): string | null {
  if (input.userId?.trim()) return `member:${input.userId.trim()}`;
  const email = input.email?.trim().toLowerCase();
  if (email) return `email:${email}`;
  return null;
}
