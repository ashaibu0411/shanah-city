import { prisma } from "@/lib/db";
import { normalizeUsPhone, postTwilioMessage } from "@/lib/sms-server";

const FORBIDDEN_VARIABLE = /pickup code|medical|diagnos|allerg/i;

export type TemplateDeliveryStatus = "pending" | "accepted" | "delivered" | "failed" | "skipped";

export function whatsAppTemplateSendGate(input: {
  consented: boolean;
  optedOut: boolean;
  templateStatus: string;
  providerSid: string | null;
  workflowEnabled: boolean;
  testPassed: boolean;
  senderConfigured: boolean;
  duplicate: boolean;
}): { ok: true; providerSid: string } | { ok: false; reason: string } {
  if (input.optedOut) return { ok: false, reason: "opted_out" };
  if (!input.consented) return { ok: false, reason: "missing_consent" };
  if (input.templateStatus !== "approved" || !input.providerSid || !/^HX[0-9a-f]{32}$/i.test(input.providerSid)) {
    return { ok: false, reason: "template_not_approved" };
  }
  if (!input.workflowEnabled) return { ok: false, reason: "workflow_disabled" };
  if (!input.testPassed) return { ok: false, reason: "test_not_completed" };
  if (!input.senderConfigured) return { ok: false, reason: "sender_missing" };
  if (input.duplicate) return { ok: false, reason: "duplicate" };
  return { ok: true, providerSid: input.providerSid };
}

/** Placeholders are filled from approved values. A pickup code or medical note is never accepted. */
export function templateContentVariables(body: string, values: Record<string, string>) {
  const variables: Record<string, string> = {};
  for (const match of body.matchAll(/\{\{(\d+)\}\}/g)) {
    const key = match[1];
    const value = values[key]?.trim() ?? "";
    if (!value || FORBIDDEN_VARIABLE.test(value)) return null;
    variables[key] = value.slice(0, 500);
  }
  return variables;
}

export function mapTemplateDeliveryStatus(twilioStatus: string): TemplateDeliveryStatus {
  if (twilioStatus === "delivered" || twilioStatus === "read") return "delivered";
  if (twilioStatus === "sent") return "accepted";
  if (twilioStatus === "failed" || twilioStatus === "undelivered") return "failed";
  return "pending";
}

export function whatsAppSenderPhone() {
  return normalizeUsPhone((process.env.TWILIO_WHATSAPP_SENDER ?? "").replace(/^whatsapp:/i, ""));
}

type TemplatePoster = typeof postTwilioMessage;

export async function sendApprovedWhatsAppTemplate(input: {
  phone: string;
  body: string;
  variables: Record<string, string>;
  consented: boolean;
  optedOut: boolean;
  templateStatus: string;
  providerSid: string | null;
  workflowEnabled: boolean;
  testPassed: boolean;
  duplicate?: boolean;
  poster?: TemplatePoster;
}) {
  const gate = whatsAppTemplateSendGate({
    consented: input.consented,
    optedOut: input.optedOut,
    templateStatus: input.templateStatus,
    providerSid: input.providerSid,
    workflowEnabled: input.workflowEnabled,
    testPassed: input.testPassed,
    senderConfigured: Boolean(whatsAppSenderPhone()),
    duplicate: input.duplicate === true,
  });
  if (!gate.ok) return { willSend: false, status: "skipped" as const, reason: gate.reason, messageSid: null };
  const variables = templateContentVariables(input.body, input.variables);
  if (!variables) return { willSend: false, status: "skipped" as const, reason: "template_variables_invalid", messageSid: null };
  const from = whatsAppSenderPhone();
  if (!from) return { willSend: false, status: "skipped" as const, reason: "sender_missing", messageSid: null };
  const posted = await (input.poster ?? postTwilioMessage)(input.phone, "", from, gate.providerSid, Object.keys(variables).length ? variables : null);
  if (posted.outcome === "rejected") {
    return { willSend: false, status: "failed" as const, reason: posted.errorCode ?? "provider_rejected", messageSid: null };
  }
  if (posted.outcome === "ambiguous") {
    return { willSend: false, status: "pending" as const, reason: "provider_timeout", messageSid: null };
  }
  const status = mapTemplateDeliveryStatus(posted.status);
  const preview = input.body.replace(/\{\{(\d+)\}\}/g, (_, key: string) => variables[key] ?? "").slice(0, 320);
  await prisma.whatsAppConversation.upsert({
    where: { phone: input.phone },
    create: { phone: input.phone, status: "pending", lastMessageAt: new Date(), unreadCount: 0 },
    update: { lastMessageAt: new Date() },
  }).catch(() => null);
  await prisma.whatsAppMessage.create({
    data: {
      phone: input.phone,
      direction: "out",
      bodyPreview: preview,
      messageSid: posted.sid,
      status: posted.status,
    },
  }).catch(() => null);
  return { willSend: true, status, reason: null, messageSid: posted.sid };
}
