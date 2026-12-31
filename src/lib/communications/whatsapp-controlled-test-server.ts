import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { loadCommunicationsAccess } from "@/lib/communications/server";
import { catalogTemplate, whatsAppCategoryBlockReason } from "@/lib/communications/template-catalog";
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
import { canAdvanceTestDelivery, parseProviderDiagnostic, testNeedsReconciliation, type WhatsAppTestDiagnostic } from "@/lib/communications/whatsapp-test-diagnostics";
import { syncProviderTemplate } from "@/lib/communications/whatsapp-content";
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

async function monthlySpend(db: Prisma.TransactionClient = prisma) {
  const now = new Date();
  const parts = denverParts(now);
  const monthStart = denverLocalToDate(`${parts.year}-${parts.month}-01T00:00`) ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const [limitRow, sentCount, unresolvedReservations] = await Promise.all([
    db.communicationSetting.findUnique({ where: { key: "whatsappSpendLimitCents" } }),
    db.whatsAppMessage.count({ where: { direction: "out", createdAt: { gte: monthStart }, status: { notIn: ["failed", "undelivered"] } } }),
    db.whatsAppControlledTest.count({ where: { createdAt: { gte: monthStart }, messageSid: null, status: { notIn: ["failed", "undelivered"] } } }),
  ]);
  const saved = Number(limitRow?.value ?? "");
  const limitCents = Number.isFinite(saved) && saved > 0 ? saved : SUGGESTED_MONTHLY_LIMIT_CENTS;
  const spentCents = estimateCampaignCents(sentCount + unresolvedReservations, 1);
  const nextCents = estimateCampaignCents(1, 1);
  return { limitCents, spentCents, nextCents, decision: controlledTestSpend({ limitCents, spentCents, nextCents }) };
}

