import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { SMS_CONSENT_CAMPAIGN_SCOPE, SMS_CONSENT_DISCLOSURE_VERSION, smsConsentCoversKids } from "@/lib/sms-consent-copy";
import { composeOutboundSms } from "@/lib/communications/sms-compose";
import { parseProviderPriceUnits } from "@/lib/communications/spend";
import type { SmsProvider } from "@/lib/communications/dispatch";
import {
  classifySmsKeyword,
  mapTwilioMessageStatus,
  messagingIdentityMatches,
  nextDeliveryStatus,
  pastorTestSendingAuthorized,
  type SmsDeliveryStatus,
} from "@/lib/sms-policy";

export function normalizeUsPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return null;
}

/** Twilio signs the public webhook URL and sorted form parameters. */
export function verifyTwilioWebhook(url: string, params: Record<string, string>, signature: string): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const payload = url + Object.keys(params).sort().map(key => key + params[key]).join("");
  const expected = createHmac("sha1", token).update(payload).digest("base64");
  const left = Buffer.from(expected);
  const right = Buffer.from(signature);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function recordSmsConsent(
  phoneInput: string,
  source: string,
  disclosureVersion = SMS_CONSENT_DISCLOSURE_VERSION,
  subscriberName?: string | null,
) {
  const phone = normalizeUsPhone(phoneInput);
  if (!phone) throw new Error("Invalid US mobile number");
  const trimmedName = subscriberName?.trim().slice(0, 120) || null;

  await prisma.$transaction(async (tx) => {
    await tx.smsConsentEvent.create({
      data: {
        phone,
        eventType: "web_opt_in",
        source: `${source}|${SMS_CONSENT_CAMPAIGN_SCOPE}`,
        disclosureVersion,
        subscriberName: trimmedName,
      },
    });
    await tx.smsContactState.upsert({
      where: { phone },
      create: { phone, optedOut: false },
      update: { optedOut: false, optedOutAt: null },
    });
  });
}

/** Dedicated /sms-consent page — does not create guest records or follow-up tasks. */
export async function subscribeSmsFromPublicForm(input: {
  name: string;
  phone: string;
  consent: boolean;
  source?: string;
}) {
  if (input.consent !== true) {
    return {
      ok: true as const,
      declined: true,
      alreadySubscribed: false,
    };
  }
  const phone = normalizeUsPhone(input.phone);
  if (!phone) {
    return { ok: false as const, error: "Enter a valid US mobile phone number.", status: 400 };
  }
  const name = input.name.trim();
  if (name.length < 2) {
    return { ok: false as const, error: "Enter your name.", status: 400 };
  }

  const source = input.source?.trim() || "sms-consent-page";
  const existing = await prisma.smsConsentEvent.findFirst({
    where: { phone, eventType: "web_opt_in" },
    orderBy: { createdAt: "desc" },
  });
  const stopped = await prisma.smsConsentEvent.findFirst({
    where: { phone, eventType: "carrier_stop" },
    orderBy: { createdAt: "desc" },
  });
  if (
    existing &&
    (!stopped || existing.createdAt > stopped.createdAt) &&
    existing.disclosureVersion === SMS_CONSENT_DISCLOSURE_VERSION
  ) {
    return { ok: true as const, alreadySubscribed: true };
  }

  await recordSmsConsent(phone, source, SMS_CONSENT_DISCLOSURE_VERSION, name);
  return { ok: true as const, alreadySubscribed: false };
}

function uniqueConflict(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}

export async function recordSmsKeyword(phoneInput: string, keywordInput: string, meta?: { messageSid?: string; optOutType?: string | null }) {
  const phone = normalizeUsPhone(phoneInput);
  if (!phone) return "invalid" as const;
  const effect = classifySmsKeyword(keywordInput, meta?.optOutType);
  if (effect === "ignored") return "ignored" as const;
  const keyword = (meta?.optOutType || keywordInput).trim().split(/\s+/)[0]?.toUpperCase() || effect.toUpperCase();
  const dedupeKey = meta?.messageSid ? `inbound:${meta.messageSid}` : null;
  try {
    await prisma.$transaction(async (tx) => {
      if (dedupeKey) await tx.smsWebhookReceipt.create({ data: { dedupeKey } });
      if (effect === "stop") {
        await tx.smsContactState.upsert({
          where: { phone },
          create: { phone, optedOut: true, optedOutAt: new Date(), lastKeyword: keyword },
          update: { optedOut: true, optedOutAt: new Date(), lastKeyword: keyword },
        });
        await tx.smsDelivery.updateMany({ where: { phone, status: "queued" }, data: { status: "suppressed" } });
      } else if (effect === "start") {
        // Record the carrier keyword only. Do not clear STOP or create consent.
        await tx.smsContactState.upsert({
          where: { phone },
          create: { phone, optedOut: false, lastKeyword: keyword },
          update: { lastKeyword: keyword },
        });
      }
      await tx.smsConsentEvent.create({
        data: {
          phone,
          eventType: effect === "stop" ? "carrier_stop" : effect === "start" ? "carrier_start" : "carrier_help",
          source: "twilio_inbound",
        },
      });
    });
  } catch (error) {
    if (dedupeKey && uniqueConflict(error)) return "duplicate" as const;
    throw error;
  }
  return effect;
}

