/** WhatsApp consent, the 24-hour service window, and templates. SMS consent never satisfies this. */

export const WHATSAPP_WINDOW_MS = 24 * 60 * 60 * 1000;

export type WhatsAppConversationStatus = "open" | "pending" | "resolved";

export function whatsAppWindowOpen(lastInboundAt: Date | string | null, now = new Date()) {
  if (!lastInboundAt) return false;
  const inbound = new Date(lastInboundAt).getTime();
  if (!Number.isFinite(inbound)) return false;
  return now.getTime() - inbound <= WHATSAPP_WINDOW_MS;
}

export function contactInitials(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const letters = parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
  return letters || "?";
}

export function whatsAppTemplates(raw: string | undefined) {
  return (raw ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => /^HX[0-9a-f]{32}$/i.test(item));
}

export function whatsAppReplyDecision(input: {
  repliesEnabled: boolean;
  senderConfigured: boolean;
  paused: boolean;
  whatsAppOptedIn: boolean;
  whatsAppOptedOut: boolean;
  lastInboundAt: Date | string | null;
  now?: Date;
  templateSid?: string | null;
  approvedTemplateSids: string[];
}) {
  if (!input.repliesEnabled) {
    return { ok: false, mode: "blocked" as const, reason: "WhatsApp replies stay off until the production sender and approved templates are confirmed. SMS consent does not authorize a WhatsApp message." };
  }
  if (input.paused) return { ok: false, mode: "blocked" as const, reason: "WhatsApp replies are paused." };
  if (!input.senderConfigured) return { ok: false, mode: "blocked" as const, reason: "The WhatsApp sender is not configured on the church number." };
  if (input.whatsAppOptedOut || !input.whatsAppOptedIn) {
    return { ok: false, mode: "blocked" as const, reason: "WhatsApp consent is required. SMS consent does not authorize a WhatsApp message." };
  }
  const now = input.now ?? new Date();
  const windowOpen = whatsAppWindowOpen(input.lastInboundAt, now);
  const templateSid = input.templateSid?.trim() || "";
  if (windowOpen && !templateSid) return { ok: true, mode: "session" as const, reason: null };
  if (templateSid && input.approvedTemplateSids.includes(templateSid)) {
    return { ok: true, mode: "template" as const, reason: null };
  }
  if (!windowOpen) {
    return { ok: false, mode: "blocked" as const, reason: "The 24-hour WhatsApp service window is closed. An approved template is required." };
  }
  return { ok: false, mode: "blocked" as const, reason: "That WhatsApp template is not on the approved list." };
}
