import { previewTemplate } from "@/lib/communications/template-catalog";
import { templateContentVariables } from "@/lib/communications/whatsapp-template-send";
import { whatsAppSpendDecision } from "@/lib/communications/whatsapp-policy";

const IDEMPOTENCY = /^[A-Za-z0-9_-]{8,80}$/;
const CONTENT_SID = /^HX[0-9a-f]{32}$/i;

export type ControlledTestRecipient = {
  phone: string;
  last4: string;
  consented: boolean;
  optedOut: boolean;
};

export function maskWhatsAppPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 4 ? `ending ${digits.slice(-4)}` : "ending unknown";
}

export function controlledTestIdempotencyKey(value: string) {
  const key = value.trim();
  return IDEMPOTENCY.test(key) ? key : null;
}

export function controlledTestPreview(body: string, samples: Record<string, string>) {
  const variables = templateContentVariables(body, samples);
  if (!variables) return null;
  return {
    variables,
    preview: previewTemplate(body, variables),
  };
}

export function controlledTestResultFromDelivery(status: string): "passed" | "failed" | "pending" {
  const value = status.toLowerCase();
  if (value === "delivered" || value === "read") return "passed";
  if (value === "failed" || value === "undelivered") return "failed";
  return "pending";
}

export function whatsAppControlledTestGate(input: {
  seniorPastor: boolean;
  templateStatus: string;
  providerSid: string | null;
  consented: boolean;
  optedOut: boolean;
  recipientAuthorized: boolean;
  confirmSend: boolean;
  senderConfigured: boolean;
  samplesValid: boolean;
  spendAllowed: boolean;
  duplicate: boolean;
  confirmResend: boolean;
}): { ok: true } | { ok: false; reason: string } {
  if (!input.seniorPastor) return { ok: false, reason: "Only the Senior Pastor can authorize a controlled WhatsApp test." };
  if (input.templateStatus !== "approved" || !input.providerSid || !CONTENT_SID.test(input.providerSid)) {
    return { ok: false, reason: "A controlled test can use only a provider-approved WhatsApp template." };
  }
  if (!input.recipientAuthorized) return { ok: false, reason: "Confirm the one authorized test recipient before sending." };
  if (input.optedOut) return { ok: false, reason: "That number opted out of WhatsApp. Nothing was sent." };
  if (!input.consented) return { ok: false, reason: "WhatsApp consent is required. SMS consent does not authorize this test." };
  if (!input.samplesValid) return { ok: false, reason: "The sample preview is incomplete or contains a blocked value." };
  if (!input.senderConfigured) return { ok: false, reason: "The WhatsApp sender is not configured." };
  if (!input.spendAllowed) return { ok: false, reason: "This test would exceed the monthly WhatsApp limit." };
  if (input.duplicate && !input.confirmResend) {
    return { ok: false, reason: "This template was already tested with this recipient. Confirm an intentional resend." };
  }
  if (!input.confirmSend) return { ok: false, reason: "Confirm this one controlled test before sending." };
  return { ok: true };
}

export function controlledTestSpend(input: { limitCents: number; spentCents: number; nextCents: number }) {
  const decision = whatsAppSpendDecision(input);
  if (decision.allowed) return decision;
  return { allowed: false, reason: "This test would exceed the monthly WhatsApp limit." };
}
