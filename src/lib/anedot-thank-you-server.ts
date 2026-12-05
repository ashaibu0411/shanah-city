import type { Prisma, PrismaClient } from "@prisma/client";

type AnedotTx = Prisma.TransactionClient;

/** After-commit side effect only. Kept outside the Anedot transaction module. */
export async function queueAnedotThankYou(
  _prisma: PrismaClient | AnedotTx,
  givingRecordId: string,
) {
  const { sendGivingThankYou } = await import("@/lib/giving-notify-server");
  const { markThankYouSent, getGivingRecordById } = await import("@/lib/giving-server");
  const record = await getGivingRecordById(givingRecordId);
  if (!record) return;
  void sendGivingThankYou(record)
    .then(async (result) => {
      if (result.sent) await markThankYouSent(record.id);
    })
    .catch((error) => console.error("Anedot giving thank-you failed:", error));
}
