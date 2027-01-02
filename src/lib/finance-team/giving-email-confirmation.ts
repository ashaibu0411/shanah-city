import { FINANCE_EMAIL_START, denverDay, emailMonthRange, type PaymentNotice } from "./giving-email";
import { normalizePaymentMethod, normalizePaymentReference, normalizeGiverName, nearbyNoticeDays, giverNameRank, type GiverMatch, type GiverOption, type LedgerClue } from "./giving-email-matching";
import type { ContributionDraft } from "./entry";
import type { FinanceAction } from "./roles";

export const EMAIL_CONFIRM_ACTIONS = ["reconcile_view", "reconcile_preview", "read", "reconcile_approve", "record", "verify"] as const satisfies readonly FinanceAction[];
export function canConfirmEmailGift(allows: (action: FinanceAction) => boolean) {
  return EMAIL_CONFIRM_ACTIONS.every(allows);
}
export function automaticGiver(match: GiverMatch): GiverOption | null {
  const candidate = match.suggestions[0];
  return match.status === "likely" && !match.more && match.suggestions.length === 1 && candidate?.kind === "member" && match.duplicate.status !== "reference_found" ? candidate : null;
}
export function emailReceiptKey(notice: Pick<PaymentNotice, "method" | "reference">) {
  return "finance-email:" + notice.method + ":" + normalizePaymentReference(notice.reference);
}
export type EmailConfirmation = {
  month: string; notice: PaymentNotice; giverId: string; giverName: string;
  givenOn: string; fundKey: string; paymentConfirmed: true; identityConfirmed: true;
};
export class EmailConfirmationError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}
function text(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= max && value === value.trim() && !/[\x00-\x1f\x7f]/.test(value);
}
function day(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T12:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
export function parseEmailConfirmation(value: unknown, now = new Date()): EmailConfirmation {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new EmailConfirmationError("Invalid confirmation.");
  const body = value as Record<string, unknown>;
  const n = body.notice;
  if (!n || typeof n !== "object" || Array.isArray(n)) throw new EmailConfirmationError("Scan Outlook before confirming a receipt.");
  const notice = n as Record<string, unknown>;
  const validReference = notice.method === "zelle" ? /^[0-9]{6,30}$/ : /^D-[A-Z0-9]{6,30}$/;
  if ((notice.method !== "zelle" && notice.method !== "cashapp") || typeof notice.reference !== "string" || !validReference.test(notice.reference)
    || !text(notice.donorName, 100) || typeof notice.amountCents !== "number" || !Number.isSafeInteger(notice.amountCents) || notice.amountCents <= 0 || notice.amountCents > 100_000_000
    || !day(notice.noticeDate) || notice.noticeDate < FINANCE_EMAIL_START || notice.noticeDate > denverDay(now)
    || !(notice.feeCents === null || (typeof notice.feeCents === "number" && Number.isInteger(notice.feeCents) && notice.feeCents >= 0 && notice.feeCents <= notice.amountCents))
    || !(notice.suggestedFund === null || ["offering", "tithe", "seed", "building fund"].includes(String(notice.suggestedFund))) || notice.reportedStatus !== (notice.method === "zelle" ? "Deposited" : "Complete")) throw new EmailConfirmationError("Invalid payment notice. Rescan Outlook.");
  if (typeof body.month !== "string" || !emailMonthRange(body.month, now) || !day(body.givenOn) || body.givenOn < FINANCE_EMAIL_START || body.givenOn > denverDay(now)
    || !text(body.fundKey, 42) || !/^[a-z][a-z0-9_]*$/.test(body.fundKey)
    || !text(body.giverId, 250) || !/^(?:member:.+|guest:.+|non-app)$/.test(body.giverId) || !text(body.giverName, 160)
    || body.paymentConfirmed !== true || body.identityConfirmed !== true) throw new EmailConfirmationError("Confirm the payment, giver, actual date and fund.");
  return { month: body.month, notice: notice as PaymentNotice, giverId: body.giverId, giverName: body.giverName, givenOn: body.givenOn, fundKey: body.fundKey, paymentConfirmed: true, identityConfirmed: true };
}
export function freshReceipt(input: EmailConfirmation, scan: { candidates: PaymentNotice[]; incomplete: boolean }) {
  // A bounded or conflicting mailbox scan is insufficient to authorize posting.
  if (scan.incomplete) throw new EmailConfirmationError("The mailbox scan is incomplete. Use Finance Activity to review this payment manually.", 409);
  const candidates = scan.candidates.filter(n => emailReceiptKey(n) === emailReceiptKey(input.notice));
  const receipt = candidates[0];
  if (candidates.length !== 1 || !receipt || (Object.keys(receipt) as Array<keyof PaymentNotice>).some(k => receipt[k] !== input.notice[k])) {
    throw new EmailConfirmationError("The payment notice changed or is unavailable. Rescan Outlook.", 409);
  }
  return receipt;
}
type ConfirmedIdentity = { id: string; kind: "member" | "guest"; name: string; email?: string | null; phone?: string | null };
export function confirmedEmailDraft(input: EmailConfirmation, receipt: PaymentNotice, match: GiverMatch, identity: ConfirmedIdentity | null): ContributionDraft {
  if (match.duplicate.status !== "no_reference_match") throw new EmailConfirmationError("An existing or possible duplicate payment was found. Review Finance Activity before recording.", 409);
  if (input.giverId === "non-app") {
    if (match.status !== "unmatched" || identity || normalizeGiverName(input.giverName) !== normalizeGiverName(receipt.donorName)) {
      throw new EmailConfirmationError("Review the existing giver matches before recording as a non-app donor.", 409);
    }
  } else if (!identity || identity.id !== input.giverId || normalizeGiverName(identity.name) !== normalizeGiverName(input.giverName)) {
    throw new EmailConfirmationError("The selected giver has changed or is unavailable. Rescan and review.", 409);
  }
  const member = identity?.kind === "member";
  return {
    idempotencyKey: emailReceiptKey(receipt), donorKind: member ? "member" : "non_app",
    userId: member ? identity.id.slice("member:".length) : null,
    donorName: identity?.name ?? receipt.donorName,
    donorEmail: identity?.email ?? null, donorPhone: identity?.phone ?? null,
    amountCents: receipt.amountCents, method: receipt.method, reference: receipt.reference,
    givenOn: input.givenOn, allocations: [{ fundKey: input.fundKey, amountCents: receipt.amountCents }],
    acknowledgmentPreference: member ? "in_app" : "none",
    notes: "Finance-confirmed Outlook payment notice; provider reference " + receipt.reference + ".",
  };
}
export function emailGiftHasDuplicate(receipt: PaymentNotice, draft: ContributionDraft, rows: LedgerClue[]) {
  const days = new Set([...nearbyNoticeDays(receipt.noticeDate), ...nearbyNoticeDays(draft.givenOn)]);
  return rows.some(row => normalizePaymentMethod(row.method) === receipt.method && (
    normalizePaymentReference(row.reference) === normalizePaymentReference(receipt.reference) ||
    (row.amountCents === draft.amountCents && days.has(row.givenOn) &&
      (Boolean(draft.userId && row.userId === draft.userId) || giverNameRank(receipt.donorName, row.donorName) !== null || giverNameRank(draft.donorName, row.donorName) !== null))
  ));
}
