import type { Prisma, PrismaClient } from "@prisma/client";
import { splitProcessorGift } from "@/lib/finance-team/processor-gift";

type AnedotTx = Prisma.TransactionClient;

/** After-commit side effect only. Kept outside the Anedot transaction module. */
export async function queueAnedotThankYou(
  prisma: PrismaClient | AnedotTx,
  givingRecordId: string,
) {
  const { sendGivingThankYou } = await import("@/lib/giving-notify-server");
  const { markThankYouSent, getGivingRecordById } = await import("@/lib/giving-server");
  const record = await getGivingRecordById(givingRecordId);
  if (!record || record.thankYouSentAt) return;
  const ledger = await prisma.givingAnedotDonationLedger.findUnique({ where: { givingRecordId } });
  const split = splitProcessorGift({
    amount: record.amount,
    effectiveAmount: record.effectiveAmount,
    grossAmount: ledger?.grossAmount,
    netAmount: ledger?.netAmount,
    feeAmount: ledger?.feeAmount,
    reversalStatus: record.anedotReversalStatus,
  });
  const presented = {
    ...record,
    contributionAmount: split.contributionCents / 100,
    coveredFeeAmount: split.coveredFeeCents / 100,
    chargedAmount: split.chargedCents / 100,
  };
  void sendGivingThankYou(presented)
    .then(async (result) => {
      if (result.sent) await markThankYouSent(record.id);
    })
    .catch((error) => console.error("Anedot giving thank-you failed:", error));
}
