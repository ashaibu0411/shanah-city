import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

export type AnedotReturnStatus =
  | { status: "pending" }
  | { status: "confirmed"; amountCents: number; fund: string; givenOn: string; referenceTail: string };

export type AnedotReturnView = AnedotReturnStatus & { watch: boolean };

const RECENT_INTENT_MS = 24 * 60 * 60 * 1000;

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

async function confirmedView(recordId: string, donationId: string): Promise<AnedotReturnView | null> {
  const record = await prisma.givingRecord.findUnique({
    where: { id: recordId },
    select: { amount: true, amountCents: true, fund: true, givenOn: true },
  });
  if (!record) return null;
  return {
    status: "confirmed",
    amountCents: record.amountCents ?? Math.round(record.amount * 100),
    fund: record.fund,
    givenOn: record.givenOn.slice(0, 10),
    referenceTail: donationId.slice(-4),
    watch: false,
  };
}

/** Read a confirmed Anedot gift. Returning from the hosted page never creates one. */
export async function anedotReturnView(input: {
  donationParam?: string | null;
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

  if (!viewerUserId) {
    return { status: "pending", watch: Boolean(donationId) };
  }

  const intent = await prisma.givingAnedotIntent.findFirst({
    where: { userId: viewerUserId, createdAt: { gte: new Date(Date.now() - RECENT_INTENT_MS) } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!intent) return { status: "pending", watch: false };

  const ledger = await prisma.givingAnedotDonationLedger.findFirst({
    where: { intentId: intent.id, userId: viewerUserId, givingRecordId: { not: null } },
    select: { givingRecordId: true, anedotDonationId: true },
  });
  if (!ledger?.givingRecordId) return { status: "pending", watch: true };
  const confirmed = await confirmedView(ledger.givingRecordId, ledger.anedotDonationId);
  return confirmed ?? { status: "pending", watch: true };
}
