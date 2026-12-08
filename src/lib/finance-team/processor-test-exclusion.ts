import { prisma } from "@/lib/db";

/** Gift ids an authorized approver has excluded from live income and reports. The original record stays. */
export async function excludedTestGiftIds() {
  const rows = await prisma.financeAuditEvent.findMany({
    where: { action: "exclude_test_processor_gift" },
    select: { entityId: true },
  });
  return new Set(rows.map((row) => row.entityId));
}
