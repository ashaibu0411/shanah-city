import { SMALL_GROUP_MAX } from "@/lib/communications/access";
import { composeOutboundSms } from "@/lib/communications/sms-compose";
import { estimateCampaignCents, evaluateSpend, type SpendWarning } from "@/lib/communications/spend";

export type DispatchRecipient = {
  id: string;
  phone: string;
  documentedConsent: boolean;
  optedOut: boolean;
  suppressed: boolean;
};

export type PriorSubmission = {
  idempotencyKey: string | null;
  phone: string;
  status: string;
  providerSid: string | null;
};

const ALREADY_SUBMITTED = new Set(["queued", "sending", "sent", "delivered"]);
const PERMANENT_FAILURE = new Set(["failed", "undelivered", "suppressed"]);

export function recipientFromConsent(input: {
  id: string;
  phone: string;
  optedOut: boolean;
  suppressed: boolean;
  optInAt: string | null;
  stopAt: string | null;
}): DispatchRecipient {
  const optIn = input.optInAt ? Date.parse(input.optInAt) : Number.NaN;
  const stop = input.stopAt ? Date.parse(input.stopAt) : Number.NaN;
  const renewedAfterStop = Number.isFinite(optIn) && (!Number.isFinite(stop) || optIn > stop);
  return {
    id: input.id,
    phone: input.phone,
    documentedConsent: renewedAfterStop && !input.optedOut && !input.suppressed,
    optedOut: input.optedOut,
    suppressed: input.suppressed,
  };
}

export type DispatchPlan = {
  body: string;
  segments: number;
  encoding: string;
  eligible: { id: string; phone: string; idempotencyKey: string }[];
  excluded: { id: string; reason: string }[];
  held: { id: string; idempotencyKey: string; reason: string }[];
  estimatedCents: number;
  remainingCents: number | null;
  warning: SpendWarning;
  overLimit: boolean;
  transmit: boolean;
  reason: string | null;
  purpose: "sms_individual" | "sms_group" | "sms_bulk";
};

function unresolved(prior: PriorSubmission) {
  return prior.status === "ambiguous" || ((prior.status === "sending" || prior.status === "queued") && !prior.providerSid);
}

/**
 * Plans one campaign. Callers recheck consent immediately before this runs.
 * Transmission stays off unless authorized, permitted, inside the spend limit, and free of held recipients.
 */
export function planDispatch(input: {
  rawBody: string;
  recipients: DispatchRecipient[];
  prior: PriorSubmission[];
  campaignKey: string;
  authorized: boolean;
  kind: "individual" | "group" | "bulk";
  permissions: { canSendIndividual: boolean; canSendGroup: boolean; canSendBulk: boolean };
  spend: { limitCents: number | null; spentCents: number; reservedCents: number };
}): DispatchPlan {
  const preview = composeOutboundSms(input.rawBody);
  const excluded: DispatchPlan["excluded"] = [];
  const held: DispatchPlan["held"] = [];
  const eligible: DispatchPlan["eligible"] = [];
  const seen = new Set<string>();
  const priorByKey = new Map(
    input.prior.flatMap((row) => (row.idempotencyKey ? [[row.idempotencyKey, row] as const] : [])),
  );

  for (const person of input.recipients) {
    if (!person.phone || seen.has(person.phone)) {
      excluded.push({ id: person.id, reason: person.phone ? "Duplicate phone number" : "Missing phone number" });
      continue;
    }
    seen.add(person.phone);
    if (person.optedOut || person.suppressed || !person.documentedConsent) {
      excluded.push({
        id: person.id,
        reason: person.optedOut || person.suppressed ? "Opted out or suppressed" : "No documented SMS consent",
      });
      continue;
    }
    const idempotencyKey = `${input.campaignKey}:${person.phone}`;
    const prior = priorByKey.get(idempotencyKey);
    if (prior && unresolved(prior)) {
      held.push({ id: person.id, idempotencyKey, reason: "Provider result is unresolved and will not be retried until it is reconciled." });
      continue;
    }
    if (prior && PERMANENT_FAILURE.has(prior.status)) {
      held.push({ id: person.id, idempotencyKey, reason: "Permanent failure. It will not be retried." });
      continue;
    }
    if (prior && ALREADY_SUBMITTED.has(prior.status)) {
      held.push({ id: person.id, idempotencyKey, reason: "Already submitted." });
      continue;
    }
    eligible.push({ id: person.id, phone: person.phone, idempotencyKey });
  }

  const estimatedCents = estimateCampaignCents(eligible.length, preview.segments);
  const decision = evaluateSpend({ ...input.spend, campaignCents: estimatedCents });
  const permitted = input.kind === "individual"
    ? input.permissions.canSendIndividual
    : input.kind === "group"
      ? input.permissions.canSendGroup
      : input.permissions.canSendBulk;
  const overGroupCap = input.kind === "group" && eligible.length > SMALL_GROUP_MAX;
  const limitApproved = input.spend.limitCents !== null && input.spend.limitCents > 0;
  const transmit = input.authorized && permitted && !overGroupCap && limitApproved && decision.allowed && eligible.length > 0;
  const reason = !input.authorized || !permitted
    ? "Sending is disabled."
    : overGroupCap
      ? `Small-group messages are limited to ${SMALL_GROUP_MAX} eligible recipients.`
      : !limitApproved
        ? "Save an approved monthly SMS limit before sending."
        : !decision.allowed
          ? decision.blockReason
          : eligible.length === 0
            ? held.length
              ? "A previous submission still needs reconciliation."
              : "No eligible recipients."
            : null;

  return {
    body: preview.body,
    segments: preview.segments,
    encoding: preview.encoding,
    eligible,
    excluded,
    held,
    estimatedCents,
    remainingCents: decision.remainingCents,
    warning: decision.warning,
    overLimit: !decision.allowed,
    transmit,
    reason,
    purpose: input.kind === "individual" ? "sms_individual" : input.kind === "group" ? "sms_group" : "sms_bulk",
  };
}

export type SmsSendResult = { sid: string } | { ambiguous: true } | { failed: true; errorCode: string | null };

export type SmsProvider = {
  send(message: { idempotencyKey: string; phone: string; body: string; purpose: string }): Promise<SmsSendResult>;
};

export async function executeDispatch(plan: DispatchPlan, provider: SmsProvider | null) {
  if (!plan.transmit || !provider) {
    return { transmitted: false, submitted: [] as { idempotencyKey: string; status: string; sid?: string }[], reason: plan.reason ?? "Sending is disabled." };
  }
  const submitted: { idempotencyKey: string; status: string; sid?: string }[] = [];
  for (const item of plan.eligible) {
    const result = await provider.send({ idempotencyKey: item.idempotencyKey, phone: item.phone, body: plan.body, purpose: plan.purpose });
    if ("ambiguous" in result) {
      submitted.push({ idempotencyKey: item.idempotencyKey, status: "ambiguous" });
      continue;
    }
    if ("failed" in result) {
      submitted.push({ idempotencyKey: item.idempotencyKey, status: "failed" });
      continue;
    }
    submitted.push({ idempotencyKey: item.idempotencyKey, status: "queued", sid: result.sid });
  }
  const handedOff = submitted.some((item) => item.status === "queued" || item.status === "ambiguous");
  return { transmitted: handedOff, submitted, reason: handedOff ? null : "Twilio did not accept the message." };
}
