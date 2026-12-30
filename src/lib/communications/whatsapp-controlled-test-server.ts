import { prisma } from "@/lib/db";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { loadCommunicationsAccess } from "@/lib/communications/server";
import { catalogTemplate } from "@/lib/communications/template-catalog";
import { estimateCampaignCents, SUGGESTED_MONTHLY_LIMIT_CENTS } from "@/lib/communications/spend";
import { denverLocalToDate, denverParts } from "@/lib/communications/schedule";
import {
  controlledTestIdempotencyKey,
  controlledTestPreview,
  controlledTestResultFromDelivery,
  controlledTestSpend,
  maskWhatsAppPhone,
  whatsAppControlledTestGate,
} from "@/lib/communications/whatsapp-controlled-test";
import { whatsAppSenderPhone } from "@/lib/communications/whatsapp-template-send";
import { normalizeUsPhone, postTwilioMessage } from "@/lib/sms-server";

function missingTable(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2021";
}

async function requireSeniorPastor(userId: string) {
  const [{ access }, seniorPastor] = await Promise.all([
    loadCommunicationsAccess(userId),
    isSeniorPastorUser(userId),
  ]);
  if (!access.allowed || !seniorPastor) {
    throw new Error("Only the Senior Pastor can authorize a controlled WhatsApp test.");
  }
}

async function consentedRecipients() {
  const rows = await prisma.whatsAppContactState.findMany({
    where: { optedIn: true, optedOutAt: null },
    select: { phone: true, optedIn: true, optedOutAt: true },
    take: 20,
  });
  return rows.map((row) => ({
    phone: row.phone,
    last4: row.phone.replace(/\D/g, "").slice(-4),
    consented: row.optedIn && !row.optedOutAt,
    optedOut: Boolean(row.optedOutAt) || !row.optedIn,
  }));
}

async function monthlySpend() {
  const now = new Date();
  const parts = denverParts(now);
  const monthStart = denverLocalToDate(`${parts.year}-${parts.month}-01T00:00`) ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const [limitRow, sentCount] = await Promise.all([
    prisma.communicationSetting.findUnique({ where: { key: "whatsappSpendLimitCents" } }),
    prisma.whatsAppMessage.count({ where: { direction: "out", createdAt: { gte: monthStart }, status: { notIn: ["failed", "undelivered"] } } }),
  ]);
  const saved = Number(limitRow?.value ?? "");
  const limitCents = Number.isFinite(saved) && saved > 0 ? saved : SUGGESTED_MONTHLY_LIMIT_CENTS;
  const spentCents = estimateCampaignCents(sentCount, 1);
  const nextCents = estimateCampaignCents(1, 1);
  return { limitCents, spentCents, nextCents, decision: controlledTestSpend({ limitCents, spentCents, nextCents }) };
}

export async function prepareWhatsAppControlledTest(userId: string, key: string) {
  await requireSeniorPastor(userId);
  const seed = catalogTemplate(key);
  if (!seed) throw new Error("Choose one of the church templates.");
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key: seed.key } });
  const body = current?.body || seed.body;
  const preview = controlledTestPreview(body, seed.samples);
  const recipients = await consentedRecipients();
  const spend = await monthlySpend();
  let latest = null;
  try {
    latest = await prisma.whatsAppControlledTest.findFirst({
      where: { templateKey: seed.key },
      orderBy: { createdAt: "desc" },
      select: { status: true, createdAt: true, phone: true, messageSid: true },
    });
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
  const approved = current?.status === "approved" && Boolean(current.providerSid);
  return {
    key: seed.key,
    title: current?.title || seed.title,
    approved,
    preview: preview?.preview ?? null,
    samples: seed.samples,
    recipients: recipients.map((row) => ({ last4: row.last4, phone: row.phone, label: maskWhatsAppPhone(row.phone) })),
    recipientCount: recipients.length,
    spendAllowed: spend.decision.allowed,
    spendReason: spend.decision.reason,
    workflowEnabled: Boolean(current?.workflowEnabled),
    testStatus: current?.testStatus || "not_tested",
    latestTest: latest
      ? { status: latest.status, createdAt: latest.createdAt.toISOString(), recipient: maskWhatsAppPhone(latest.phone), messageSid: latest.messageSid }
      : null,
    willSend: false,
    automatedWorkflowsRemainOff: true,
  };
}