export async function recordSmsDeliveryStatus(params: {
  messageSid: string;
  messageStatus: string;
  errorCode?: string | null;
  accountSid?: string;
  messagingServiceSid?: string;
  price?: string | null;
}) {
  const expected = {
    accountSid: process.env.TWILIO_ACCOUNT_SID ?? "",
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID ?? "",
  };
  if (!messagingIdentityMatches(params, expected)) return "rejected" as const;
  const incoming = mapTwilioMessageStatus(params.messageStatus);
  if (!incoming || !params.messageSid) return "ignored" as const;
  const dedupeKey = `status:${params.messageSid}:${params.messageStatus.trim().toLowerCase()}`;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.smsWebhookReceipt.create({ data: { dedupeKey } });
      const row = await tx.smsDelivery.findUnique({ where: { messageSid: params.messageSid } });
      if (!row) return;
      const current = row.status as SmsDeliveryStatus;
      const status = nextDeliveryStatus(current, incoming);
      const priceUnits = parseProviderPriceUnits(params.price);
      if (status === current && !params.errorCode && (priceUnits === null || row.providerPriceUnits !== null)) return;
      const now = new Date();
      await tx.smsDelivery.update({
        where: { id: row.id },
        data: {
          status,
          errorCode: params.errorCode?.slice(0, 16) || row.errorCode,
          providerPriceUnits: priceUnits ?? row.providerPriceUnits,
          sentAt: status === "sent" || status === "delivered" ? row.sentAt ?? now : row.sentAt,
          deliveredAt: status === "delivered" ? row.deliveredAt ?? now : row.deliveredAt,
          failedAt: status === "failed" || status === "undelivered" ? row.failedAt ?? now : row.failedAt,
        },
      });
    });
  } catch (error) {
    if (uniqueConflict(error)) {
      const priceUnits = parseProviderPriceUnits(params.price);
      if (priceUnits !== null && params.messageSid) {
        await prisma.smsDelivery.updateMany({
          where: { messageSid: params.messageSid, providerPriceUnits: null },
          data: { providerPriceUnits: priceUnits },
        });
      }
      return "duplicate" as const;
    }
    throw error;
  }
  return "recorded" as const;
}

export function smsTransportConfigured() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_MESSAGING_SERVICE_SID && process.env.TWILIO_WEBHOOK_BASE_URL);
}

export function automaticSmsEnabled() {
  return process.env.SMS_SENDING_ENABLED === "true";
}

export function pastorSmsTestEnabled() {
  return pastorTestSendingAuthorized({
    SMS_SENDING_ENABLED: process.env.SMS_SENDING_ENABLED,
    SMS_PASTOR_TEST_SENDING: process.env.SMS_PASTOR_TEST_SENDING,
  });
}

async function documentedConsent(phone: string) {
  const state = await prisma.smsContactState.findUnique({ where: { phone } });
  if (state?.optedOut) return false;
  const consent = await prisma.smsConsentEvent.findFirst({ where: { phone, eventType: "web_opt_in" }, orderBy: { createdAt: "desc" } });
  if (!consent) return false;
  const lastStop = await prisma.smsConsentEvent.findFirst({ where: { phone, eventType: "carrier_stop" }, orderBy: { createdAt: "desc" } });
  if (lastStop && lastStop.createdAt >= consent.createdAt) return false;
  return true;
}

export async function canSendSms(phoneInput: string, purpose: "marketing" | "transactional") {
  const phone = normalizeUsPhone(phoneInput);
  if (!phone || !automaticSmsEnabled() || !process.env.TWILIO_MESSAGING_SERVICE_SID) return false;
  void purpose;
  return documentedConsent(phone);
}

/** Consent report. Kids coverage is read from the stored opt-in and is never added to an older record. */
export async function inspectSmsConsent(phoneInput: string) {
  const phone = normalizeUsPhone(phoneInput);
  if (!phone) return { phone: null, consented: false, optedOut: false, kidsConsented: false };
  const state = await prisma.smsContactState.findUnique({ where: { phone } });
  const consented = await documentedConsent(phone);
  const optedOut = Boolean(state?.optedOut);
  if (!consented || optedOut) return { phone, consented, optedOut, kidsConsented: false };
  const consent = await prisma.smsConsentEvent.findFirst({
    where: { phone, eventType: "web_opt_in" },
    orderBy: { createdAt: "desc" },
    select: { source: true, disclosureVersion: true },
  });
  return { phone, consented, optedOut, kidsConsented: smsConsentCoversKids(consent ?? {}) };
}

