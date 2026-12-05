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

export type ServiceCoverage = {
  serviceDate: string;
  status: string;
  lines?: { fundKey: string; method: string; amountCents: number }[];
};

function cellKey(fundKey: string, method: string) {
  return `${canonicalFundKey(fundKey) ?? fundKey}:${method}`;
}

/**
 * A submitted weekly sheet and approved service counts share a week by fund and method.
 * The count replaces the overlapping part of the sheet. Any remainder stays, so a Sunday
 * count does not erase the rest of that week's sheet. The two sources are not added together.
 */
export function legacySheetsAsBatches(sheets: LegacySheet[], serviceCounts: ServiceCoverage[]): ReportBatch[] {
  return sheets
    .filter((sheet) => sheet.status === "submitted")
    .flatMap((sheet) => {
      const covered = new Map<string, number>();
      for (const count of serviceCounts) {
        if (count.status !== "approved") continue;
        if (denverWeek(count.serviceDate).endSunday !== sheet.weekEnding) continue;
        for (const line of count.lines ?? []) {
          const key = cellKey(line.fundKey, line.method);
          covered.set(key, (covered.get(key) ?? 0) + line.amountCents);
        }
      }
      const lines = (sheet.lines ?? [])
        .filter((line) => line.fund && line.method && typeof line.amount === "number" && line.amount > 0)
        .map((line) => {
          const fundKey = canonicalFundKey(line.fund!) ?? line.fund!;
          const amountCents = centsFromLegacyFloat(line.amount!);
          const overlap = covered.get(cellKey(fundKey, line.method!)) ?? 0;
          return { fundKey, method: line.method!, amountCents: Math.max(0, amountCents - overlap) };
        })
        .filter((line) => line.amountCents > 0);
      if (!lines.length) return [];
      return [{
        id: `sheet:${sheet.id}`,
        serviceDate: sheet.weekEnding,
        serviceKey: "legacy_week",
        status: "approved" as const,
        lines,
      }];
    });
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

function batchHolds(batch: ReportBatch, gift: ReportGift) {
  return batch.lines.some((line) => line.fundKey === gift.fundKey && line.method === gift.method);
}

/** Named history is classified inside the count or the uncovered sheet remainder, not added again. */
export function attachGiftsToLegacyBatches(gifts: ReportGift[], batches: ReportBatch[]): ReportGift[] {
  const approved = batches.filter((batch) => batch.status === "approved");
  return gifts.map((gift) => {
    if (gift.serviceCountId || !COUNTED_METHODS.has(gift.method)) return gift;
    const weekEnd = denverWeek(gift.givenOn).endSunday;
    const inWeek = approved.filter((batch) => denverWeek(batch.serviceDate).endSunday === weekEnd);
    const sameDay = inWeek.find((batch) => !batch.id.startsWith("sheet:") && batch.serviceDate === gift.givenOn && batchHolds(batch, gift));
    if (sameDay) return { ...gift, serviceCountId: sameDay.id };
    const legacy = inWeek.find((batch) => batch.id.startsWith("sheet:") && batchHolds(batch, gift));
    const counted = inWeek.find((batch) => !batch.id.startsWith("sheet:") && batchHolds(batch, gift));
    if (legacy && gift.givenOn !== counted?.serviceDate) return { ...gift, serviceCountId: legacy.id };
    if (counted) return { ...gift, serviceCountId: counted.id };
    if (legacy) return { ...gift, serviceCountId: legacy.id };
    return gift;
  });
}

export function donorIdentityKey(input: { userId?: string | null; email?: string | null }): string | null {
  if (input.userId?.trim()) return `member:${input.userId.trim()}`;
  const email = input.email?.trim().toLowerCase();
  if (email) return `email:${email}`;
  return null;
}
