import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

export type AnedotReturnStatus =
  | { status: "pending" }
  | { status: "confirmed"; amountCents: number; fund: string; givenOn: string; referenceTail: string };

/** Read a confirmed Anedot gift. Returning from the hosted page never creates one. */
export async function anedotReturnStatus(donationParam: string | null | undefined): Promise<AnedotReturnStatus> {
  const raw = donationParam?.split(",")[0]?.trim() ?? "";
  if (!useDatabase() || !/^[A-Za-z0-9_-]{4,80}$/.test(raw)) return { status: "pending" };
  const ledger = await prisma.givingAnedotDonationLedger.findUnique({
    where: { anedotDonationId: raw },
    select: { givingRecordId: true },
  });
  if (!ledger?.givingRecordId) return { status: "pending" };
  const record = await prisma.givingRecord.findUnique({
    where: { id: ledger.givingRecordId },
    select: { amount: true, amountCents: true, fund: true, givenOn: true },
  });
  if (!record) return { status: "pending" };
  return {
    status: "confirmed",
    amountCents: record.amountCents ?? Math.round(record.amount * 100),
    fund: record.fund,
    givenOn: record.givenOn.slice(0, 10),
    referenceTail: raw.slice(-4),
  };
}
