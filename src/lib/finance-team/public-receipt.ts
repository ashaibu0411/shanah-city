import { prisma } from "@/lib/db";
import { charitableAcknowledgment, CHURCH_EIN_SETTING, DEFAULT_CHURCH_EIN, normalizeChurchEin } from "@/lib/finance-team/church-legal";
import { fundLabel } from "@/lib/finance-team/funds";

export type PublicReceiptSource = {
  status: string;
  donorKind: string;
  amountCents: number;
  givenOn: string;
  method: string;
  allocations: { fundKey: string; amountCents: number }[];
};

export type PublicReceiptView = {
  amount: string;
  givenOn: string;
  method: string;
  funds: { name: string; amount: string }[];
  acknowledgment: string;
};

function money(cents: number) {
  return (cents / 100).toFixed(2);
}

function isAnonymousName(name: string) {
  const value = name.trim().toLowerCase();
  return value === "anonymous" || value === "anonymous donor";
}

export function publicReceiptFromContribution(row: {
  status: string;
  donorKind: string;
  amountCents: number;
  givenOn: string;
  method: string;
  allocations: { fundKey: string; amountCents: number }[];
} | null): PublicReceiptSource | null {
  if (!row) return null;
  return {
    status: row.status,
    donorKind: row.donorKind,
    amountCents: row.amountCents,
    givenOn: row.givenOn,
    method: row.method,
    allocations: row.allocations.map((allocation) => ({
      fundKey: allocation.fundKey,
      amountCents: allocation.amountCents,
    })),
  };
}

export function publicReceiptFromGivingRecord(row: {
  amount: number;
  amountCents: number | null;
  effectiveAmount: number | null;
  anedotReversalStatus: string;
  fund: string;
  givenOn: string;
  method: string;
  donorName: string;
} | null): PublicReceiptSource | null {
  if (!row || row.anedotReversalStatus === "full") return null;
  const original = row.amountCents ?? Math.round(row.amount * 100);
  const unchanged = row.effectiveAmount == null || Math.abs(row.effectiveAmount - row.amount) < 0.001;
  const amountCents = unchanged ? original : Math.round(row.effectiveAmount! * 100);
  if (amountCents <= 0) return null;
  return {
    status: "verified",
    donorKind: isAnonymousName(row.donorName) ? "anonymous" : "identified",
    amountCents,
    givenOn: row.givenOn,
    method: row.method,
    allocations: [{ fundKey: row.fund, amountCents }],
  };
}

/** A public receipt shows the gift, the fund, the date, and the church acknowledgment. Donor identity stays off the page. */
export function presentPublicReceipt(source: PublicReceiptSource | null, acknowledgment: string): PublicReceiptView | null {
  if (!source || source.status !== "verified" || source.donorKind === "anonymous" || source.amountCents <= 0) return null;
  const funds = source.allocations
    .filter((allocation) => allocation.amountCents > 0)
    .map((allocation) => ({ name: fundLabel(allocation.fundKey), amount: money(allocation.amountCents) }));
  return {
    amount: money(source.amountCents),
    givenOn: source.givenOn,
    method: source.method.replace(/[_-]/g, " "),
    funds,
    acknowledgment,
  };
}

export async function officialReceiptAcknowledgment() {
  const row = await prisma.financeSetting.findUnique({ where: { key: CHURCH_EIN_SETTING }, select: { value: true } });
  const ein = normalizeChurchEin(row?.value || "") || DEFAULT_CHURCH_EIN;
  return charitableAcknowledgment(ein);
}

export function developmentReceiptSample(): PublicReceiptView {
  return {
    amount: "1.00",
    givenOn: "2026-12-11",
    method: "anedot",
    funds: [{ name: "Offering", amount: "1.00" }],
    acknowledgment: charitableAcknowledgment(DEFAULT_CHURCH_EIN),
  };
}
