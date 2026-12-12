import { prisma } from "../src/lib/db";
import { approvalPatchFromSync, syncProviderTemplate } from "../src/lib/communications/whatsapp-content";

async function main() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() ?? "";
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() ?? "";
  if (!accountSid || !authToken) {
    console.log(JSON.stringify({ error: "Twilio credentials are not available to this command." }));
    process.exit(2);
  }
  const rows = await prisma.whatsAppContentTemplate.findMany({ where: { providerSid: { not: null } } });
  for (const row of rows) {
    if (!row.providerSid) continue;
    const result = await syncProviderTemplate({ providerSid: row.providerSid, accountSid, authToken });
    const patch = approvalPatchFromSync(row, result);
    if (process.env.DATABASE_URL) {
      await prisma.whatsAppContentTemplate.update({
        where: { key: row.key },
        data: {
          status: patch.status,
          rejectionReason: patch.rejectionReason,
          workflowEnabled: patch.workflowEnabled,
          syncError: patch.syncError,
          ...(patch.recordSync ? { lastSyncedAt: new Date() } : {}),
        },
      });
    }
    console.log(JSON.stringify({
      key: row.key,
      status: patch.status,
      rejection: patch.rejectionReason,
      preservedSid: true,
      syncError: Boolean(patch.syncError),
    }));
  }
  await prisma.$disconnect();
}

void main();