export async function prepareWhatsAppControlledTest(userId: string, key: string) {
  await requireSeniorPastor(userId);
  const seed = catalogTemplate(key);
  if (!seed) throw new Error("Choose one of the church templates.");
  if (seed.submissionHeld) throw new Error("This replacement draft is held for review. Nothing was sent.");
  const current = await prisma.whatsAppContentTemplate.findUnique({ where: { key: seed.key } });
  const body = current?.body || seed.body;
  const preview = controlledTestPreview(body, seed.samples);
  const recipients = await consentedRecipients();
  const spend = await monthlySpend();
  const paused = await testSendingPaused(prisma);
  const latest = await prisma.whatsAppControlledTest.findFirst({
      where: { templateKey: seed.key },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, createdAt: true, updatedAt: true, phone: true, messageSid: true, errorCode: true },
    });
  const approved = current?.status === "approved" && Boolean(current.providerSid);
  return {
    key: seed.key,
    title: current?.title || seed.title,
    approved,
    categoryBlockReason: whatsAppCategoryBlockReason(seed.category, current?.providerCategory, current?.syncError),
    preview: preview?.preview ?? null,
    samples: seed.samples,
    recipients: recipients.map((row) => ({ last4: row.last4, phone: row.phone, label: maskWhatsAppPhone(row.phone) })),
    recipientCount: recipients.length,
    spendAllowed: spend.decision.allowed,
    spendReason: spend.decision.reason,
    paused,
    workflowEnabled: Boolean(current?.workflowEnabled),
    testStatus: current?.testStatus || "not_tested",
    latestTest: latest
      ? { id: latest.id, status: latest.status, createdAt: latest.createdAt.toISOString(), updatedAt: latest.updatedAt.toISOString(), recipient: maskWhatsAppPhone(latest.phone), messageSid: latest.messageSid, errorCode: latest.errorCode }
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
  if (seed.submissionHeld) throw new Error("This replacement draft is held for review. Nothing was sent.");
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
    if (existing.actorUserId !== userId || existing.templateKey !== seed.key || existing.phone !== phone) throw new Error("Open a new controlled test preview.");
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

  // Before any reservation, verify the actual Meta category again through the
  // Twilio approval GET endpoint. A stale or unknown classification must not send.
  if (!input.confirmRecipient || !input.confirmSend) throw new Error("Confirm the recipient and controlled test before sending.");
  const snapshot = await prisma.whatsAppContentTemplate.findUnique({ where: { key: seed.key } });
  const blockedCategory = whatsAppCategoryBlockReason(seed.category, snapshot?.providerCategory, snapshot?.syncError);
  if (blockedCategory || snapshot?.status !== "approved" || !snapshot.providerSid) {
    return { willSend: false, status: "blocked", messageSid: null, workflowEnabled: false, message: blockedCategory || "The template is not approved." };
  }
  const live = await syncProviderTemplate({
    providerSid: snapshot.providerSid,
    accountSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
    authToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
  });
  const liveCategoryBlock = whatsAppCategoryBlockReason(seed.category, live.providerCategory, live.syncError);
  if (liveCategoryBlock || live.status !== "approved") {
    return { willSend: false, status: "blocked", messageSid: null, workflowEnabled: false, message: liveCategoryBlock || "Twilio has not confirmed current approval." };
  }

  // Reserve under Serializable isolation so racing requests cannot both pass the
  // prior-attempt and spend checks. A failed reservation must never call Twilio.
  const reservation = await prisma.$transaction(async (db) => {
    const [current, consent, spend, prior, paused] = await Promise.all([
      db.whatsAppContentTemplate.findUnique({ where: { key: seed.key } }),
      db.whatsAppContactState.findUnique({ where: { phone } }),
      monthlySpend(db),
      db.whatsAppControlledTest.findFirst({
        where: { templateKey: seed.key, phone },
        orderBy: { createdAt: "desc" },
      }),
      testSendingPaused(db),
    ]);
    if (!current || current.providerSid !== snapshot.providerSid || current.updatedAt.getTime() !== snapshot.updatedAt.getTime() || whatsAppCategoryBlockReason(seed.category, current.providerCategory, current.syncError)) return { blocked: "Template classification changed. Synchronize and prepare the test again." } as const;
    if (paused) return { blocked: "WhatsApp transmission is paused." } as const;
    if (prior && testNeedsReconciliation(prior.status)) return { blocked: "The previous test has unconfirmed delivery. Check its Twilio status before retrying." } as const;
    if (prior?.errorCode === "63049") return { blocked: "Meta blocked this Marketing template. Do not resend this test to the same number." } as const;
    const preview = controlledTestPreview(current?.body || seed.body, seed.samples);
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
    if (!gate.ok) return { blocked: gate.reason } as const;
    if (!preview || !current?.providerSid) return { blocked: "The sample preview is incomplete or contains a blocked value." } as const;
    const reserved = await db.whatsAppControlledTest.create({
      data: { idempotencyKey, templateKey: seed.key, phone, actorUserId: userId, preview: preview.preview.slice(0, 1000), status: "queued" },
    });
    return { reserved, providerSid: current.providerSid, preview } as const;
  }, { isolationLevel: "Serializable" }).catch(async (error: unknown) => {
    const raced = await prisma.whatsAppControlledTest.findUnique({ where: { idempotencyKey } });
    if (raced) {
      if (raced.actorUserId !== userId || raced.templateKey !== seed.key || raced.phone !== phone) return { blocked: "Open a new controlled test preview." } as const;
      return { duplicate: raced } as const;
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034") {
      return { blocked: "Another controlled test was being recorded. Nothing was sent by this request." } as const;
    }
    throw error;
  });
  if ("duplicate" in reservation && reservation.duplicate) {
    return { willSend: false, duplicate: true, status: reservation.duplicate.status, messageSid: reservation.duplicate.messageSid, workflowEnabled: false, message: "That controlled test was already submitted. A second copy was not sent." };
  }
  if ("blocked" in reservation && reservation.blocked) {
    return { willSend: false, duplicate: false, status: "blocked", messageSid: null, workflowEnabled: false, message: reservation.blocked };
  }
  if (!("reserved" in reservation) || !reservation.reserved) throw new Error("The controlled test could not be reserved. Nothing was sent.");
  const { reserved, providerSid, preview } = reservation;
  const from = whatsAppSenderPhone();
  if (!from) {
    await prisma.whatsAppControlledTest.update({ where: { id: reserved.id }, data: { status: "failed", errorCode: "sender_missing" } });
    return { willSend: false, duplicate: false, status: "failed", messageSid: null, workflowEnabled: false, message: "The WhatsApp sender is not configured." };
  }

  const posted = await (input.poster ?? postTwilioMessage)(phone, "", from, providerSid, preview.variables);
  const messageSid = posted.outcome === "accepted" ? posted.sid : null;
  const status = posted.outcome === "accepted" ? posted.status : posted.outcome === "ambiguous" ? "sending" : "failed";
  const errorCode = posted.outcome === "rejected" ? posted.errorCode : posted.outcome === "ambiguous" ? "provider_timeout" : null;
  const result = controlledTestResultFromDelivery(status);
  // Replace the reservation with a delivery log atomically, so spend is never
  // temporarily released between assigning the provider SID and logging it.
  await prisma.$transaction(async (db) => {
    await db.whatsAppControlledTest.update({
      where: { id: reserved.id }, data: { status, messageSid, errorCode },
    });
    await db.whatsAppConversation.upsert({
      where: { phone },
      create: { phone, status: "pending", lastMessageAt: new Date(), unreadCount: 0 },
      update: { lastMessageAt: new Date() },
    });
    await db.whatsAppMessage.create({
      data: { phone, direction: "out", bodyPreview: preview.preview.slice(0, 320), messageSid, status, errorCode },
    });
    const latest = await db.whatsAppControlledTest.findFirst({
      where: { templateKey: seed.key }, orderBy: { createdAt: "desc" }, select: { id: true },
    });
    if (latest?.id === reserved.id) {
      await db.whatsAppContentTemplate.update({
        where: { key: seed.key }, data: { testStatus: result, workflowEnabled: false, updatedBy: userId },
      });
    }
  }, { isolationLevel: "Serializable" });

  if (posted.outcome !== "accepted" || !messageSid) {
    return {
      willSend: false,
      duplicate: false,
      status,
      messageSid,
      workflowEnabled: false,
      message: posted.outcome === "ambiguous" ? "Twilio submission outcome is uncertain. Do not retry until reconciled." : errorCode ? `Twilio did not accept the controlled test (${errorCode}).` : "Twilio did not accept the controlled test.",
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
    const status = input.status.toLowerCase();
    if (!canAdvanceTestDelivery(row.status, status)) return;
    await prisma.$transaction(async (db) => {
      const updated = await db.whatsAppControlledTest.updateMany({
        where: { id: row.id, status: row.status },
        data: { status, errorCode: input.errorCode?.slice(0, 16) || (status === row.status || result === "failed" ? row.errorCode : null) },
      });
      if (!updated.count) return;
      const latest = await db.whatsAppControlledTest.findFirst({
        where: { templateKey: row.templateKey }, orderBy: { createdAt: "desc" }, select: { id: true },
      });
      if (latest?.id !== row.id) return;
      await db.whatsAppContentTemplate.update({
        where: { key: row.templateKey },
        data: { testStatus: result, workflowEnabled: false },
      });
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (!missingTable(error)) throw error;
  }
}


async function testSendingPaused(db: Prisma.TransactionClient) {
  const rows = await db.communicationSetting.findMany({
    where: { key: { in: ["smsPaused", "smsWhatsappDisabled"] } },
    select: { value: true },
  });
  return rows.some((row) => row.value === "true");
}

export async function listWhatsAppControlledTests(userId: string): Promise<WhatsAppTestDiagnostic[]> {
  await requireSeniorPastor(userId);
  const rows = await prisma.whatsAppControlledTest.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, templateKey: true, phone: true, status: true, messageSid: true,
      errorCode: true, createdAt: true, updatedAt: true,
      template: { select: { title: true, category: true, providerCategory: true, syncError: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id, templateKey: row.templateKey, title: row.template.title, category: row.template.category, providerCategory: row.template.providerCategory, categorySyncError: row.template.syncError,
    recipient: maskWhatsAppPhone(row.phone), status: row.status, messageSid: row.messageSid,
    errorCode: row.errorCode, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
  }));
}

/** A user-requested, read-only provider lookup. No sends, DB writes, or arbitrary SIDs. */
export async function lookupWhatsAppControlledTest(userId: string, id: string) {
  await requireSeniorPastor(userId);
  const row = await prisma.whatsAppControlledTest.findUnique({
    where: { id }, select: { phone: true, messageSid: true },
  });
  if (!row?.messageSid || !/^(SM|MM)[0-9a-f]{32}$/i.test(row.messageSid)) throw new Error("No provider reference is recorded for this test.");
  const account = process.env.TWILIO_ACCOUNT_SID ?? "";
  const token = process.env.TWILIO_AUTH_TOKEN ?? "";
  if (!/^AC[0-9a-f]{32}$/i.test(account) || !token) throw new Error("Twilio status lookup is not configured.");
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages/${row.messageSid}.json`, {
    method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Basic ${Buffer.from(`${account}:${token}`).toString("base64")}` },
  }).catch(() => null);
  if (!response?.ok) throw new Error("Twilio status could not be retrieved. No message was sent.");
  const diagnostic = parseProviderDiagnostic(await response.json().catch(() => null), row.messageSid, row.phone, new Date());
  if (!diagnostic) throw new Error("Twilio returned an unrecognized test record.");
  return diagnostic;
}
