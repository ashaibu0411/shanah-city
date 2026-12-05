import { canonicalFundKey, type FinanceFundDefinition } from "@/lib/finance-team/funds";
import { sumCents } from "@/lib/finance-team/money";

export type DonorKind = "member" | "non_app" | "anonymous";
export type EntryStatus = "pending" | "verified";

export type AllocationInput = { fundKey: string; amountCents: number };

export type ContributionDraft = {
  idempotencyKey: string;
  donorKind: DonorKind;
  userId?: string | null;
  donorName: string;
  donorEmail?: string | null;
  donorPhone?: string | null;
  amountCents: number;
  method: string;
  reference?: string | null;
  givenOn: string;
  allocations: AllocationInput[];
  acknowledgmentPreference?: "auto" | "in_app" | "email" | "sms" | "none";
  notes?: string | null;
};

export type ExistingReference = {
  id: string;
  idempotencyKey: string;
  method: string;
  reference: string | null;
  amountCents: number;
  givenOn: string;
};

export function validateContributionDraft(
  draft: ContributionDraft,
  extraFunds: FinanceFundDefinition[] = [],
): string | null {
  if (!draft.idempotencyKey.trim()) return "A submission key is required.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.givenOn)) return "Enter the date received.";
  if (!Number.isInteger(draft.amountCents) || draft.amountCents <= 0) return "Enter an amount greater than zero.";
  if (!draft.method.trim()) return "Choose a payment method.";
  if (!draft.allocations.length) return "Choose at least one fund.";
  if (draft.allocations.some((line) => !Number.isInteger(line.amountCents) || line.amountCents <= 0)) {
    return "Each fund amount must be greater than zero.";
  }
  if (sumCents(draft.allocations.map((line) => line.amountCents)) !== draft.amountCents) {
    return "Fund amounts must add up to the payment.";
  }
  for (const line of draft.allocations) {
    if (!canonicalFundKey(line.fundKey, extraFunds)) return "Choose a known fund.";
  }
  if (draft.donorKind === "member" && !draft.userId) return "Choose a member.";
  if (draft.donorKind === "non_app" && !draft.donorName.trim()) return "Enter the donor name.";
  if (draft.donorKind === "anonymous" && (draft.donorEmail || draft.donorPhone || draft.userId)) {
    return "Anonymous gifts do not store contact details.";
  }
  return null;
}

export function classifySubmission(
  existing: ExistingReference[],
  draft: Pick<ContributionDraft, "idempotencyKey" | "method" | "reference" | "amountCents" | "givenOn">,
): { kind: "replay"; id: string } | { kind: "duplicate_reference" } | { kind: "new" } {
  const replay = existing.find((row) => row.idempotencyKey === draft.idempotencyKey);
  if (replay) return { kind: "replay", id: replay.id };
  const reference = draft.reference?.trim();
  if (!reference) return { kind: "new" };
  const duplicate = existing.find(
    (row) =>
      row.reference?.trim().toLowerCase() === reference.toLowerCase() &&
      row.method === draft.method &&
      row.amountCents === draft.amountCents &&
      row.givenOn === draft.givenOn,
  );
  return duplicate ? { kind: "duplicate_reference" } : { kind: "new" };
}

export function initialEntryStatus(canVerifyImmediately: boolean, requested: EntryStatus): EntryStatus {
  if (requested === "verified" && canVerifyImmediately) return "verified";
  return "pending";
}
