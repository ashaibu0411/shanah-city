import type { AnedotWebhookEnvelope } from "@/lib/anedot-payload";

export type PendingAnedotSettlement = {
  anedotDonationId: string;
  settlementAt: Date | null;
  resourceId: string | null;
  requestId: string | null;
  appliedAt: Date | null;
};

/**
 * A settlement with no usable amount cannot post a gift.
 * Hold it when the contribution is not posted yet. A posted gift continues through the normal ledger.
 */
export function holdAnedotSettlement(input: {
  eventType: string;
  webhookGross: number | null;
  ledgerGross: number | null;
  givingRecordId: string | null;
}): boolean {
  if (input.eventType !== "donation_settled") return false;
  if (input.givingRecordId) return false;
  if (input.webhookGross != null && input.webhookGross > 0) return false;
  if (input.ledgerGross != null && input.ledgerGross > 0) return false;
  return true;
}

export function parseAnedotSettlementDate(value: string | null | undefined): Date | null {
  if (!value?.trim()) return null;
  const trimmed = value.trim();
  const direct = Date.parse(trimmed);
  if (!Number.isNaN(direct)) return new Date(direct);
  const normalized = trimmed
    .replace(/\s+UTC$/i, "Z")
    .replace(/^([A-Za-z]+ \d{1,2}, \d{4}),\s+/, "$1 ");
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}

function numericResource(value: unknown): string | null {
  const text = typeof value === "number" && Number.isFinite(value)
    ? String(Math.trunc(value))
    : typeof value === "string"
      ? value.trim()
      : "";
  return /^\d{3,}$/.test(text) ? text : null;
}

export function anedotSettlementResourceId(envelope: AnedotWebhookEnvelope): string | null {
  const root = envelope as Record<string, unknown>;
  const payload = envelope.payload && typeof envelope.payload === "object" ? envelope.payload : {};
  const donation = payload.donation && typeof payload.donation === "object"
    ? (payload.donation as Record<string, unknown>)
    : {};
  const candidates = [root.resource_id, root.id, payload.resource_id, payload.id, donation.resource_id];
  for (const candidate of candidates) {
    const resource = numericResource(candidate);
    if (resource) return resource;
  }
  return null;
}

export function anedotSettlementAt(envelope: AnedotWebhookEnvelope): Date | null {
  const payload = envelope.payload && typeof envelope.payload === "object" ? envelope.payload : {};
  const donation = payload.donation && typeof payload.donation === "object"
    ? (payload.donation as Record<string, unknown>)
    : {};
  const candidates = [donation.settlement_date, payload.settlement_date, payload.settled_at];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const parsed = parseAnedotSettlementDate(candidate);
    if (parsed) return parsed;
  }
  return null;
}

/** The first stored settlement date and donation id stay in place when Anedot retries. */
export function mergePendingAnedotSettlement(
  existing: PendingAnedotSettlement | null,
  incoming: PendingAnedotSettlement,
): PendingAnedotSettlement {
  if (!existing) return { ...incoming, appliedAt: null };
  return {
    anedotDonationId: existing.anedotDonationId,
    settlementAt: existing.settlementAt ?? incoming.settlementAt,
    resourceId: existing.resourceId ?? incoming.resourceId,
    requestId: existing.requestId ?? incoming.requestId,
    appliedAt: existing.appliedAt,
  };
}

export function settlementDateForLedger(eventDate: Date | null, pending: PendingAnedotSettlement | null): Date | null {
  return eventDate ?? pending?.settlementAt ?? null;
}

/** Mark the stored settlement applied only after a giving record exists. A second call does not move the timestamp. */
export function markPendingSettlementApplied(
  pending: PendingAnedotSettlement | null,
  givingRecordId: string | null,
  now: Date,
): PendingAnedotSettlement | null {
  if (!pending || !givingRecordId || pending.appliedAt) return pending;
  return { ...pending, appliedAt: now };
}

export function anedotClassificationChoice(fund: string): "offering" | "tithe" | null {
  if (fund === "offering" || fund === "tithe") return fund;
  return null;
}

export async function queueHeldAnedotSettlement(steps: {
  reserve: () => Promise<{ duplicate: boolean }>;
  save: () => Promise<void>;
  finalize: (outcome: string) => Promise<void>;
}): Promise<{ status: 200; outcome: "duplicate_request" | "settlement_queued" }> {
  const reserved = await steps.reserve();
  if (reserved.duplicate) return { status: 200, outcome: "duplicate_request" };
  await steps.save();
  await steps.finalize("settlement_queued");
  return { status: 200, outcome: "settlement_queued" };
}
