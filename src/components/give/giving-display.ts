import { givingRecordCountsTowardTotals, givingRecordEffectiveAmount } from "@/lib/giving-effective-amount";
import { methodLabel, type GivingRecord } from "@/lib/giving-types";

export function formatGivingMoney(amount: number) {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function denverCalendarYear(date = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric" }).format(date);
}

export function formatGivingDate(givenOn: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(givenOn);
  if (!match) return givenOn;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 18));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Denver",
  }).format(date);
}

export function givingContribution(record: GivingRecord) {
  return givingRecordEffectiveAmount(record);
}

export function annualVerifiedTotal(records: GivingRecord[], year: string) {
  return records
    .filter((record) => record.givenOn.startsWith(year) && givingRecordCountsTowardTotals(record))
    .reduce((sum, record) => sum + givingContribution(record), 0);
}

export function givingPaymentLabel(record: GivingRecord) {
  if (record.source === "stripe" || record.method === "stripe") return "Stripe";
  if (record.source === "anedot" || record.method === "anedot") return "Anedot";
  return methodLabel(record.method);
}

export function givingStatusLabel(record: GivingRecord) {
  if (record.anedotReversalStatus === "full") return "Reversed";
  if (record.anedotReversalStatus === "partial") return "Adjusted";
  return "Verified";
}
