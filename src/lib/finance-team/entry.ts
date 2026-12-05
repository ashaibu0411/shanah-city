import { canonicalFundKey, type FinanceFundDefinition } from "@/lib/finance-team/funds";
import { centsFromLegacyFloat, sumCents } from "@/lib/finance-team/money";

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

export function memberReceiptIdentity(member: { name: string; displayName?: string | null; email?: string | null; phone?: string | null }) {
  const donorName = (member.displayName || member.name || "").trim();
  if (!donorName) return { error: "That member has no name on file." as const };
  return {
    donorName,
    donorEmail: member.email?.trim().toLowerCase() || null,
    donorPhone: member.phone?.trim() || null,
  };
}

export function reportedIntentError(input: {
  intent: { userId: string; amount: number; methodKey: string; fund: string; status: string; matchedRecordId?: string | null };
  draft: ContributionDraft;
  confirmSplit?: boolean;
}): string | null {
  if (input.intent.matchedRecordId || input.intent.status === "matched") return "That reported payment is already verified.";
  if (input.intent.status !== "pending_finance") return "That reported payment is not awaiting verification.";
  if (centsFromLegacyFloat(input.intent.amount) !== input.draft.amountCents) return "The amount does not match the reported payment.";
  if (input.intent.userId !== input.draft.userId) return "The member does not match the reported payment.";
  const method = input.intent.methodKey.toLowerCase().replace(/[\s_-]/g, "");
  const draftMethod = input.draft.method.toLowerCase().replace(/[\s_-]/g, "");
  if (method !== draftMethod) return "The payment method does not match the reported payment.";
  if (input.draft.allocations.length > 1 && !input.confirmSplit) {
    return "Confirm the split before applying one reported payment to more than one fund.";
  }
  if (input.draft.allocations.length === 1) {
    const intentFund = canonicalFundKey(input.intent.fund) ?? input.intent.fund;
    const draftFund = canonicalFundKey(input.draft.allocations[0].fundKey) ?? input.draft.allocations[0].fundKey;
    if (intentFund !== draftFund) return "The fund does not match the reported payment.";
  }
  return null;
}

export function initialEntryStatus(canVerifyImmediately: boolean, requested: EntryStatus): EntryStatus {
  if (requested === "verified" && canVerifyImmediately) return "verified";
  return "pending";
}