type TwilioPost =
  | { outcome: "accepted"; sid: string; status: "queued" | "sending" | "sent" | "delivered" | "undelivered" | "failed" }
  | { outcome: "rejected"; errorCode: string | null }
  | { outcome: "ambiguous" };

/** The only outbound Twilio request. Pastor tests and Communications Center both use it. */
export async function postTwilioMessage(
  to: string,
  body: string,
  whatsappFrom?: string,
  contentTemplateSid?: string,
  contentVariables?: Record<string, string> | null,
): Promise<TwilioPost> {
  if (!smsTransportConfigured()) return { outcome: "rejected", errorCode: null };
  const sid = process.env.TWILIO_ACCOUNT_SID ?? "";
  const token = process.env.TWILIO_AUTH_TOKEN ?? "";
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID ?? "";
  const base = (process.env.TWILIO_WEBHOOK_BASE_URL ?? "").replace(/\/$/, "");
  if (!sid || !token || !service || !base) return { outcome: "rejected", errorCode: null };
  const contentSid = /^HX[0-9a-f]{32}$/i.test(contentTemplateSid ?? "") ? contentTemplateSid : "";
  const fields = new URLSearchParams({
    To: whatsappFrom ? `whatsapp:${to}` : to,
    MessagingServiceSid: service,
    StatusCallback: `${base}/api/twilio/status`,
    StatusCallbackMethod: "POST",
  });
  if (contentSid) {
    fields.set("ContentSid", contentSid);
    if (contentVariables && Object.keys(contentVariables).length) fields.set("ContentVariables", JSON.stringify(contentVariables));
  } else fields.set("Body", body);
  if (whatsappFrom) fields.set("From", `whatsapp:${whatsappFrom}`);
  let payload: { sid?: string; status?: string; code?: number } | null = null;
  let ok = false;
  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: fields,
    });
    ok = response.ok;
    payload = await response.json().catch(() => null);
  } catch {
    return { outcome: "ambiguous" };
  }
  const rawSid = payload?.sid ?? "";
  const messageSid = rawSid.startsWith("SM") || rawSid.startsWith("MM") ? rawSid : null;
  if (!ok || !messageSid) return { outcome: "rejected", errorCode: payload?.code ? String(payload.code).slice(0, 16) : null };
  const mapped = mapTwilioMessageStatus(payload?.status ?? "") ?? "queued";
  return { outcome: "accepted", sid: messageSid, status: mapped === "suppressed" ? "failed" : mapped };
}

/** Reserves one delivery row, then uses the shared Twilio sender. A second call with the same key does not submit again. */
export function communicationsSmsProvider(): SmsProvider {
  return {
    async send(message) {
      if (!smsTransportConfigured()) return { failed: true, errorCode: null };
      const existing = await prisma.smsDelivery.findUnique({ where: { idempotencyKey: message.idempotencyKey } });
      if (existing?.messageSid) return { sid: existing.messageSid };
      if (existing && (existing.status === "failed" || existing.status === "undelivered" || existing.status === "suppressed")) {
        return { failed: true, errorCode: existing.errorCode };
      }
      const reserved = existing?.status === "reserving" && !existing.messageSid;
      if (existing && !reserved) return { ambiguous: true };
      if (!existing) {
        try {
          await prisma.smsDelivery.create({
            data: {
              idempotencyKey: message.idempotencyKey,
              phone: message.phone,
              purpose: message.purpose || "communication",
              bodyPreview: message.body.slice(0, 320),
              status: "queued",
              source: "communications",
            },
          });
        } catch (error) {
          if (uniqueConflict(error)) return { ambiguous: true };
          throw error;
        }
      } else {
        await prisma.smsDelivery.update({ where: { idempotencyKey: message.idempotencyKey }, data: { status: "queued" } });
      }
      const posted = await postTwilioMessage(message.phone, message.body);
      if (posted.outcome === "ambiguous") {
        await prisma.smsDelivery.update({ where: { idempotencyKey: message.idempotencyKey }, data: { status: "sending" } });
        return { ambiguous: true };
      }
      if (posted.outcome === "rejected") {
        await prisma.smsDelivery.update({
          where: { idempotencyKey: message.idempotencyKey },
          data: { status: "failed", errorCode: posted.errorCode, failedAt: new Date() },
        });
        return { failed: true, errorCode: posted.errorCode };
      }
      await prisma.smsDelivery.update({
        where: { idempotencyKey: message.idempotencyKey },
        data: {
          messageSid: posted.sid,
          status: posted.status,
          sentAt: posted.status === "sent" || posted.status === "delivered" ? new Date() : null,
        },
      });
      return { sid: posted.sid };
    },
  };
}

