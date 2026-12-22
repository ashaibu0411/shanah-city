import { normalizeProcessorAmounts } from "@/lib/finance-team/history";

export const MINIMUM_COMMITMENT_CENTS = 25000;
export const MAXIMUM_COMMITMENT_CENTS = 10_000_000;
// Retained for legacy settings and read-only previews; enrollment requires an explicit amount.
export const DEFAULT_COMMITMENT_CENTS = MINIMUM_COMMITMENT_CENTS;
export const COMMITMENT_AMOUNT_ERROR = "Enter a monthly commitment of at least $250 (up to $100,000).";

export function isValidCovenantCommitmentCents(cents: number): boolean {
  return Number.isInteger(cents) && cents >= MINIMUM_COMMITMENT_CENTS && cents <= MAXIMUM_COMMITMENT_CENTS;
}

export function parseCovenantCommitmentCents(value: string): number | null {
  const amount = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return null;
  const cents = Math.round(Number(amount) * 100);
  return isValidCovenantCommitmentCents(cents) ? cents : null;
}
export const COVENANT_GROUP_ID = "group-covenant-partners";
export const TITHE_FUNDS = new Set(["tithe", "tithes"]);
/** Historical Covenant Seed gifts stay stored as covenant_seed and can fulfill an existing partnership once. */
const COVENANT_FULFILLMENT_FUNDS = new Set(["tithe", "tithes", "covenant_seed"]);

export type PartnershipStatus = "active" | "paused" | "ended";
export type AllocationStatus = "applied" | "review" | "void";
export type ReminderKind =
  | "month_open"
  | "gentle"
  | "personalized"
  | "month_end"
  | "preferred"
  | "team_followup"
  | "quarterly"
  | "annual"
  | "anniversary"
  | "welcome"
  | "fulfilled"
  | "partial";

export type CommitmentRow = { amountCents: number; effectiveOn: string };
export type AllocationRow = { periodKey: string; amountCents: number; status: AllocationStatus };

const REMINDER_KINDS = new Set<ReminderKind>(["gentle", "personalized", "month_end", "preferred"]);
const ENCOURAGEMENT_KINDS = new Set<ReminderKind>(["month_open", "quarterly", "annual", "anniversary"]);

export function isTitheFund(fund: string) {
  return TITHE_FUNDS.has(fund.trim().toLowerCase());
}

export function isCovenantFulfillmentFund(fund: string) {
  return COVENANT_FULFILLMENT_FUNDS.has(fund.trim().toLowerCase());
}

export function periodKeyFromDate(isoDate: string) {
  return isoDate.slice(0, 7);
}

