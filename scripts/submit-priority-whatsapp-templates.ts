import { prisma } from "../src/lib/db";
import { WHATSAPP_TEMPLATE_CATALOG } from "../src/lib/communications/template-catalog";
import { requestProviderTemplate } from "../src/lib/communications/whatsapp-content";

const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() ?? "";
const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() ?? "";
if (!accountSid || !authToken) {
  console.log(JSON.stringify({ error: "Twilio credentials are not available to this command." }));
  process.exit(2);
}

async function main() {
const priorities = WHATSAPP_TEMPLATE_CATALOG.filter((item) => item.priority);
for (const template of priorities) {
  const result = await requestProviderTemplate({ template, accountSid, authToken });
  if (process.env.DATABASE_URL) {
    await prisma.whatsAppContentTemplate.upsert({
      where: { key: template.key },
      create: {
        key: template.key,
        ministry: template.ministry,
        category: template.category,
        title: template.title,
        body: template.body,
        samples: template.samples,
        status: result.status,
        providerSid: result.providerSid,
        rejectionReason: result.status === "rejected" ? result.message : null,
        workflowEnabled: false,
        lastSyncedAt: new Date(),
        testStatus: "not_tested",
        updatedBy: "template-submission",
      },
      update: {
        category: template.category,
        title: template.title,
        body: template.body,
        samples: template.samples,
        status: result.status,
        providerSid: result.providerSid,
        rejectionReason: result.status === "rejected" ? result.message : null,
        workflowEnabled: false,
        lastSyncedAt: new Date(),
        testStatus: "not_tested",
        updatedBy: "template-submission",
      },
    });
  }
  console.log(JSON.stringify({
    key: template.key,
    category: template.category,
    submitted: result.submitted,
    status: result.status,
    providerSid: result.providerSid,
    message: result.message,
  }));
}
await prisma.$disconnect();
}

void main();