/**
 * One Senior Pastor test message. This does not use the automatic-sending flag.
 * Finance, Covenant, and ministry jobs stay on canSendSms, which remains false while that flag is off.
 */
export async function sendPastorTestSms(input: { phone: string; purpose: string; body: string; idempotencyKey: string; confirmResend?: boolean }) {
  if (!pastorSmsTestEnabled()) {
    return { sent: false as const, status: "blocked" as const, messageSid: null, errorCode: null, error: "Test sending is not authorized. Automatic SMS remains disabled.", duplicate: false };
  }
  const key = input.idempotencyKey.trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) {
    return { sent: false as const, status: "refused" as const, messageSid: null, errorCode: null, error: "Preview the message again before sending.", duplicate: false };
  }
  const consent = await inspectSmsConsent(input.phone);
  if (!consent.phone || !consent.consented || consent.optedOut) {
    return { sent: false as const, status: "refused" as const, messageSid: null, errorCode: null, error: "Documented SMS consent is required, and an opted-out number cannot be texted.", duplicate: false };
  }
  const composed = composeOutboundSms(input.body);
  const body = composed.body;
  if (body.length > 1600) {
    return { sent: false as const, status: "refused" as const, messageSid: null, errorCode: null, error: "The test message is too long.", duplicate: false };
  }
  const existing = await prisma.smsDelivery.findUnique({ where: { idempotencyKey: key } });
  if (existing) {
    return { sent: Boolean(existing.messageSid) && existing.status !== "failed", status: existing.status, messageSid: existing.messageSid, errorCode: existing.errorCode, error: null, duplicate: true };
  }
  const prior = await prisma.smsDelivery.findFirst({
    where: { phone: consent.phone, bodyPreview: body.slice(0, 320), source: "pastor_test", status: { in: ["queued", "sending", "sent", "delivered"] } },
    orderBy: { queuedAt: "desc" },
  });
  if (prior && input.confirmResend !== true) {
    return { sent: false as const, status: "refused" as const, messageSid: prior.messageSid, errorCode: null, error: "This message was already sent to this number. Confirm an intentional resend.", duplicate: false };
  }
  if (!smsTransportConfigured()) {
    return { sent: false as const, status: "refused" as const, messageSid: null, errorCode: null, error: "Twilio is not fully configured for this test.", duplicate: false };
  }
  let reservedId = "";
  try {
    const reserved = await prisma.smsDelivery.create({
      data: {
        idempotencyKey: key,
        phone: consent.phone,
        purpose: input.purpose.slice(0, 40),
        bodyPreview: body.slice(0, 320),
        status: "queued",
        source: "pastor_test",
      },
    });
    reservedId = reserved.id;
  } catch (error) {
    if (!uniqueConflict(error)) throw error;
    const raced = await prisma.smsDelivery.findUnique({ where: { idempotencyKey: key } });
    return { sent: Boolean(raced?.messageSid) && raced?.status !== "failed", status: raced?.status ?? "queued", messageSid: raced?.messageSid ?? null, errorCode: raced?.errorCode ?? null, error: null, duplicate: true };
  }
  const posted = await postTwilioMessage(consent.phone, body);
  const messageSid = posted.outcome === "accepted" ? posted.sid : null;
  const status = posted.outcome === "accepted" ? posted.status : "failed";
  const errorCode = posted.outcome === "rejected" ? posted.errorCode : null;
  await prisma.smsDelivery.update({
    where: { id: reservedId },
    data: {
      messageSid,
      status,
      errorCode,
      sentAt: status === "sent" || status === "delivered" ? new Date() : null,
      failedAt: status === "failed" || status === "undelivered" ? new Date() : null,
    },
  });
  if (posted.outcome !== "accepted" || !messageSid) {
    return { sent: false as const, status: "failed" as const, messageSid, errorCode, error: errorCode ? `Twilio did not accept the message (${errorCode}).` : "Twilio did not accept the message.", duplicate: false };
  }
  return { sent: true as const, status, messageSid, errorCode: null, error: null, duplicate: false };
}

/** No outbound transport is enabled here; the sending pipeline must be separately reviewed. */
export function safeKidsSmsBody(kind: "checkin" | "checkout" | "contact") {
  if (kind === "checkin") return "Shanah Kids: Your child's check-in is confirmed. Contact the Kids Ministry desk for your private pickup instructions. Reply STOP to opt out or HELP for help.";
  if (kind === "checkout") return "Shanah Kids: Your child's checkout has been completed. For questions, contact the Kids Ministry desk. Reply STOP to opt out or HELP for help.";
  return "Shanah Kids: Please contact the Kids Ministry desk regarding your child. Reply STOP to opt out or HELP for help.";
}
