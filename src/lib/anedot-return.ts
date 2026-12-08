import { findAnedotIntentByReference } from "@/lib/anedot-intent-server";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

export type AnedotReturnStatus =
  | { status: "pending" }
  | {
      status: "confirmed";
      amountCents: number;
      fund: string;
      givenOn: string;
      referenceTail: string;
      categoryLabel: string | null;
      feeCents: number | null;
      chargedCents: number | null;
      feeCovered: boolean;
    };

export type AnedotReturnView = AnedotReturnStatus & { watch: boolean };

const CHECKOUT_KEY = "shanah-anedot-checkout";

export function anedotCheckoutStorageKey() {
  return CHECKOUT_KEY;
}

function firstDonationId(donationParam: string | null | undefined) {
  const raw = donationParam?.split(",")[0]?.trim() ?? "";
  return /^[A-Za-z0-9_-]{4,80}$/.test(raw) ? raw : "";
}

/** A gift tied to a member is visible only to that member. A guest gift stays with the unguessable donation id. */
export function anedotDonorCanSeeReturn(input: {
  ledgerUserId: string | null;
  viewerUserId: string | null;
}) {
  if (!input.ledgerUserId) return true;
  return input.ledgerUserId === input.viewerUserId;
}

/** A checkout reference confirms only that checkout, and only for its donor. */
export function anedotCheckoutMayConfirm(input: {
  signatureValid: boolean;
  intentUserId: string | null;
  viewerUserId: string | null;
}) {
  if (!input.signatureValid) return false;
  if (!input.intentUserId) return true;
  return input.intentUserId === input.viewerUserId;
}

function centsFromDollars(amount: number | null | undefined) {
  if (amount == null || !Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

async function confirmedView(recordId: string, donationId: string): Promise<AnedotReturnView | null> {
  const record = await prisma.givingRecord.findUnique({
    where: { id: recordId },
    select: { amount: true, amountCents: true, fund: true, givenOn: true, notes: true },
  });
  if (!record) return null;
  const ledger = await prisma.givingAnedotDonationLedger.findUnique({
    where: { anedotDonationId: donationId },
    select: { grossAmount: true, feeAmount: true },
  });
  const notes = record.notes ?? "";
  return {
    status: "confirmed",
    amountCents: record.amountCents ?? Math.round(record.amount * 100),
    fund: record.fund,
    givenOn: record.givenOn.slice(0, 10),
    referenceTail: donationId.slice(-4),
    categoryLabel: /Designation: Covenant Partners/i.test(notes) ? "Covenant Partners" : null,
    feeCents: centsFromDollars(ledger?.feeAmount),
    chargedCents: centsFromDollars(ledger?.grossAmount),
    feeCovered: /Donor covered processing fees/i.test(notes),
    watch: false,
  };
}

/** Read a confirmed Anedot gift. Returning from the hosted page never creates one. */
export async function anedotReturnView(input: {
  donationParam?: string | null;
  checkoutReference?: string | null;
  viewerUserId?: string | null;
}): Promise<AnedotReturnView> {
  const donationId = firstDonationId(input.donationParam);
  const viewerUserId = input.viewerUserId ?? null;
  if (!useDatabase()) return { status: "pending", watch: false };

  if (donationId) {
    const ledger = await prisma.givingAnedotDonationLedger.findUnique({
      where: { anedotDonationId: donationId },
      select: { givingRecordId: true, userId: true, anedotDonationId: true },
    });
    if (ledger?.givingRecordId) {
      if (!anedotDonorCanSeeReturn({ ledgerUserId: ledger.userId, viewerUserId })) {
        return { status: "pending", watch: false };
      }
      const confirmed = await confirmedView(ledger.givingRecordId, ledger.anedotDonationId);
      if (confirmed) return confirmed;
    }
  }

  const reference = input.checkoutReference?.trim() ?? "";
  if (!reference) return { status: "pending", watch: false };
  const intent = await findAnedotIntentByReference(reference);
  if (!intent || !anedotCheckoutMayConfirm({
    signatureValid: true,
    intentUserId: intent.userId,
    viewerUserId,
  })) {
    return { status: "pending", watch: false };
  }
  const ledger = await prisma.givingAnedotDonationLedger.findFirst({
    where: { intentId: intent.id, givingRecordId: { not: null } },
    select: { givingRecordId: true, anedotDonationId: true, userId: true },
  });
  if (!ledger?.givingRecordId) return { status: "pending", watch: true };
  if (!anedotDonorCanSeeReturn({ ledgerUserId: ledger.userId, viewerUserId })) {
    return { status: "pending", watch: false };
  }
  const confirmed = await confirmedView(ledger.givingRecordId, ledger.anedotDonationId);
  return confirmed ?? { status: "pending", watch: true };
}
