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

const WHATSAPP_STOP = new Set(["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"]);

/** STOP suppresses WhatsApp only. START and HELP never restore consent and never touch SMS consent. */
export function whatsAppKeyword(body: string): "stop" | "start" | "help" | null {
  const word = body.trim().toUpperCase();
  if (WHATSAPP_STOP.has(word)) return "stop";
  if (word === "START" || word === "UNSTOP") return "start";
  if (word === "HELP" || word === "INFO") return "help";
  return null;
}

export function whatsAppKeywordGrantsConsent(keyword: ReturnType<typeof whatsAppKeyword>) {
  void keyword;
  return false;
}

function usDigits(value: string) {
  const raw = value.replace(/\D/g, "");
  if (raw.length === 11 && raw.startsWith("1")) return raw.slice(1);
  if (raw.length === 10) return raw;
  return "";
}

export function memberNameForPhone(phone: string, people: { name: string; displayName?: string | null; phone: string | null }[]) {
  const target = usDigits(phone);
  if (!target) return null;
  const person = people.find((row) => usDigits(row.phone ?? "") === target);
  const name = (person?.displayName || person?.name || "").trim();
  return name || null;
}

/** Separate from the SMS budget. A missing saved limit uses the same $25 ceiling. */
export function whatsAppSpendDecision(input: { limitCents: number; spentCents: number; nextCents: number }) {
  const limit = input.limitCents > 0 ? input.limitCents : 0;
  const projected = Math.max(0, input.spentCents) + Math.max(0, input.nextCents);
  const allowed = limit > 0 && projected <= limit;
  return {
    allowed,
    reason: allowed ? null : "This reply would exceed the monthly WhatsApp limit.",
  };
}

export function whatsAppRecentDuplicate(input: { body: string; recentBody: string | null; recentAt: Date | null; now?: Date; windowMs?: number }) {
  if (!input.recentBody || !input.recentAt) return false;
  if (input.recentBody.trim() !== input.body.trim()) return false;
  const now = input.now ?? new Date();
  return now.getTime() - input.recentAt.getTime() < (input.windowMs ?? 120_000);
}