export function monthBounds(periodKey: string) {
  const [year, month] = periodKey.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${periodKey}-01`, end: `${periodKey}-${String(last).padStart(2, "0")}`, last };
}

export function shiftPeriod(periodKey: string, delta: number) {
  const [year, month] = periodKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function denverClock(reference = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(reference);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const hour = Number(read("hour"));
  const isoDate = `${read("year")}-${read("month")}-${read("day")}`;
  return {
    isoDate,
    periodKey: isoDate.slice(0, 7),
    day: Number(read("day")),
    month: Number(read("month")),
    year: Number(read("year")),
    hour: hour === 24 ? 0 : hour,
  };
}

export function monthLabel(periodKey: string) {
  const [year, month] = periodKey.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function firstName(name: string) {
  const token = name.trim().split(/\s+/)[0];
  return token || "Friend";
}

export function commitmentOn(rows: CommitmentRow[], isoDate: string) {
  const eligible = rows.filter((row) => row.effectiveOn <= isoDate).sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn));
  return eligible.at(-1)?.amountCents ?? 0;
}

export function receivedCents(rows: AllocationRow[], periodKey: string) {
  return rows.reduce((sum, row) => (row.periodKey === periodKey && row.status === "applied" ? sum + row.amountCents : sum), 0);
}

export function fulfillmentOf(received: number, commitment: number, status: PartnershipStatus) {
  if (status === "paused") return "paused" as const;
  if (status === "ended") return "ended" as const;
  if (commitment > 0 && received > commitment) return "exceeded" as const;
  if (commitment > 0 && received >= commitment) return "fulfilled" as const;
  if (received > 0) return "partial" as const;
  return "pending" as const;
}

export function commitmentLabel(input: {
  status: PartnershipStatus;
  received: number;
  commitment: number;
  started: boolean;
  monthClosed: boolean;
}) {
  if (input.status === "paused") return "Paused";
  if (input.status === "ended") return "Ended";
  if (!input.started) return "Not started";
  if (input.commitment > 0 && input.received > input.commitment) return "Exceeded commitment";
  if (input.commitment > 0 && input.received >= input.commitment) return "Fulfilled";
  if (input.monthClosed && input.received > 0) return "Month closed — partially fulfilled";
  if (input.monthClosed) return "Month closed — not fulfilled";
  if (input.received > 0) return "Partially fulfilled";
  return "Awaiting contribution";
}

export function remainingCents(received: number, commitment: number, status: PartnershipStatus) {
  if (status !== "active") return 0;
  return Math.max(0, commitment - received);
}

export type PartnerMonth = {
  status: PartnershipStatus;
  commitmentCents: number;
  receivedCents: number;
  followUp: boolean;
};

export function summarizeMonth(rows: PartnerMonth[]) {
  const active = rows.filter((row) => row.status === "active");
  const expectedCents = active.reduce((sum, row) => sum + row.commitmentCents, 0);
  const actualCents = rows.reduce((sum, row) => sum + row.receivedCents, 0);
  const creditedCents = active.reduce((sum, row) => sum + Math.min(row.receivedCents, row.commitmentCents), 0);
  const remaining = active.reduce((sum, row) => sum + Math.max(0, row.commitmentCents - row.receivedCents), 0);
  return {
    active: active.length,
    paused: rows.filter((row) => row.status === "paused").length,
    ended: rows.filter((row) => row.status === "ended").length,
    expectedCents,
    actualCents,
    remainingCents: remaining,
    fulfillmentPercent: expectedCents === 0 ? 0 : Math.round((creditedCents / expectedCents) * 1000) / 10,
    fulfilled: active.filter((row) => row.commitmentCents > 0 && row.receivedCents >= row.commitmentCents).length,
    exceeded: active.filter((row) => row.commitmentCents > 0 && row.receivedCents > row.commitmentCents).length,
    partial: active.filter((row) => row.receivedCents > 0 && row.receivedCents < row.commitmentCents).length,
    pending: active.filter((row) => row.receivedCents <= 0).length,
    followUp: rows.filter((row) => row.followUp && row.status === "active").length,
    creditedCents,
  };
}

export function projectedAnnualCents(currentExpectedCents: number) {
  return currentExpectedCents * 12;
}

export function partnerCreditCents(input: { amount: number; amountCents?: number | null; effectiveAmount?: number | null; verified: boolean }) {
  if (!input.verified) return 0;
  const normalized = normalizeProcessorAmounts({
    amount: input.amountCents != null ? input.amountCents / 100 : input.amount,
    effectiveAmount: input.effectiveAmount,
  });
  const gross = input.amountCents ?? normalized.grossCents;
  const refund = input.amountCents != null && input.effectiveAmount != null
    ? Math.max(0, input.amountCents - Math.round(input.effectiveAmount * 100))
    : normalized.refundCents;
  return Math.max(0, gross - refund);
}

export function canAutoAllocate(input: {
  partnerStatus: PartnershipStatus;
  donorUserId: string | null;
  partnerUserId: string | null;
  fund: string;
  verified: boolean;
  creditCents: number;
  alreadyAllocated: boolean;
}) {
  if (input.alreadyAllocated) return { ok: false as const, reason: "already_allocated" };
  if (input.partnerStatus !== "active") return { ok: false as const, reason: "inactive" };
  if (!input.partnerUserId || input.donorUserId !== input.partnerUserId) return { ok: false as const, reason: "not_linked" };
  if (!isCovenantFulfillmentFund(input.fund)) return { ok: false as const, reason: "not_tithe" };
  if (!input.verified || input.creditCents <= 0) return { ok: false as const, reason: "not_verified" };
  return { ok: true as const, reason: "matched" };
}

export function enrollmentMonthStart(startDate: string) {
  return `${startDate.slice(0, 7)}-01`;
}

export function classifyCovenantGift(input: {
  partnerStatus: PartnershipStatus | string;
  partnerUserId: string | null;
  donorUserId: string | null;
  emailMatch: boolean;
  fund: string;
  verified: boolean;
  reversed: boolean;
  creditCents: number;
  givenOn: string;
  periodKey: string;
  alreadyAllocated: boolean;
  excludedTest: boolean;
}) {
  if (input.excludedTest) return { disposition: "excluded" as const, reason: "excluded_test" };
  if (input.alreadyAllocated) return { disposition: "allocated" as const, reason: "already_allocated" };
  if (input.partnerStatus !== "active") return { disposition: "excluded" as const, reason: "inactive" };
  if (input.reversed) return { disposition: "excluded" as const, reason: "reversed" };
  const giftPeriod = input.givenOn.slice(0, 7);
  if (giftPeriod !== input.periodKey) return { disposition: "excluded" as const, reason: giftPeriod < input.periodKey ? "earlier_month" : "other_month" };
  if (input.donorUserId && input.partnerUserId && input.donorUserId !== input.partnerUserId) return { disposition: "excluded" as const, reason: "other_member" };
  if (input.fund && !isCovenantFulfillmentFund(input.fund)) return { disposition: "excluded" as const, reason: "not_tithe" };
  if (!input.donorUserId || !input.partnerUserId) {
    return input.emailMatch
      ? { disposition: "review" as const, reason: "identity" }
      : { disposition: "excluded" as const, reason: "not_linked" };
  }
  if (!isCovenantFulfillmentFund(input.fund)) return { disposition: "excluded" as const, reason: "not_tithe" };
  if (!input.verified) return { disposition: "review" as const, reason: "unverified" };
  if (input.creditCents <= 0) return { disposition: "excluded" as const, reason: "no_credit" };
  return { disposition: "eligible" as const, reason: "matched" };
}

export function canChooseAllocationMonth(input: { giftPeriod: string; requestedPeriod: string; canChooseMonth: boolean }) {
  if (input.requestedPeriod === input.giftPeriod) return { ok: true as const, reason: "same_month" };
  if (!input.canChooseMonth) return { ok: false as const, reason: "month_locked" };
  return { ok: true as const, reason: "authorized_month" };
}

const OFFLINE_METHOD_ALIASES: Record<string, string> = {
  cashapp: "cashapp",
  zelle: "zelle",
  cash: "cash",
  check: "check",
  cheque: "check",
  bank: "bank",
  banktransfer: "bank",
  wire: "bank",
  other: "other",
};

export function normalizeOfflineMethod(method: string) {
  const key = method.toLowerCase().replace(/[\s_-]/g, "");
  return OFFLINE_METHOD_ALIASES[key] ?? null;
}

export function eligibleTitheCents(lines: { fundKey: string; amountCents: number }[], verified: boolean) {
  if (!verified) return 0;
  return lines.reduce((sum, line) => (isCovenantFulfillmentFund(line.fundKey) ? sum + line.amountCents : sum), 0);
}

/** A gift already inside a service count is classified. It does not become a second income entry. */
export function offlineIncomeRule(linkedToServiceCount: boolean) {
  return linkedToServiceCount ? "classify" as const : "record" as const;
}

export function allocationDecision(input: {
  giftPeriod: string;
  requestedPeriod: string;
  currentPeriod: string;
  canChooseMonth: boolean;
  reason: string;
}) {
  if (!/^\d{4}-\d{2}$/.test(input.requestedPeriod)) return { ok: false as const, reason: "month" as const };
  const month = canChooseAllocationMonth({
    giftPeriod: input.giftPeriod,
    requestedPeriod: input.requestedPeriod,
    canChooseMonth: input.canChooseMonth,
  });
  if (!month.ok) return month;
  const needsReason = input.requestedPeriod !== input.giftPeriod || input.requestedPeriod < input.currentPeriod;
  if (needsReason && input.reason.trim().length < 8) return { ok: false as const, reason: "reason_required" as const };
  return { ok: true as const, appreciate: input.requestedPeriod === input.currentPeriod };
}

export function appreciationKind(beforeCents: number, afterCents: number, commitmentCents: number): "fulfilled" | "partial" | null {
  if (afterCents <= beforeCents || commitmentCents <= 0) return null;
  if (beforeCents >= commitmentCents) return null;
  if (afterCents >= commitmentCents) return "fulfilled";
  return "partial";
}

export function scheduledKind(clock: { day: number; month: number; periodKey: string }, preferredDay: number): ReminderKind | null {
  if (clock.day === 1) return "month_open";
  if (clock.month === 12 && clock.day === 28) return "annual";
  if (clock.day === 15) return "gentle";
  if (clock.day === 25) return "month_end";
  const preferred = Math.min(28, Math.max(1, preferredDay));
  if (clock.day === preferred && preferred !== 1 && preferred !== 15 && preferred !== 25 && preferred !== 28) return "preferred";
  return null;
}

/** The private Finance summary belongs to the previous month and waits until 9:00 AM Denver. */
export function financeSummaryDue(clock: { day: number; hour: number }) {
  return clock.day === 1 && clock.hour >= 9;
}

export function partnerMessageHour(hour: number) {
  return hour >= 8;
}

export function anniversaryDue(startDate: string, isoDate: string) {
  if (startDate.slice(5) !== isoDate.slice(5)) return false;
  return startDate.slice(0, 4) < isoDate.slice(0, 4);
}

export function inQuietHours(hour: number, quietStart = 21, quietEnd = 8) {
  if (quietStart === quietEnd) return false;
  if (quietStart < quietEnd) return hour >= quietStart && hour < quietEnd;
  return hour >= quietStart || hour < quietEnd;
}

export function withinCooldown(lastSentAt: Date | null, now: Date, hours: number) {
  if (!lastSentAt || hours <= 0) return false;
  return now.getTime() - lastSentAt.getTime() < hours * 60 * 60 * 1000;
}

export function shouldSendReminder(input: {
  kind: ReminderKind;
  status: PartnershipStatus;
  fulfilled: boolean;
  remindersPaused: boolean;
  automationEnabled: boolean;
  channelAllowed: boolean;
  unresolvedReport: boolean;
  alreadySent: boolean;
  cooldown: boolean;
  quietHours: boolean;
  reversalReview: boolean;
}) {
  if (!input.automationEnabled) return { send: false, reason: "automation_off" };
  if (input.alreadySent) return { send: false, reason: "already_sent" };
  if (input.kind === "team_followup") return { send: true, reason: "team_report" };
  if (input.status !== "active") return { send: false, reason: "inactive" };
  if (input.remindersPaused) return { send: false, reason: "reminders_paused" };
  if (input.reversalReview) return { send: false, reason: "reversal_review" };
  if (input.fulfilled && REMINDER_KINDS.has(input.kind)) return { send: false, reason: "fulfilled" };
  if (input.unresolvedReport && REMINDER_KINDS.has(input.kind)) return { send: false, reason: "unresolved_report" };
  if (!input.channelAllowed) return { send: false, reason: "no_channel" };
  if (input.cooldown && (REMINDER_KINDS.has(input.kind) || ENCOURAGEMENT_KINDS.has(input.kind))) return { send: false, reason: "cooldown" };
  if (input.quietHours) return { send: false, reason: "quiet_hours" };
  return { send: true, reason: "due" };
}

export function shouldRetryDelivery(status: string, attempts: number) {
  return status === "failed" && attempts < 3;
}

export function duplicateActivePartnership(
  existing: { userId: string | null; email: string | null; status: string }[],
  next: { userId: string | null; email: string | null },
) {
  const email = next.email?.trim().toLowerCase() || null;
  return existing.some((row) => {
    if (row.status !== "active") return false;
    if (next.userId && row.userId === next.userId) return true;
    return Boolean(email && row.email && row.email.toLowerCase() === email);
  });
}

const TEMPLATE_TOKENS = new Set([
  "First Name",
  "Month",
  "Full Name",
  "Commitment",
  "Contributed",
  "Remaining",
  "Contribution",
  "Link",
  "Church",
  "Signature",
  "firstName",
  "fullName",
  "month",
  "commitment",
  "contributed",
  "remaining",
  "contribution",
  "link",
  "church",
  "signature",
]);

export function renderTemplate(body: string, values: {
  firstName: string;
  month: string;
  fullName?: string;
  commitment?: string;
  contributed?: string;
  remaining?: string;
  contribution?: string;
  link?: string;
  church?: string;
  signature?: string;
}) {
  const filled = {
    "[First Name]": values.firstName,
    "[Month]": values.month,
    "[Full Name]": values.fullName ?? values.firstName,
    "[Commitment]": values.commitment ?? "",
    "[Contributed]": values.contributed ?? "",
    "[Remaining]": values.remaining ?? "",
    "[Contribution]": values.contribution ?? "",
    "[Link]": values.link ?? "https://shanahcity.org/covenant",
    "[Church]": values.church ?? "Shanah City",
    "[Signature]": values.signature ?? "",
    "{{firstName}}": values.firstName,
    "{{fullName}}": values.fullName ?? values.firstName,
    "{{month}}": values.month,
    "{{commitment}}": values.commitment ?? "",
    "{{contributed}}": values.contributed ?? "",
    "{{remaining}}": values.remaining ?? "",
    "{{contribution}}": values.contribution ?? "",
    "{{link}}": values.link ?? "https://shanahcity.org/covenant",
    "{{church}}": values.church ?? "Shanah City",
    "{{signature}}": values.signature ?? "",
  };
  let next = body;
  for (const [token, value] of Object.entries(filled)) next = next.replaceAll(token, value);
  return next;
}

export function unresolvedPlaceholder(body: string) {
  const brackets = [...body.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1].trim());
  const curls = [...body.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map((match) => match[1].trim());
  const unknown = [...brackets, ...curls].filter((token) => !TEMPLATE_TOKENS.has(token));
  if (unknown.length) return `Replace the placeholder ${unknown[0]} before this message can be saved.`;
  return null;
}

export function renderedPlaceholderError(body: string) {
  if (/\[[^\]]+\]|\{\{[^}]+\}\}/.test(body)) return "A message still has an empty placeholder.";
  return null;
}

const BLOCKED_TEMPLATE = [/curse/i, /punish/i, /god will not bless/i, /withhold(?:ing)? (?:his |god's )?bless/i, /buy (?:a |the )?blessing/i];

export function templateLanguageError(body: string) {
  if (BLOCKED_TEMPLATE.some((pattern) => pattern.test(body))) {
    return "Use language that thanks and encourages. Do not threaten or suggest a gift purchases a blessing.";
  }
  return null;
}

export function approvedTemplateBody(row: { body: string; draftBody?: string | null; approved: boolean } | null, fallback: string) {
  if (!row?.body.trim()) return fallback;
  return row.body;
}

export function messageOmitsAmount(body: string) {
  return !/\$\s*\d/.test(body);
}

export function churchGrossUnchanged(churchGrossCents: number) {
  return churchGrossCents;
}

export function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll("\"", "\"\"")}"`;
}

// Group membership is not a financial commitment. Exclude every existing
// partnership (including paused/ended records and unlinked email invitations)
// from the pending enrollment roster. Never match by name or phone.
export function pendingCovenantGroupMembers<T extends { id: string; email?: string | null }>(
  memberIds: readonly string[],
  members: readonly T[],
  partnerships: readonly { userId?: string | null; inviteEmail?: string | null }[],
): T[] {
  const groupIds = new Set(memberIds);
  const linked = new Set(partnerships.map(row => row.userId).filter(Boolean));
  const normalizeEmail = (value?: string | null) => (value ?? "").trim().toLowerCase();
  const existingEmails = new Set(partnerships.map(row => normalizeEmail(row.inviteEmail)).filter(Boolean));
  const seen = new Set<string>();
  return members.filter(member => {
    if (!groupIds.has(member.id) || seen.has(member.id) || linked.has(member.id)) return false;
    if (existingEmails.has(normalizeEmail(member.email))) return false;
    seen.add(member.id);
    return true;
  });
}
