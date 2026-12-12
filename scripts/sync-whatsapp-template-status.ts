import { prisma } from "../src/lib/db";
import { syncProviderTemplate } from "../src/lib/communications/whatsapp-content";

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
    const transportError = result.reason === "Twilio did not return an approval status.";
    if (!transportError && process.env.DATABASE_URL) {
      await prisma.whatsAppContentTemplate.update({
        where: { key: row.key },
        data: {
          status: result.status,
          rejectionReason: result.status === "rejected" ? result.reason ?? "Rejected by the provider." : null,
          lastSyncedAt: new Date(),
        },
      });
    }
    console.log(JSON.stringify({
      key: row.key,
      status: transportError ? row.status : result.status,
      rejection: transportError ? null : result.reason ?? null,
      preservedSid: true,
      syncError: transportError,
    }));
  }
  await prisma.$disconnect();
}

void main();