export async function sendWhatsAppControlledTest(userId: string, input: {
  key: string;
  phone: string;
  idempotencyKey: string;
  confirmRecipient: boolean;
  confirmSend: boolean;
  confirmResend?: boolean;
  poster?: typeof postTwilioMessage;
}) {
  await requireSeniorPastor(userId);
  const seed = catalogTemplate(input.key);
  if (!seed) throw new Error("Choose one of the church templates.");
  const idempotencyKey = controlledTestIdempotencyKey(input.idempotencyKey);
  if (!idempotencyKey) throw new Error("Preview the controlled test again before sending.");
  const phone = normalizeUsPhone(input.phone);
  if (!phone) throw new Error("Choose the authorized WhatsApp test recipient.");

  let existing;
  try {
    existing = await prisma.whatsAppControlledTest.findUnique({ where: { idempotencyKey } });
  } catch (error) {
    if (missingTable(error)) throw new Error("The controlled test record is not ready yet. Nothing was sent.");
    throw error;
  }
  if (existing) {
    return {
      willSend: false,
      duplicate: true,
      status: existing.status,
      messageSid: existing.messageSid,
      testStatus: (await prisma.whatsAppContentTemplate.findUnique({ where: { key: seed.key }, select: { testStatus: true } }))?.testStatus ?? "not_tested",
      workflowEnabled: false,
      message: "That controlled test was already submitted. A second copy was not sent.",
    };
  }

  const [current, consent, spend, prior] = await Promise.all([
    prisma.whatsAppContentTemplate.findUnique({ where: { key: seed.key } }),
    prisma.whatsAppContactState.findUnique({ where: { phone } }),
    monthlySpend(),
    prisma.whatsAppControlledTest.findFirst({
      where: { templateKey: seed.key, phone, status: { in: ["queued", "sending", "sent", "delivered", "read", "pending"] } },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const body = current?.body || seed.body;
  const preview = controlledTestPreview(body, seed.samples);
  const gate = whatsAppControlledTestGate({
    seniorPastor: true,
    templateStatus: current?.status === "approved" && current.providerSid ? "approved" : current?.status ?? "draft",
    providerSid: current?.providerSid ?? null,
    consented: Boolean(consent?.optedIn && !consent.optedOutAt),
    optedOut: Boolean(consent && (!consent.optedIn || consent.optedOutAt)),
    recipientAuthorized: input.confirmRecipient === true,
    confirmSend: input.confirmSend === true,
    senderConfigured: Boolean(whatsAppSenderPhone()),
    samplesValid: Boolean(preview),
    spendAllowed: spend.decision.allowed,
    duplicate: Boolean(prior),
    confirmResend: input.confirmResend === true,
  });
  if (!gate.ok) {
    return { willSend: false, duplicate: false, status: "blocked", messageSid: null, workflowEnabled: false, message: gate.reason };
  }
  if (!preview || !current?.providerSid) {
    return { willSend: false, duplicate: false, status: "blocked", messageSid: null, workflowEnabled: false, message: "The sample preview is incomplete or contains a blocked value." };
  }

  const reserved = await prisma.whatsAppControlledTest.create({
    data: {
      idempotencyKey,
      templateKey: seed.key,
      phone,
      actorUserId: userId,
      preview: preview.preview.slice(0, 1000),
      status: "queued",
    },
  }).catch(async (error: unknown) => {
    const raced = await prisma.whatsAppControlledTest.findUnique({ where: { idempotencyKey } });
    if (raced) return raced;
    throw error;
  });
  if (reserved.status !== "queued" || reserved.messageSid) {
    return {
      willSend: false,
      duplicate: true,
      status: reserved.status,
      messageSid: reserved.messageSid,
      workflowEnabled: false,
      message: "That controlled test was already submitted. A second copy was not sent.",
    };
  }

  const from = whatsAppSenderPhone();
  if (!from) {
    await prisma.whatsAppControlledTest.update({ where: { id: reserved.id }, data: { status: "failed", errorCode: "sender_missing" } });
    return { willSend: false, duplicate: false, status: "failed", messageSid: null, workflowEnabled: false, message: "The WhatsApp sender is not configured." };
  }

  const posted = await (input.poster ?? postTwilioMessage)(phone, "", from, current.providerSid, preview.variables);
  const messageSid = posted.outcome === "accepted" ? posted.sid : null;
  const status = posted.outcome === "accepted" ? posted.status : posted.outcome === "ambiguous" ? "sending" : "failed";
  const errorCode = posted.outcome === "rejected" ? posted.errorCode : posted.outcome === "ambiguous" ? "provider_timeout" : null;
  await prisma.whatsAppControlledTest.update({
    where: { id: reserved.id },
    data: { status, messageSid, errorCode },
  });
  await prisma.whatsAppConversation.upsert({
    where: { phone },
    create: { phone, status: "pending", lastMessageAt: new Date(), unreadCount: 0 },
    update: { lastMessageAt: new Date() },
  }).catch(() => null);
  await prisma.whatsAppMessage.create({
    data: {
      phone,
      direction: "out",
      bodyPreview: preview.preview.slice(0, 320),
      messageSid,
      status,
      errorCode,
    },
  }).catch(() => null);

  const result = controlledTestResultFromDelivery(status);
  if (result !== "pending") {
    await prisma.whatsAppContentTemplate.update({
      where: { key: seed.key },
      data: { testStatus: result, workflowEnabled: false, updatedBy: userId },
    });
  } else {
    await prisma.whatsAppContentTemplate.update({
      where: { key: seed.key },
      data: { testStatus: "pending", workflowEnabled: false, updatedBy: userId },
    });
  }

  if (posted.outcome !== "accepted" || !messageSid) {
    return {
      willSend: false,
      duplicate: false,
      status,
      messageSid,
      workflowEnabled: false,
      message: errorCode ? `Twilio did not accept the controlled test (${errorCode}).` : "Twilio did not accept the controlled test.",
    };
  }
  return {
    willSend: true,
    duplicate: false,
    status,
    messageSid,
    workflowEnabled: false,
    message: result === "passed"
      ? "Controlled test delivered. Automated workflows remain off."
      : "Controlled test submitted. Delivery will be recorded automatically. Automated workflows remain off.",
  };
}

export async function recordWhatsAppControlledTestStatus(input: { messageSid: string; status: string; errorCode?: string | null }) {
  if (!input.messageSid) return;
  const result = controlledTestResultFromDelivery(input.status);
  try {
    const row = await prisma.whatsAppControlledTest.findFirst({ where: { messageSid: input.messageSid } });
    if (!row) return;
    await prisma.whatsAppControlledTest.update({
      where: { id: row.id },
      data: { status: input.status.toLowerCase(), errorCode: input.errorCode?.slice(0, 16) || null },
    });
    if (result === "pending") return;
    const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key: row.templateKey }, select: { testStatus: true } });
    if (result === "failed" && current?.testStatus === "passed") return;
    await prisma.whatsAppContentTemplate.update({
      where: { key: row.templateKey },
      data: { testStatus: result, workflowEnabled: false },
    });
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
}
