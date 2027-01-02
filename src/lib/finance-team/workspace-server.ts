import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createGivingRecord } from "@/lib/giving-server";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { sendPushToUsers } from "@/lib/push-server";
import { inspectSmsConsent, normalizeUsPhone } from "@/lib/sms-server";
import { denverParts } from "@/lib/communications/schedule";
import { PASTOR_AUTHORIZATION_AT } from "@/lib/communications/pastor-authorization";
import { inQuietHours } from "@/lib/covenant-partners/logic";
import { financeReceiptUrl } from "@/lib/finance-team/receipt-link";
import { sendApprovedWhatsAppTemplate } from "@/lib/communications/whatsapp-template-send";
import {
  acknowledgmentAlreadySettled,
  acknowledgmentBody,
  acknowledgmentKey,
  chooseAcknowledgment,
  financeWhatsAppAckReady,
  financeAckDedupeKey,
  financeMethodAllowsSms,
  financeSmsAckEnabled,
  shouldAttemptAcknowledgment,
  smsThankYouBody,
  type AckPreference,
} from "@/lib/finance-team/acknowledgments";
import { planCorrection } from "@/lib/finance-team/corrections";
import { excludedTestGiftIds } from "@/lib/finance-team/processor-test-exclusion";
import { automaticReconciliationSummary } from "@/lib/finance-team/processor-auto-server";
import {
  classifySubmission,
  initialEntryStatus,
  memberReceiptIdentity,
  reportedIntentError,
  validateContributionDraft,
  type ContributionDraft,
  type EntryStatus,
} from "@/lib/finance-team/entry";
import { canonicalFundKey, findCatalogFund, fundKeyFromLabel, SYSTEM_FUNDS, validateCustomFund, type FinanceFundDefinition } from "@/lib/finance-team/funds";
import { centsFromLegacyFloat, dollarsFromCents } from "@/lib/finance-team/money";
import { presentRecordedFees, splitProcessorGift } from "@/lib/finance-team/processor-gift";
import { attachGiftsToLegacyBatches, donorIdentityKey, historicalManualGifts, legacySheetsAsBatches } from "@/lib/finance-team/history";
import { presentMember } from "@/lib/finance-team/member-search";
import { searchChurchDirectory } from "@/lib/member-directory-server";
import { denverIsoDate, denverWeek, formatWeekLabel } from "@/lib/finance-team/periods";
import { canConfirmEmailGift, emailReceiptKey, EmailConfirmationError } from "@/lib/finance-team/giving-email-confirmation";
import { commitConfirmedEmailGift } from "@/lib/finance-team/giving-email-record";
import type { PaymentNotice } from "@/lib/finance-team/giving-email";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { classifiedTestGifts, processorReconciliationStatus } from "@/lib/finance-team/processor-reconciliation-server";
import { buildContributionReport, type ProcessorEntry, type ReportBatch, type ReportGift } from "@/lib/finance-team/reports";
import { figuresFromSettlement, unsettledOnlineFigures } from "@/lib/finance-team/settlement-figures";
import { cashDenominationCheck, reconcileBatch, validateCountLines } from "@/lib/finance-team/reconciliation";
import {
  canIndependentlyApprove,
  defaultReconcileActions,
  FINANCE_ACCESS_ADMIN_PERMISSION,
  FINANCE_RECONCILE_ACTIONS,
  FINANCE_RECONCILE_PERMISSION,
  FINANCE_ROLE_PERMISSION,
  financeAccessPresentation,
  financeReconcileDenyPermission,
  financeReconcilePermissionKeys,
  isFinanceAccessLevel,
  roleFromPermission,
  rolesForAccessLevel,
  type FinanceAccessLevel,
  type FinanceReconcileAction,
  type FinanceRole,
} from "@/lib/finance-team/roles";
import { buildDonorDirectory } from "@/lib/finance-team/donor-directory";
import { canEditChurchEin, CHURCH_EIN_SETTING, churchLetterhead, contributionStatementLanguage, DEFAULT_CHURCH_EIN, normalizeChurchEin } from "@/lib/finance-team/church-legal";
import { buildDonorStatement, DEFAULT_STATEMENT_LANGUAGE, LEGACY_ISSUED_STATEMENT_LANGUAGE } from "@/lib/finance-team/statements";
import { actorAllows, assertAnyFinanceAction, assertFinanceAction, FinanceAuthError, type FinanceActor } from "@/lib/finance-team/access-server";
import type { GivingFund, GivingMethod } from "@/lib/giving-types";

export class FinanceInputError extends Error {}

function id(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function assertWritesAllowed() {
  if (financePreviewWritesBlocked()) {
    throw new FinanceInputError("Preview deployments cannot change finance records or contact donors.");
  }
}

async function audit(actor: FinanceActor, action: string, entityType: string, entityId: string, summary: string, before?: unknown, after?: unknown) {
  await prisma.financeAuditEvent.create({
    data: {
      id: id("faudit"),
      actorId: actor.user.id,
      actorName: actor.user.name,
      action,
      entityType,
      entityId,
      summary,
      before: before === undefined ? undefined : (before as Prisma.InputJsonValue),
      after: after === undefined ? undefined : (after as Prisma.InputJsonValue),
    },
  });
}

function asFund(row: { key: string; label: string; restricted: boolean; system: boolean; active: boolean; sortOrder: number }): FinanceFundDefinition {
  return { key: row.key, label: row.label, restricted: row.restricted, aliases: [row.key], system: row.system, active: row.active, sortOrder: row.sortOrder };
}

function isCustomFund(row: { key: string; system: boolean }) {
  return !row.system && !SYSTEM_FUNDS.some((fund) => fund.key === row.key || fund.aliases.includes(row.key));
}

async function storedFunds() {
  return prisma.financeFund.findMany({ orderBy: [{ sortOrder: "asc" }, { label: "asc" }] });
}

async function customFunds(): Promise<FinanceFundDefinition[]> {
  const rows = await storedFunds();
  return rows.filter((row) => row.active && isCustomFund(row)).map(asFund);
}

function effectiveCents(amountCents: number, deltas: number[]) {
  return amountCents + deltas.reduce((total, delta) => total + delta, 0);
}

export async function recordContribution(
  actor: FinanceActor,
  draft: ContributionDraft,
  options: { requestedStatus?: EntryStatus; confirmDuplicate?: boolean; confirmSplit?: boolean; offPlatformIntentId?: string | null; serviceCountId?: string | null; covenantApply?: { periodKey: string; reason?: string } | null },
) {
  assertFinanceAction(actor, "record");
  assertWritesAllowed();
  const funds = await customFunds();
  if (draft.donorKind === "non_app" && draft.donorEmail) {
    const existingMember = await prisma.user.findFirst({
      where: { email: { equals: draft.donorEmail.trim(), mode: "insensitive" } },
      select: { id: true },
    });
    if (existingMember) throw new FinanceInputError("That email belongs to a church member. Select the member instead of entering a guest.");
  }
  if (draft.donorKind === "member") {
    const member = await prisma.user.findUnique({
      where: { id: draft.userId ?? "" },
      select: { name: true, displayName: true, email: true, phone: true },
    });
    if (!member) throw new FinanceInputError("Choose a member.");
    const identity = memberReceiptIdentity(member);
    if ("error" in identity) throw new FinanceInputError(identity.error);
    draft = { ...draft, donorName: identity.donorName, donorEmail: identity.donorEmail, donorPhone: identity.donorPhone };
  }
  const error = validateContributionDraft(draft, funds);
  if (error) throw new FinanceInputError(error);
  if (options.covenantApply?.periodKey) {
    const [{ allocationDecision, denverClock, periodKeyFromDate }, { allowsFinanceAction }] = await Promise.all([
      import("@/lib/covenant-partners/logic"),
      import("@/lib/finance-team/roles"),
    ]);
    const decision = allocationDecision({
      giftPeriod: periodKeyFromDate(draft.givenOn),
      requestedPeriod: options.covenantApply.periodKey,
      currentPeriod: denverClock().periodKey,
      canChooseMonth: actor.isAdmin || allowsFinanceAction({ roles: actor.roles, isAdmin: false, action: "covenant_manage" }),
      reason: options.covenantApply.reason ?? "",
    });
    if (!decision.ok) {
      throw new FinanceInputError(decision.reason === "reason_required" ? "Enter a reason for a past month or a different commitment month." : "Only a finance administrator can apply a gift to a different month.");
    }
  }
  const existing = await prisma.financeContribution.findMany({
    where: {
      OR: [
        { idempotencyKey: draft.idempotencyKey },
        draft.reference ? { method: draft.method, reference: draft.reference, givenOn: draft.givenOn } : { id: "__none__" },
      ],
    },
    select: { id: true, idempotencyKey: true, method: true, reference: true, amountCents: true, givenOn: true },
  });
  const classification = classifySubmission(existing, draft);
  if (classification.kind === "replay") {
    return prisma.financeContribution.findUnique({ where: { id: classification.id }, include: { allocations: true, acknowledgments: true } });
  }
  if (classification.kind === "duplicate_reference" && !options.confirmDuplicate) {
    throw new FinanceInputError("A gift with this reference, method, amount, and date is already recorded.");
  }

  let intent: { id: string; userId: string; amount: number; methodKey: string; fund: string; matchedRecordId: string | null; status: string } | null = null;
  if (options.offPlatformIntentId) {
    intent = await prisma.givingHubOffPlatformIntent.findUnique({ where: { id: options.offPlatformIntentId } });
    if (!intent) throw new FinanceInputError("That reported payment was not found.");
    const intentError = reportedIntentError({ intent, draft, confirmSplit: options.confirmSplit });
    if (intentError) throw new FinanceInputError(intentError);
  }

  const status = initialEntryStatus(actor.roles.includes("director"), options.requestedStatus ?? "pending");
  const contributionId = id("fcon");
  const donorName = draft.donorKind === "anonymous" ? "Anonymous" : draft.donorName.trim();

  const created = await prisma.$transaction(async (tx) => {
    const contribution = await tx.financeContribution.create({
      data: {
        id: contributionId,
        idempotencyKey: draft.idempotencyKey,
        donorKind: draft.donorKind,
        userId: draft.donorKind === "member" ? draft.userId : null,
        donorName,
        donorEmail: draft.donorKind === "anonymous" ? null : draft.donorEmail || null,
        donorPhone: draft.donorKind === "anonymous" ? null : draft.donorPhone || null,
        amountCents: draft.amountCents,
        method: draft.method,
        reference: draft.reference?.trim() || null,
        givenOn: draft.givenOn,
        status,
        source: intent ? "off_platform" : "manual",
        offPlatformIntentId: intent?.id ?? null,
        acknowledgmentPreference: draft.acknowledgmentPreference ?? "auto",
        notes: draft.notes || null,
        serviceCountId: options.serviceCountId || null,
        recordedBy: actor.user.id,
        recordedByName: actor.user.name,
        allocations: {
          create: draft.allocations.map((line) => ({
            id: id("falloc"),
            fundKey: canonicalFundKey(line.fundKey, funds) ?? line.fundKey,
            amountCents: line.amountCents,
          })),
        },
      },
      include: { allocations: true },
    });
    if (intent) {
      const claimed = await tx.givingHubOffPlatformIntent.updateMany({
        where: { id: intent.id, status: "pending_finance", matchedRecordId: null },
        data: {
          status: status === "verified" ? "matched" : "pending_finance",
          reviewedByUserId: actor.user.id,
          reviewedAt: new Date(),
          financeNote: `Linked ${contributionId}`,
        },
      });
      if (claimed.count !== 1) throw new FinanceInputError("That reported payment was already verified.");
    }
    return contribution;
  });

  await audit(actor, "record", "contribution", created.id, `Recorded ${donorName} ${draft.method}`, undefined, { status, amountCents: draft.amountCents });
  if (status === "verified") {
    await publishVerifiedContribution(actor, created.id, { skipCovenant: Boolean(options.covenantApply) });
  }
  if (options.covenantApply?.periodKey) {
    const covenant = await import("@/lib/covenant-partners/server");
    if (status === "verified") await covenant.applyRecordedTithe(actor, created.id, options.covenantApply.periodKey, options.covenantApply.reason);
    else await covenant.holdCovenantContribution(actor, created.id, options.covenantApply.periodKey, options.covenantApply.reason);
  }
  return prisma.financeContribution.findUnique({ where: { id: created.id }, include: { allocations: true, acknowledgments: true } });
}

/** Outlook reconciliation is the only caller of this path. A confirmed receipt creates
 * the Finance contribution, member-facing GivingRecord and audit atomically.
 * A repeated reference can never trigger another posting or acknowledgment. */
export async function recordConfirmedEmailContribution(actor: FinanceActor, receipt: PaymentNotice, draft: ContributionDraft) {
  if (!canConfirmEmailGift(action => actorAllows(actor, action))) throw new FinanceAuthError();
  assertWritesAllowed();
  if (process.env.VERCEL_ENV !== "production") throw new EmailConfirmationError("Live payment recording is disabled in this environment.", 409);
  const funds = await customFunds();
  if (draft.idempotencyKey !== emailReceiptKey(receipt) || draft.amountCents !== receipt.amountCents || draft.method !== receipt.method || draft.reference !== receipt.reference ||
      draft.allocations.length !== 1 || (draft.donorKind !== "member" && draft.donorKind !== "non_app") ||
      draft.acknowledgmentPreference !== (draft.donorKind === "member" ? "in_app" : "none")) throw new FinanceInputError("Invalid confirmed payment.");
  if (validateContributionDraft(draft, funds)) throw new FinanceInputError("Choose an active fund and a valid giver.");
  const fundKey = canonicalFundKey(draft.allocations[0].fundKey, funds)!;
  const result = await prisma.$transaction(tx => commitConfirmedEmailGift(tx, {
    receipt, draft, fundKey, actorId: actor.user.id, actorName: actor.user.name,
    contributionId: id("fcon"), recordId: id("give"), allocationId: id("falloc"), auditId: id("faudit"), now: new Date(),
  }), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  // Delivery only after the transaction commits; existing acknowledgment dedupe and inbox
  // logic are reused. No new retry, no external channel fallback, no contact for guests.
  let acknowledgment: "delivered" | "attention" | "not_requested" = result.userId ? "attention" : "not_requested";
  if (result.userId) {
    try {
      const ack = await deliverAcknowledgment(result.id, 0);
      if (ack?.channel === "in_app" && ack.status === "delivered") acknowledgment = "delivered";
    } catch { /* The gift is recorded. Finance can inspect acknowledgment status; never repost. */ }
  }
  await import("@/lib/covenant-partners/server")
    .then(covenant => covenant.syncVerifiedContribution(result.id))
    .catch(() => { /* Existing verified contribution sync is best effort. */ });
  return { contributionId: result.id, acknowledgment };
}

export async function listEmailConfirmationFunds(actor: FinanceActor) {
  if (!canConfirmEmailGift(action => actorAllows(actor, action))) throw new FinanceAuthError();
  return [...SYSTEM_FUNDS, ...await customFunds()].map(({ key, label }) => ({ key, label }));
}

async function publishVerifiedContribution(actor: FinanceActor, contributionId: string, options?: { skipCovenant?: boolean }) {
  const contribution = await prisma.financeContribution.findUnique({
    where: { id: contributionId },
    include: { allocations: true, adjustments: true },
  });
  if (!contribution || contribution.status !== "verified") return contribution;
  const intentRecordId = contribution.offPlatformIntentId
    ? (await prisma.givingHubOffPlatformIntent.findUnique({ where: { id: contribution.offPlatformIntentId } }))?.matchedRecordId
    : null;
  for (const allocation of contribution.allocations) {
    if (allocation.givingRecordId) continue;
    if (intentRecordId && contribution.allocations.length === 1) {
      await prisma.financeContributionAllocation.update({ where: { id: allocation.id }, data: { givingRecordId: intentRecordId } });
      await prisma.givingHubOffPlatformIntent.update({
        where: { id: contribution.offPlatformIntentId! },
        data: { status: "matched", reviewedByUserId: actor.user.id, reviewedAt: new Date() },
      });
      continue;
    }
    const record = await createGivingRecord({
      userId: contribution.userId ?? undefined,
      donorName: contribution.donorName,
      donorEmail: contribution.donorEmail ?? undefined,
      amount: dollarsFromCents(allocation.amountCents),
      fund: allocation.fundKey as GivingFund,
      method: contribution.method as GivingMethod,
      givenOn: contribution.givenOn,
      notes: contribution.notes ?? undefined,
      source: "manual",
      recordedBy: actor.user.id,
      recordedByName: actor.user.name,
    });
    await prisma.givingRecord.update({ where: { id: record.id }, data: { amountCents: allocation.amountCents } });
    await prisma.financeContributionAllocation.update({ where: { id: allocation.id }, data: { givingRecordId: record.id } });
    if (contribution.offPlatformIntentId) {
      await prisma.givingHubOffPlatformIntent.update({
        where: { id: contribution.offPlatformIntentId },
        data: { status: "matched", matchedRecordId: record.id, reviewedByUserId: actor.user.id, reviewedAt: new Date() },
      });
    }
  }
  await deliverAcknowledgment(contribution.id, 0);
  if (!options?.skipCovenant) {
    await import("@/lib/covenant-partners/server")
      .then((covenant) => covenant.syncVerifiedContribution(contribution.id))
      .catch((error) => console.error("[covenant] sync skipped", error));
  }
  return contribution;
}

export async function verifyContribution(actor: FinanceActor, contributionId: string) {
  assertFinanceAction(actor, "verify");
  assertWritesAllowed();
  const current = await prisma.financeContribution.findUnique({ where: { id: contributionId } });
  if (!current) throw new FinanceInputError("Contribution not found.");
  if (current.status === "reversed") throw new FinanceInputError("A reversed contribution cannot be verified.");
  if (current.status !== "verified") {
    await prisma.financeContribution.update({ where: { id: contributionId }, data: { status: "verified" } });
    await audit(actor, "verify", "contribution", contributionId, "Verified contribution");
  }
  await publishVerifiedContribution(actor, contributionId);
  return prisma.financeContribution.findUnique({ where: { id: contributionId }, include: { allocations: true, acknowledgments: true } });
}

async function deliverAcknowledgment(contributionId: string, resend: number) {
  const contribution = await prisma.financeContribution.findUnique({ where: { id: contributionId }, include: { acknowledgments: true } });
  if (!contribution || contribution.status !== "verified") return null;
  if (acknowledgmentAlreadySettled(contribution.acknowledgments.map((row) => row.status), resend)) {
    return contribution.acknowledgments[0] ?? null;
  }
  const phone = contribution.donorPhone ? normalizeUsPhone(contribution.donorPhone) : null;
  const consent = phone ? await inspectSmsConsent(phone) : null;
  const smsAllowed = Boolean(
    phone &&
    consent?.consented &&
    !consent.optedOut &&
    financeMethodAllowsSms(contribution.method) &&
    financeSmsAckEnabled({ FINANCE_SMS_ACK_APPROVED: process.env.FINANCE_SMS_ACK_APPROVED }),
  );
  let activeApp = contribution.donorKind === "member";
  if (contribution.userId && contribution.donorKind === "member") {
    const [web, native, person] = await Promise.all([
      prisma.pushSubscription.count({ where: { userId: contribution.userId } }),
      prisma.nativePushToken.count({ where: { userId: contribution.userId } }),
      prisma.user.findUnique({ where: { id: contribution.userId }, select: { pushEnabled: true } }),
    ]);
    activeApp = person?.pushEnabled !== false && (web > 0 || native > 0);
  }
  let whatsAppAllowed = false;
  try {
    const [template, whatsApp] = await Promise.all([
      prisma.whatsAppContentTemplate.findUnique({ where: { key: "finance_contribution_ack" } }),
      phone ? prisma.whatsAppContactState.findUnique({ where: { phone } }) : Promise.resolve(null),
    ]);
    whatsAppAllowed = financeWhatsAppAckReady({
      donorKind: contribution.donorKind as "member" | "non_app" | "anonymous",
      status: contribution.status,
      explicitWhatsApp: contribution.acknowledgmentPreference === "whatsapp",
      activeApp,
      phone,
      whatsAppConsented: Boolean(whatsApp?.optedIn),
      whatsAppOptedOut: Boolean(whatsApp?.optedOutAt),
      templateApproved: template?.status === "approved" && Boolean(template.providerSid),
      workflowEnabled: template?.workflowEnabled === true,
      testPassed: template?.testStatus === "passed",
    });
  } catch {
    whatsAppAllowed = false;
  }
  const choice = chooseAcknowledgment({
    donorKind: contribution.donorKind as "member" | "non_app" | "anonymous",
    preference: (contribution.acknowledgmentPreference as AckPreference) || "auto",
    hasEmail: Boolean(contribution.donorEmail),
    smsAllowed,
    activeApp,
    whatsAppAllowed,
  });
  if (choice.channel === "none") return null;
  const key = acknowledgmentKey(contribution.id, choice.channel, resend);
  const existing = await prisma.financeAcknowledgment.findUnique({ where: { idempotencyKey: key } });
  if (existing && !shouldAttemptAcknowledgment(existing.status, resend)) return existing;
  const row = existing ?? await prisma.financeAcknowledgment.create({
    data: {
      id: id("fack"),
      contributionId: contribution.id,
      channel: choice.channel,
      status: "queued",
      idempotencyKey: key,
      recipient: choice.channel === "email" ? contribution.donorEmail : choice.channel === "sms" || choice.channel === "whatsapp" ? phone : contribution.userId,
    },
  });
  if (financePreviewWritesBlocked()) {
    return prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "skipped_preview", error: choice.reason } });
  }
  try {
    await prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "attempted" } });
    if (choice.channel === "in_app" && contribution.userId) {
      const payload = { title: "Thank you from Shanah City", body: acknowledgmentBody(), url: `/give?ack=${contribution.id}` };
      const dedupeKey = financeAckDedupeKey(contribution.id);
      await recordPushInboxItem(contribution.userId, payload, dedupeKey);
      const push = await sendPushToUsers([contribution.userId], payload, "announcements", { inboxDedupeKey: dedupeKey });
      return prisma.financeAcknowledgment.update({
        where: { id: row.id },
        data: { status: "delivered", pushStatus: push.sent > 0 ? "accepted" : "no_device", sentAt: new Date() },
      });
    }
    if (choice.channel === "email" && contribution.donorEmail) {
      const sent = await sendThankYouEmail(contribution.donorEmail, contribution.donorName, key);
      return prisma.financeAcknowledgment.update({
        where: { id: row.id },
        data: { status: sent ? "accepted" : "failed", error: sent ? null : "email_not_delivered", sentAt: sent ? new Date() : null },
      });
    }
    if (choice.channel === "whatsapp" && phone) {
      if (inQuietHours(Number(denverParts(new Date()).hour), 21, 8)) {
        return prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "queued", error: "quiet_hours", recipient: phone } });
      }
      const sent = await sendThankYouWhatsApp(contribution, phone);
      return prisma.financeAcknowledgment.update({
        where: { id: row.id },
        data: {
          status: sent.status,
          error: sent.reason,
          providerMessageSid: sent.messageSid,
          recipient: phone,
          sentAt: sent.willSend ? new Date() : null,
        },
      });
    }
    if (choice.channel === "sms" && phone) {
      if (process.env.FINANCE_SMS_ACK_APPROVED !== "true" || !smsAllowed) {
        return prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "skipped_no_consent" } });
      }
      if (inQuietHours(Number(denverParts(new Date()).hour), 21, 8)) {
        return prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "queued", error: "quiet_hours" } });
      }
      const sent = await sendThankYouSms(phone, contribution.id);
      return prisma.financeAcknowledgment.update({
        where: { id: row.id },
        data: { status: sent ? "accepted" : "failed", error: sent ? null : "sms_not_delivered", sentAt: sent ? new Date() : null },
      });
    }
    return prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "skipped", error: choice.reason } });
  } catch (error) {
    return prisma.financeAcknowledgment.update({
      where: { id: row.id },
      data: { status: "failed", error: error instanceof Error ? error.message : "delivery_failed" },
    });
  }
}

async function sendThankYouEmail(to: string, name: string, idempotencyKey: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim() || process.env.GIVING_REPORT_FROM_EMAIL?.trim();
  if (!apiKey || !from) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Thank you from Shanah City",
      text: `Hello ${name},\n\n${acknowledgmentBody()}`,
    }),
  });
  return response.ok;
}

async function sendThankYouWhatsApp(contribution: { id: string; amountCents: number }, phone: string) {
  try {
    const [template, whatsApp, existing] = await Promise.all([
      prisma.whatsAppContentTemplate.findUnique({ where: { key: "finance_contribution_ack" } }),
      prisma.whatsAppContactState.findUnique({ where: { phone } }),
      prisma.financeAcknowledgment.findFirst({
        where: {
          contributionId: contribution.id,
          channel: "whatsapp",
          providerMessageSid: { not: null },
          status: { in: ["pending", "accepted", "delivered"] },
        },
        select: { id: true },
      }),
    ]);
    const origin = process.env.TWILIO_WEBHOOK_BASE_URL || "https://shanahcity.org";
    const receipt = financeReceiptUrl(contribution.id, process.env.FINANCE_RECEIPT_LINK_SECRET ?? "", origin);
    if (!receipt) return { willSend: false, status: "skipped" as const, reason: "receipt_unavailable", messageSid: null };
    return sendApprovedWhatsAppTemplate({
      phone,
      body: template?.body ?? "",
      variables: { "1": `$${(contribution.amountCents / 100).toFixed(2)}`, "2": receipt },
      consented: Boolean(whatsApp?.optedIn),
      optedOut: Boolean(whatsApp?.optedOutAt),
      templateStatus: template?.status ?? "draft",
      providerSid: template?.providerSid ?? null,
      workflowEnabled: template?.workflowEnabled === true,
      testPassed: template?.testStatus === "passed",
      duplicate: Boolean(existing),
    });
  } catch {
    return { willSend: false, status: "skipped" as const, reason: "template_not_approved", messageSid: null };
  }
}

async function sendThankYouSms(phone: string, contributionId: string) {
  if (process.env.FINANCE_SMS_ACK_APPROVED !== "true") return false;
  const { sendCategorySms } = await import("@/lib/communications/server");
  const origin = process.env.TWILIO_WEBHOOK_BASE_URL || "https://shanahcity.org";
  const receipt = financeReceiptUrl(contributionId, process.env.FINANCE_RECEIPT_LINK_SECRET ?? "", origin);
  const result = await sendCategorySms({
    phone,
    body: smsThankYouBody(receipt),
    purpose: "finance_ack",
    idempotencyKey: `finance:${contributionId}`,
    category: "finance",
    enabled: true,
  });
  return result.submitted;
}

/** Sends only thank-you texts that waited for quiet hours after the pastor authorization. It does not create gifts or replay earlier ones. */
export async function releaseQueuedFinanceSms(now = new Date()) {
  if (inQuietHours(Number(denverParts(now).hour), 21, 8)) return { released: 0, waiting: true };
  let released = 0;
  if (process.env.FINANCE_SMS_ACK_APPROVED === "true") {
  const rows = await prisma.financeAcknowledgment.findMany({
    where: { status: "queued", channel: "sms", error: "quiet_hours", createdAt: { gte: PASTOR_AUTHORIZATION_AT } },
    take: 20,
    orderBy: { createdAt: "asc" },
  });
  for (const row of rows) {
    const contribution = await prisma.financeContribution.findUnique({ where: { id: row.contributionId }, select: { donorPhone: true, status: true } });
    const phone = contribution?.donorPhone ? normalizeUsPhone(contribution.donorPhone) : null;
    if (!phone || contribution?.status !== "verified") {
      await prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "skipped", error: "not_eligible" } });
      continue;
    }
    const sent = await sendThankYouSms(phone, row.contributionId);
    await prisma.financeAcknowledgment.update({
      where: { id: row.id },
      data: { status: sent ? "accepted" : "failed", error: sent ? null : "sms_not_delivered", sentAt: sent ? new Date() : null },
    });
    if (sent) released += 1;
  }
  }
  const whatsAppRows = await prisma.financeAcknowledgment.findMany({
    where: { status: "queued", channel: "whatsapp", error: "quiet_hours", createdAt: { gte: PASTOR_AUTHORIZATION_AT } },
    take: 20,
    orderBy: { createdAt: "asc" },
  });
  for (const row of whatsAppRows) {
    const contribution = await prisma.financeContribution.findUnique({
      where: { id: row.contributionId },
      select: { id: true, donorPhone: true, status: true, amountCents: true },
    });
    const phone = contribution?.donorPhone ? normalizeUsPhone(contribution.donorPhone) : null;
    if (!phone || contribution?.status !== "verified") {
      await prisma.financeAcknowledgment.update({ where: { id: row.id }, data: { status: "skipped", error: "not_eligible" } });
      continue;
    }
    const sent = await sendThankYouWhatsApp(contribution, phone);
    await prisma.financeAcknowledgment.update({
      where: { id: row.id },
      data: {
        status: sent.status === "skipped" ? "queued" : sent.status,
        error: sent.status === "skipped" ? "quiet_hours" : sent.reason,
        providerMessageSid: sent.messageSid,
        sentAt: sent.willSend ? new Date() : null,
      },
    });
    if (sent.willSend) released += 1;
  }
  return { released, waiting: false };
}

export async function resendAcknowledgment(actor: FinanceActor, contributionId: string) {
  assertFinanceAction(actor, "resend");
  assertWritesAllowed();
  const count = await prisma.financeAcknowledgment.count({ where: { contributionId } });
  const row = await deliverAcknowledgment(contributionId, count);
  await audit(actor, "resend", "contribution", contributionId, "Resent acknowledgment");
  return row;
}

type CountLineInput = { fundKey: string; method: string; amountCents: number };

async function ensureWeekSheet(actor: FinanceActor, serviceDate: string) {
  const week = denverWeek(serviceDate);
  const existing = await prisma.financeWeeklySheet.findUnique({ where: { weekEnding: week.endSunday } });
  if (existing) return existing;
  return prisma.financeWeeklySheet.create({
    data: {
      id: id("fsheet"),
      weekEnding: week.endSunday,
      lines: [],
      totalAmount: 0,
      status: "draft",
      createdBy: actor.user.id,
      createdByName: actor.user.name,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

export async function saveServiceCount(
  actor: FinanceActor,
  input: {
    serviceDate: string;
    serviceKey: string;
    lines: CountLineInput[];
    denominations?: Record<string, number>;
    notes?: string;
    discrepancyNotes?: string;
    submit?: boolean;
  },
) {
  assertFinanceAction(actor, input.submit ? "submit_count" : "count");
  assertWritesAllowed();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.serviceDate)) throw new FinanceInputError("Enter the service date.");
  if (!["friday_glory", "sunday_celebration", "other"].includes(input.serviceKey)) throw new FinanceInputError("Choose a service.");
  const stored = await storedFunds();
  const fundKeys = new Set([...SYSTEM_FUNDS.map((fund) => fund.key), ...stored.filter(isCustomFund).map((fund) => fund.key)]);
  const lineError = validateCountLines(input.lines, fundKeys);
  if (lineError) throw new FinanceInputError(lineError);
  const cashCheck = cashDenominationCheck({ lines: input.lines, denominations: input.denominations });
  if (input.submit && !cashCheck.ok && !input.discrepancyNotes?.trim()) {
    throw new FinanceInputError("Cash bills do not match the cash total. Add a variance note before submitting.");
  }
  const sheet = await ensureWeekSheet(actor, input.serviceDate);
  const current = await prisma.financeServiceCount.findUnique({
    where: { sheetId_serviceDate_serviceKey: { sheetId: sheet.id, serviceDate: input.serviceDate, serviceKey: input.serviceKey } },
  });
  if (current && current.status === "approved") throw new FinanceInputError("Reopen this count before editing it.");
  const data = {
    lines: input.lines as unknown as Prisma.InputJsonValue,
    denominations: input.denominations as Prisma.InputJsonValue | undefined,
    notes: input.notes || null,
    discrepancyNotes: input.discrepancyNotes || null,
    countedByUserId: actor.user.id,
    countedByName: actor.user.name,
    status: input.submit ? "submitted" : "draft",
    submittedAt: input.submit ? new Date() : null,
  };
  const saved = current
    ? await prisma.financeServiceCount.update({ where: { id: current.id }, data })
    : await prisma.financeServiceCount.create({
        data: { id: id("fcount"), sheetId: sheet.id, serviceDate: input.serviceDate, serviceKey: input.serviceKey, ...data },
      });
  await audit(actor, input.submit ? "submit_count" : "save_count", "service_count", saved.id, input.submit ? "Submitted count" : "Saved count draft");
  return saved;
}

export async function approveServiceCount(actor: FinanceActor, countId: string) {
  assertFinanceAction(actor, "approve");
  assertWritesAllowed();
  const count = await prisma.financeServiceCount.findUnique({ where: { id: countId } });
  if (!count || count.status !== "submitted") throw new FinanceInputError("Only a submitted count can be approved.");
  if (!canIndependentlyApprove(actor.user.id, count.countedByUserId)) {
    throw new FinanceInputError("Someone other than the counter must approve this count.");
  }
  const gifts = await giftsForReport();
  const matched = gifts.filter((gift) => gift.serviceCountId === count.id);
  const lines = (Array.isArray(count.lines) ? count.lines : []) as CountLineInput[];
  const denominations = count.denominations && typeof count.denominations === "object" ? count.denominations as Record<string, number> : undefined;
  const cashCheck = cashDenominationCheck({
    lines,
    denominations,
    varianceApproved: Boolean(count.discrepancyNotes?.trim()),
  });
  if (!cashCheck.ok) throw new FinanceInputError("Cash bills do not match the cash total. A variance note is required before approval.");
  const result = reconcileBatch(lines, matched.map((gift) => ({
    id: gift.id,
    method: gift.method,
    fundKey: gift.fundKey,
    amountCents: gift.amountCents,
    status: gift.status === "reversed" ? "reversed" : gift.status,
  })));
  if (!result.canFinalize) throw new FinanceInputError("Resolve discrepancies and pending gifts before approval.");
  const saved = await prisma.financeServiceCount.update({
    where: { id: count.id },
    data: { status: "approved", approvedAt: new Date(), approvedBy: actor.user.id, verifiedByUserId: actor.user.id, verifiedByName: actor.user.name },
  });
  await prisma.financeWeeklySheet.update({
    where: { id: count.sheetId },
    data: { approvedAt: new Date(), approvedBy: actor.user.id, approvedByName: actor.user.name, verifiedByUserId: actor.user.id, verifiedByName: actor.user.name },
  });
  await audit(actor, "approve_count", "service_count", count.id, "Approved service count");
  await notifyReportReady();
  return saved;
}

async function notifyReportReady() {
  const grants = await prisma.delegatedPermission.findMany({
    where: { permission: { in: ["finance.director", "finance.reviewer"] }, active: true },
    select: { userId: true },
  });
  const userIds = [...new Set(grants.map((grant) => grant.userId))];
  if (!userIds.length || financePreviewWritesBlocked()) return;
  const payload = { title: "Finance report ready", body: "A weekly contribution count has been approved and is ready for review.", url: "/finance/reports" };
  const dedupeKey = `finance-report:${new Date().toISOString().slice(0, 10)}`;
  for (const userId of userIds) {
    await recordPushInboxItem(userId, payload, dedupeKey).catch(() => undefined);
  }
  await sendPushToUsers(userIds, payload, "announcements", { inboxDedupeKey: dedupeKey }).catch(() => undefined);
}

export async function reopenServiceCount(actor: FinanceActor, countId: string, reason: string) {
  assertFinanceAction(actor, "reopen");
  assertWritesAllowed();
  if (!reason.trim()) throw new FinanceInputError("A reason is required to reopen a count.");
  const count = await prisma.financeServiceCount.findUnique({ where: { id: countId } });
  if (!count) throw new FinanceInputError("Count not found.");
  const saved = await prisma.financeServiceCount.update({
    where: { id: countId },
    data: { status: "draft", approvedAt: null, approvedBy: null, verifiedByUserId: null, verifiedByName: null, discrepancyNotes: reason.trim() },
  });
  await prisma.financeWeeklySheet.update({ where: { id: count.sheetId }, data: { reopenedAt: new Date(), discrepancyNotes: reason.trim() } });
  await audit(actor, "reopen_count", "service_count", countId, reason.trim(), { status: count.status }, { status: "draft" });
  return saved;
}

export async function correctContribution(actor: FinanceActor, contributionId: string, input: { kind: "reversal" | "adjustment"; nextAmountCents?: number; reason: string }) {
  assertFinanceAction(actor, "correct");
  assertWritesAllowed();
  if (!input.reason.trim()) throw new FinanceInputError("A reason is required.");
  const contribution = await prisma.financeContribution.findUnique({ where: { id: contributionId }, include: { adjustments: true, allocations: true } });
  if (!contribution) throw new FinanceInputError("Contribution not found.");
  const plan = planCorrection({
    originalCents: contribution.amountCents,
    priorDeltaCents: contribution.adjustments.reduce((total, row) => total + row.deltaCents, 0),
    kind: input.kind,
    nextAmountCents: input.nextAmountCents,
  });
  if ("error" in plan) throw new FinanceInputError(plan.error);
  await prisma.financeAdjustment.create({
    data: { id: id("fadj"), contributionId, deltaCents: plan.deltaCents, reason: input.reason.trim(), actorId: actor.user.id, actorName: actor.user.name },
  });
  await prisma.financeContribution.update({ where: { id: contributionId }, data: { status: plan.nextStatus } });
  for (const allocation of contribution.allocations) {
    if (!allocation.givingRecordId) continue;
    const share = contribution.amountCents === 0 ? 0 : Math.round((allocation.amountCents / contribution.amountCents) * plan.effectiveCents);
    await prisma.givingRecord.update({
      where: { id: allocation.givingRecordId },
      data: { effectiveAmount: dollarsFromCents(share), amountCents: share, anedotReversalStatus: plan.nextStatus === "reversed" ? "full" : "partial" },
    });
  }
  await audit(actor, input.kind, "contribution", contributionId, input.reason.trim(), { amountCents: contribution.amountCents }, plan);
  await import("@/lib/covenant-partners/server")
    .then((covenant) => covenant.syncContributionCorrection(contributionId))
    .catch((error) => console.error("[covenant] correction sync skipped", error));
  return { effectiveCents: plan.effectiveCents, status: plan.nextStatus };
}

async function giftsForReport(): Promise<ReportGift[]> {
  const rows = await prisma.financeContribution.findMany({ include: { allocations: true, adjustments: true } });
  const gifts: ReportGift[] = [];
  for (const row of rows) {
    const factorBase = row.amountCents || 1;
    const effective = effectiveCents(row.amountCents, row.adjustments.map((item) => item.deltaCents));
    for (const allocation of row.allocations) {
      const amount = row.amountCents === 0 ? 0 : Math.round((allocation.amountCents / factorBase) * effective);
      gifts.push({
        id: `${row.id}:${allocation.id}`,
        givenOn: row.givenOn,
        method: row.method,
        fundKey: allocation.fundKey,
        amountCents: amount,
        donorKind: row.donorKind as ReportGift["donorKind"],
        serviceCountId: row.serviceCountId,
        status: row.status === "reversed" || amount <= 0 ? "reversed" : (row.status as "pending" | "verified"),
      });
    }
  }
  return gifts;
}

export async function processorEntriesForRange(start: string, end: string): Promise<ProcessorEntry[]> {
  return processorEntries(start, end);
}

async function processorEntries(start: string, end: string): Promise<ProcessorEntry[]> {
  const excluded = await excludedTestGiftIds();
  const records = (await prisma.givingRecord.findMany({
    where: { givenOn: { gte: start, lte: end }, source: { in: ["stripe", "anedot"] } },
  })).filter((record) => !excluded.has(record.id));
  const linked = new Set(
    (await prisma.financeContributionAllocation.findMany({ where: { givingRecordId: { not: null } }, select: { givingRecordId: true } }))
      .map((row) => row.givingRecordId),
  );
  const anedot = await prisma.givingAnedotDonationLedger.findMany({
    where: { givingRecordId: { in: records.map((record) => record.id) } },
  });
  const intentIds = anedot.map((row) => row.intentId).filter((value): value is string => Boolean(value));
  const intents = intentIds.length
    ? await prisma.givingAnedotIntent.findMany({ where: { id: { in: intentIds } }, select: { id: true, amount: true } })
    : [];
  const intentAmountById = new Map(intents.map((row) => [row.id, row.amount]));
  const ledgers = new Map(anedot.map((row) => [row.givingRecordId, row]));
  const open = records.filter((record) => !linked.has(record.id));
  const saved = await settlementsFor(open.map((record) => record.id));
  return open.map((record) => {
      const ledger = ledgers.get(record.id);
      const split = presentRecordedFees(splitProcessorGift({
        amount: record.amount,
        effectiveAmount: record.effectiveAmount,
        grossAmount: ledger?.grossAmount,
        netAmount: ledger?.netAmount,
        feeAmount: ledger?.feeAmount,
        reversalStatus: record.anedotReversalStatus,
        intentAmount: ledger?.intentId ? intentAmountById.get(ledger.intentId) : null,
      }), { notes: record.notes, source: record.source });
      const settlement = saved.get(record.id);
      const figures = settlement
        ? figuresFromSettlement(settlement)
        : unsettledOnlineFigures(split.contributionCents + split.refundCents, split.refundCents);
      return {
        givenOn: record.givenOn,
        fundKey: record.fund,
        method: record.source === "anedot" ? "anedot" as const : "stripe" as const,
        grossCents: figures.contributionCents,
        feeCents: figures.processorFeeCents ?? 0,
        processorFeeCents: figures.processorFeeCents,
        coveredFeeCents: figures.additionalDonorPaidCents ?? undefined,
        additionalDonorPaidCents: figures.additionalDonorPaidCents,
        donorFeeAppliedCents: figures.donorFeeAppliedCents,
        excessDonorFeeCoverageCents: figures.excessDonorFeeCoverageCents,
        churchFeeKnown: figures.processorFeeCents != null && figures.churchAbsorbedFeeCents != null,
        churchAbsorbedFeeCents: figures.churchAbsorbedFeeCents,
        netProceedsCents: figures.netProcessorProceedsCents,
        adjustmentCents: figures.adjustmentCents,
        payoutRecorded: figures.payoutRecorded,
        refundCents: figures.refundCents,
      };
    });
}

async function settlementsFor(ids: string[]) {
  if (!ids.length) return new Map<string, Awaited<ReturnType<typeof prisma.givingProcessorSettlement.findMany>>[number]>();
  const rows = await prisma.givingProcessorSettlement.findMany({ where: { givingRecordId: { in: ids } } });
  return new Map(rows.map((row) => [row.givingRecordId, row]));
}

export async function receiptForPdf(actor: FinanceActor, id: string) {
  assertFinanceAction(actor, "export");
  const row = (await financeTransactions()).find((item) => item.id === id);
  if (!row) throw new FinanceInputError("That receipt is not in Finance activity.");
  return row;
}

export async function contributionReport(actor: FinanceActor, start: string, end: string, previousGross?: number | null) {
  assertFinanceAction(actor, "read");
  const [ledgerGifts, counts, processors, funds, sheets, manualRecords, links] = await Promise.all([
    giftsForReport(),
    prisma.financeServiceCount.findMany(),
    processorEntries(start, end),
    storedFunds(),
    prisma.financeWeeklySheet.findMany({ where: { weekEnding: { gte: start, lte: end } } }),
    prisma.givingRecord.findMany({ where: { givenOn: { gte: start, lte: end }, NOT: { source: { in: ["stripe", "anedot"] } } } }),
    prisma.financeContributionAllocation.findMany({ where: { givingRecordId: { not: null } }, select: { givingRecordId: true } }),
  ]);
  const serviceBatches: ReportBatch[] = counts.map((count) => ({
    id: count.id,
    serviceDate: count.serviceDate,
    serviceKey: count.serviceKey,
    status: count.status as ReportBatch["status"],
    lines: Array.isArray(count.lines) ? (count.lines as CountLineInput[]) : [],
  }));
  const legacyBatches = legacySheetsAsBatches(sheets.map((sheet) => ({
    id: sheet.id,
    weekEnding: sheet.weekEnding,
    status: sheet.status,
    lines: Array.isArray(sheet.lines) ? sheet.lines as { fund?: string; method?: string; amount?: number }[] : [],
  })), serviceBatches);
  const linked = new Set(links.map((link) => link.givingRecordId).filter((value): value is string => Boolean(value)));
  const history = attachGiftsToLegacyBatches(historicalManualGifts(manualRecords, linked), [...serviceBatches, ...legacyBatches]);
  const gifts = [...ledgerGifts, ...history];
  const batches = [...serviceBatches, ...legacyBatches];
  const restricted = [...SYSTEM_FUNDS, ...funds.map(asFund)].filter((fund) => fund.restricted).map((fund) => fund.key);
  return buildContributionReport({ start, end, gifts, batches, processors, restrictedFunds: restricted, previousGrossCents: previousGross });
}

export async function searchMembers(actor: FinanceActor, query: string, offset = 0) {
  assertAnyFinanceAction(actor, ["read", "manage_team"]);
  return searchChurchDirectory(query, offset);
}

export async function searchGuestDonors(actor: FinanceActor, query: string) {
  assertFinanceAction(actor, "read");
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return { guests: [] };
  const digits = q.replace(/\D/g, "");
  const [rows, phoneRows] = await Promise.all([
    prisma.financeContribution.findMany({
      where: {
        donorKind: "non_app",
        OR: [
          { donorName: { contains: q, mode: "insensitive" } },
          { donorEmail: { contains: q, mode: "insensitive" } },
          { donorPhone: { contains: q } },
        ],
      },
      select: { donorName: true, donorEmail: true, donorPhone: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    digits.length >= 3
      ? prisma.$queryRaw<{ donorName: string; donorEmail: string | null; donorPhone: string | null }[]>`
          SELECT "donorName", "donorEmail", "donorPhone"
          FROM "FinanceContribution"
          WHERE "donorKind" = 'non_app'
            AND "donorPhone" IS NOT NULL
            AND regexp_replace("donorPhone", '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
          ORDER BY "createdAt" DESC
          LIMIT 20
        `
      : Promise.resolve([]),
  ]);
  const combined = [...rows, ...phoneRows];
  const seen = new Set<string>();
  const guests: { donorName: string; donorEmail: string | null; donorPhone: string | null }[] = [];
  for (const row of combined) {
    const key = `${(row.donorEmail || "").toLowerCase()}|${row.donorName.trim().toLowerCase()}|${row.donorPhone || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    guests.push({ donorName: row.donorName, donorEmail: row.donorEmail, donorPhone: row.donorPhone });
    if (guests.length === 8) break;
  }
  return { guests };
}

function actorCapabilities(actor: FinanceActor) {
  const canRead = actorAllows(actor, "read");
  const canCount = actorAllows(actor, "count_read");
  const canReconcileView = actorAllows(actor, "reconcile_view");
  const scope = canRead ? "full" : canCount ? "counts" : canReconcileView ? "reconcile" : "access";
  return {
    roles: actor.roles,
    canManageAccess: actor.canManageAccess,
    canRead,
    canApprove: actorAllows(actor, "approve"),
    canCount: actorAllows(actor, "count"),
    canManageFunds: actorAllows(actor, "manage_funds"),
    isSeniorPastor: actor.isSeniorPastor,
    canReconcileView,
    canReconcilePreview: actorAllows(actor, "reconcile_preview"),
    canReconcileApprove: actorAllows(actor, "reconcile_approve"),
    canReconcileExport: actorAllows(actor, "reconcile_export"),
    canReconcileHistory: actorAllows(actor, "reconcile_history"),
    approverName: actor.user.name,
    approverRole: actor.isSeniorPastor ? "Senior Pastor" : financeAccessPresentation(actor.roles).label,
    scope,
  };
}

export type FinanceActivityTransaction = {
  id: string;
  donorName: string;
  donorEmail: string | null;
  userId: string | null;
  method: string;
  amountCents: number;
  chargedCents: number;
  coveredFeeCents: number;
  withheldFeeCents: number;
  refundCents: number;
  netCents: number;
  churchFeeKnown: boolean;
  churchAbsorbedFeeCents: number | null;
  netProceedsCents: number | null;
  processorFeeCents?: number | null;
  additionalDonorPaidCents?: number | null;
  donorFeeAppliedCents?: number | null;
  excessDonorFeeCoverageCents?: number | null;
  adjustmentCents?: number | null;
  payoutStatus: string | null;
  status: "pending" | "verified" | "reversed";
  givenOn: string;
  occurredAt: string;
  paymentSource: string | null;
  reference: string | null;
  allocations: { fundKey: string; amountCents: number }[];
  history: { label: string; at: string }[];
};

function activityStatus(value: string, amountCents: number): FinanceActivityTransaction["status"] {
  if (value === "reversed" || amountCents <= 0) return "reversed";
  if (value === "pending") return "pending";
  return "verified";
}

async function financeTransactions(): Promise<FinanceActivityTransaction[]> {
  const [contributions, records, links] = await Promise.all([
    prisma.financeContribution.findMany({ include: { allocations: true, adjustments: true } }),
    prisma.givingRecord.findMany(),
    prisma.financeContributionAllocation.findMany({ where: { givingRecordId: { not: null } }, select: { givingRecordId: true } }),
  ]);
  const excluded = await excludedTestGiftIds();
  const linked = new Set(links.map((row) => row.givingRecordId).filter((value): value is string => Boolean(value)));
  const processors = records.filter((record) => !linked.has(record.id) && !excluded.has(record.id));
  const donationIds = processors.map((record) => record.anedotDonationId).filter((value): value is string => Boolean(value));
  const processorIds = processors.map((record) => record.id);
  const [ledgers, events, reversals, settlementRows, creditCorrections] = await Promise.all([
    prisma.givingAnedotDonationLedger.findMany({ where: { givingRecordId: { in: processorIds } } }),
    donationIds.length ? prisma.givingAnedotWebhookEvent.findMany({ where: { anedotDonationId: { in: donationIds } }, orderBy: { createdAt: "asc" } }) : Promise.resolve([]),
    donationIds.length ? prisma.givingAnedotAdjustment.findMany({ where: { anedotDonationId: { in: donationIds } }, orderBy: { createdAt: "asc" } }) : Promise.resolve([]),
    settlementsFor(processorIds),
    processorIds.length
      ? prisma.financeAuditEvent.findMany({
        where: { action: "anedot_giving_credit_correction", entityId: { in: processorIds } },
        orderBy: { createdAt: "asc" },
        select: { entityId: true, summary: true, createdAt: true, actorName: true },
      })
      : Promise.resolve([]),
  ]);
  const intentIds = ledgers.map((row) => row.intentId).filter((value): value is string => Boolean(value));
  const intents = intentIds.length
    ? await prisma.givingAnedotIntent.findMany({ where: { id: { in: intentIds } }, select: { id: true, amount: true } })
    : [];
  const intentAmountById = new Map(intents.map((row) => [row.id, row.amount]));
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const rows: FinanceActivityTransaction[] = contributions.map((row) => {
    const remaining = effectiveCents(row.amountCents, row.adjustments.map((item) => item.deltaCents));
    const status = activityStatus(row.status, remaining);
    return {
      id: row.id,
      donorName: row.donorName,
      donorEmail: row.donorEmail,
      userId: row.userId,
      method: row.method,
      amountCents: status === "reversed" ? 0 : remaining,
      chargedCents: row.amountCents,
      coveredFeeCents: 0,
      withheldFeeCents: 0,
      refundCents: Math.max(0, row.amountCents - remaining),
      netCents: status === "reversed" ? 0 : remaining,
      churchFeeKnown: true,
      churchAbsorbedFeeCents: 0,
      netProceedsCents: null,
      payoutStatus: null,
      status,
      givenOn: row.givenOn,
      occurredAt: row.createdAt.toISOString(),
      paymentSource: null,
      reference: row.reference,
      allocations: row.allocations.map((line) => ({ fundKey: line.fundKey, amountCents: line.amountCents })),
      history: [
        { label: "Gift recorded", at: row.createdAt.toISOString() },
        ...row.adjustments.map((item) => ({ label: item.reason, at: item.createdAt.toISOString() })),
      ],
    };
  });
  for (const record of processors) {
    const ledger = ledgerByGift.get(record.id);
    const split = presentRecordedFees(splitProcessorGift({
      amount: record.amount,
      effectiveAmount: record.effectiveAmount,
      grossAmount: ledger?.grossAmount,
      netAmount: ledger?.netAmount,
      feeAmount: ledger?.feeAmount,
      reversalStatus: record.anedotReversalStatus,
      intentAmount: ledger?.intentId ? intentAmountById.get(ledger.intentId) : null,
    }), { notes: record.notes, source: record.source });
    const settlement = settlementRows.get(record.id);
    const figures = settlement ? figuresFromSettlement(settlement) : null;
    const churchFeeKnown = figures
      ? figures.processorFeeCents != null && figures.churchAbsorbedFeeCents != null
      : false;
    const donationId = record.anedotDonationId;
    const eventRows = donationId ? events.filter((event) => event.anedotDonationId === donationId) : [];
    const reversalRows = donationId ? reversals.filter((event) => event.anedotDonationId === donationId) : [];
    rows.push({
      id: record.id,
      donorName: record.donorName,
      donorEmail: record.donorEmail,
      userId: record.userId,
      method: record.method || record.source,
      amountCents: figures?.contributionCents ?? split.contributionCents,
      chargedCents: settlement?.chargedCents ?? split.chargedCents,
      coveredFeeCents: figures?.additionalDonorPaidCents ?? 0,
      withheldFeeCents: figures?.processorFeeCents ?? 0,
      refundCents: figures?.refundCents ?? split.refundCents,
      netCents: (figures?.contributionCents ?? split.contributionCents) - (figures?.refundCents ?? split.refundCents),
      churchFeeKnown,
      churchAbsorbedFeeCents: figures?.churchAbsorbedFeeCents ?? null,
      netProceedsCents: figures?.netProcessorProceedsCents ?? null,
      payoutStatus: settlement?.payoutStatus ?? null,
      processorFeeCents: figures?.processorFeeCents ?? null,
      additionalDonorPaidCents: figures?.additionalDonorPaidCents ?? null,
      donorFeeAppliedCents: figures?.donorFeeAppliedCents ?? null,
      excessDonorFeeCoverageCents: figures?.excessDonorFeeCoverageCents ?? null,
      adjustmentCents: figures?.adjustmentCents ?? null,
      status: split.status,
      givenOn: record.givenOn,
      occurredAt: record.createdAt.toISOString(),
      paymentSource: ledger?.paymentSource ?? null,
      reference: donationId || record.stripeSessionId || record.stripeInvoiceId,
      allocations: [{ fundKey: record.fund, amountCents: split.status === "reversed" ? split.chargedCents : split.contributionCents }],
      history: [
        { label: "Gift recorded", at: record.createdAt.toISOString() },
        ...eventRows.map((event) => ({ label: event.eventType.replace(/_/g, " "), at: event.createdAt.toISOString() })),
        ...reversalRows.map((event) => ({ label: event.eventType.replace(/_/g, " "), at: event.createdAt.toISOString() })),
        ...creditCorrections
          .filter((event) => event.entityId === record.id)
          .map((event) => ({ label: `${event.summary} Authorized by ${event.actorName}.`, at: event.createdAt.toISOString() })),
      ],
    });
  }
  return rows.sort((a, b) => (a.givenOn === b.givenOn ? b.id.localeCompare(a.id) : b.givenOn.localeCompare(a.givenOn)));
}

export async function listActivity(actor: FinanceActor) {
  assertFinanceAction(actor, "read");
  return { transactions: await financeTransactions() };
}

export async function financeDashboard(actor: FinanceActor) {
  const caps = actorCapabilities(actor);
  if (caps.scope === "counts") {
    assertFinanceAction(actor, "count_read");
    const counts = await prisma.financeServiceCount.findMany({
      orderBy: { serviceDate: "desc" },
      take: 12,
      select: { id: true, serviceDate: true, serviceKey: true, status: true },
    });
    return { ...caps, pending: 0, counts, recent: [], weekGrossCents: 0, weekLabel: "", weekStart: "", weekEnd: "" };
  }
  if (caps.scope === "reconcile") {
    assertFinanceAction(actor, "reconcile_view");
    return {
      ...caps,
      pending: 0,
      counts: [],
      recent: [],
      weekGrossCents: 0,
      weekLabel: "",
      weekStart: "",
      weekEnd: "",
      processorStatus: await processorReconciliationStatus(actor),
      automaticQueue: await automaticQueue(),
      testTransactions: await classifiedTestGifts().catch(() => []),
      reconciliationSummary: await reconciliationSummaryForDashboard(),
      reconciliationNotices: actor.isSeniorPastor ? await reconciliationNotices(actor.user.id) : [],
      approvalHistory: caps.canReconcileHistory ? await reconciliationApprovalHistory() : [],
      anedotReviews: await anedotPaymentAlerts(),
    };
  }
  if (caps.scope === "access") {
    assertFinanceAction(actor, "manage_team");
    return { ...caps, pending: 0, counts: [], recent: [], weekGrossCents: 0, weekLabel: "", weekStart: "", weekEnd: "" };
  }
  assertFinanceAction(actor, "read");
  const week = denverWeek(denverIsoDate());
  const report = await contributionReport(actor, week.startMonday, week.endSunday);
  const [pending, counts, transactions] = await Promise.all([
    prisma.financeContribution.count({ where: { status: "pending" } }),
    prisma.financeServiceCount.findMany({ orderBy: { serviceDate: "desc" }, take: 12 }),
    financeTransactions(),
  ]);
  const recent = transactions
    .filter((row) => row.givenOn >= week.startMonday && row.givenOn <= week.endSunday)
    .slice(0, 8);
  return {
    pending,
    counts,
    recent: recent.map((row) => ({
      id: row.id,
      donorName: row.donorName,
      donorEmail: row.donorEmail,
      userId: row.userId,
      method: row.method,
      fundKey: row.allocations.length === 1 ? row.allocations[0]?.fundKey ?? "" : "",
      amountCents: row.amountCents,
      status: row.status,
      allocations: row.allocations,
      givenOn: row.givenOn,
      occurredAt: row.occurredAt,
    })),
    weekGrossCents: report.grossCents,
    weekStart: week.startMonday,
    weekEnd: week.endSunday,
    weekLabel: formatWeekLabel(week.startMonday, week.endSunday),
    ...actorCapabilities(actor),
    ...(actorAllows(actor, "reconcile_view") ? {
      processorStatus: await processorReconciliationStatus(actor),
      automaticQueue: await automaticQueue(),
      testTransactions: await classifiedTestGifts().catch(() => []),
      reconciliationSummary: await reconciliationSummaryForDashboard(),
    } : {}),
    reconciliationNotices: actor.isSeniorPastor ? await reconciliationNotices(actor.user.id) : [],
    approvalHistory: actorAllows(actor, "reconcile_history") ? await reconciliationApprovalHistory() : [],
    anedotReviews: await anedotPaymentAlerts(),
  };
}

async function anedotPaymentAlerts() {
  try {
    const rows = await prisma.givingAnedotReviewItem.findMany({
      where: { status: { in: ["open", "noted"] } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        reason: true,
        status: true,
        donorName: true,
        intentFund: true,
        providerFund: true,
        intentAmount: true,
        grossAmount: true,
        netAmount: true,
        feeAmount: true,
        anedotDonationId: true,
      },
    });
    const ids = rows.map((row) => row.anedotDonationId);
    const settlements = ids.length
      ? await prisma.givingAnedotPendingSettlement.findMany({
          where: { anedotDonationId: { in: ids } },
          select: { anedotDonationId: true, settlementAt: true },
        }).catch(() => [])
      : [];
    const settlementAt = new Map(settlements.map((row) => [row.anedotDonationId, row.settlementAt?.toISOString() ?? null]));
    return rows.map((row) => ({ ...row, settlementAt: settlementAt.get(row.anedotDonationId) ?? null }));
  } catch {
    console.error("[finance-team] anedot review list unavailable");
    return [];
  }
}

async function reconciliationSummaryForDashboard() {
  try {
    const { reconciliationSummarySchedule, summaryScheduleLabel } = await import("@/lib/finance-team/processor-weekly-summary");
    const schedule = await reconciliationSummarySchedule();
    return {
      weekday: schedule.weekday,
      hour: schedule.hour,
      label: summaryScheduleLabel(schedule.weekday, schedule.hour),
      latest: schedule.latest,
    };
  } catch {
    console.error("[finance-team] reconciliation summary unavailable");
    return null;
  }
}

export async function saveProcessorSummarySchedule(actor: FinanceActor, weekday: number, hour: number) {
  assertFinanceAction(actor, "manage_funds");
  assertWritesAllowed();
  const { saveReconciliationSummarySchedule, summaryScheduleLabel } = await import("@/lib/finance-team/processor-weekly-summary");
  try {
    const saved = await saveReconciliationSummarySchedule(actor.user.id, weekday, hour);
    return {
      weekday: saved.weekday,
      hour: saved.hour,
      label: summaryScheduleLabel(saved.weekday, saved.hour),
      latest: saved.latest,
    };
  } catch (error) {
    throw new FinanceInputError(error instanceof Error ? error.message : "Choose a valid summary schedule.");
  }
}

async function automaticQueue() {
  try {
    return await automaticReconciliationSummary();
  } catch (error) {
    console.error("[finance-team] reconciliation queue unavailable");
    return { counts: {}, recent: [] };
  }
}

async function reconciliationApprovalHistory() {
  return prisma.financeAuditEvent.findMany({
    where: { action: { in: ["processor_reconciliation_approved", "anedot_giving_credit_correction"] } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, actorId: true, actorName: true, summary: true, createdAt: true, after: true },
  });
}

async function reconciliationNotices(pastorId: string) {
  const events = await prisma.financeAuditEvent.findMany({
    where: { action: "processor_reconciliation_approved", actorId: { not: pastorId } },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, summary: true, createdAt: true },
  });
  return events.map((event) => ({ ...event, href: `/finance/reconciliation#approval-${event.id}` }));
}

export async function listPending(actor: FinanceActor) {
  assertFinanceAction(actor, "read");
  const [contributions, intents] = await Promise.all([
    prisma.financeContribution.findMany({ where: { status: "pending" }, orderBy: { createdAt: "desc" }, include: { allocations: true } }),
    prisma.givingHubOffPlatformIntent.findMany({ where: { status: "pending_finance" }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const members = await prisma.user.findMany({
    where: { id: { in: intents.map((intent) => intent.userId) } },
    select: { id: true, name: true, displayName: true, email: true, phone: true },
  });
  const memberById = new Map(members.map((member) => [member.id, member]));
  return {
    contributions,
    intents: intents.map((intent) => ({ ...intent, member: memberById.get(intent.userId) ?? null })),
  };
}

export async function listDonors(actor: FinanceActor) {
  assertFinanceAction(actor, "read");
  const rows = await financeTransactions();
  const year = new Date().toLocaleDateString("en-CA", { timeZone: "America/Denver" }).slice(0, 4);
  const gifts = rows
    .filter((row) => row.donorName.trim().toLowerCase() !== "anonymous")
    .map((row) => ({
      id: row.id,
      donorKind: row.userId ? "member" : "non_app",
      donorName: row.donorName,
      donorEmail: row.donorEmail,
      donorPhone: null as string | null,
      userId: row.userId,
      amountCents: row.amountCents,
      method: row.method,
      status: row.status,
      givenOn: row.givenOn,
      allocations: row.allocations,
    }));
  return { donors: buildDonorDirectory(gifts, year), gifts };
}

export async function listAcknowledgments(actor: FinanceActor) {
  assertFinanceAction(actor, "read");
  return prisma.financeAcknowledgment.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { contribution: { select: { donorName: true, givenOn: true } } } });
}

export async function saveFund(actor: FinanceActor, input: { key: string; label: string; restricted: boolean }) {
  assertFinanceAction(actor, "manage_funds");
  assertWritesAllowed();
  const error = validateCustomFund(input);
  if (error) throw new FinanceInputError(error);
  const key = input.key.trim().toLowerCase().replace(/\s+/g, "_");
  const saved = await prisma.financeFund.upsert({
    where: { key },
    create: { key, label: input.label.trim(), restricted: input.restricted, system: false, sortOrder: 100 },
    update: { label: input.label.trim(), restricted: input.restricted, active: true },
  });
  await audit(actor, "save_fund", "fund", key, `Saved fund ${saved.label}`);
  return saved;
}

const FINANCE_JOB_PERMISSIONS = Object.values(FINANCE_ROLE_PERMISSION);

function accessSnapshot(grants: { permission: string; active: boolean }[]) {
  const job = grants.filter((grant) => grant.permission !== FINANCE_ACCESS_ADMIN_PERMISSION && !grant.permission.startsWith("finance.reconcile_") && !grant.permission.startsWith("finance.deny.reconcile_"));
  const admin = grants.find((grant) => grant.permission === FINANCE_ACCESS_ADMIN_PERMISSION);
  const rolesFor = (rows: { permission: string }[]) => rows
    .map((grant) => roleFromPermission(grant.permission))
    .filter((role): role is FinanceRole => Boolean(role));
  const activeRoles = rolesFor(job.filter((grant) => grant.active));
  const inactiveRoles = rolesFor(job.filter((grant) => !grant.active));
  const roles = activeRoles.length ? activeRoles : inactiveRoles;
  const presentation = roles.length
    ? financeAccessPresentation(roles)
    : { level: "none", label: admin ? "Access administrator" : "No finance role" };
  const status = activeRoles.length ? "active" : job.length ? "suspended" : admin?.active ? "active" : "suspended";
  return {
    roles,
    label: presentation.label,
    level: presentation.level,
    status,
    accessAdministrator: Boolean(admin?.active),
  };
}

function reconcileFlags(roles: readonly FinanceRole[], grants: { permission: string; active: boolean }[]) {
  const active = new Set(grants.filter((grant) => grant.active).map((grant) => grant.permission));
  const defaults = new Set(defaultReconcileActions(roles));
  const flags = { view: false, preview: false, approve: false, export: false, history: false };
  for (const action of FINANCE_RECONCILE_ACTIONS) {
    const short = action.replace("reconcile_", "") as keyof typeof flags;
    const denied = active.has(financeReconcileDenyPermission(action));
    const granted = active.has(FINANCE_RECONCILE_PERMISSION[action]);
    flags[short] = denied ? false : granted || defaults.has(action);
  }
  return flags;
}

async function financeGrantsFor(userId: string) {
  return prisma.delegatedPermission.findMany({
    where: { userId, permission: { in: [...FINANCE_JOB_PERMISSIONS, FINANCE_ACCESS_ADMIN_PERMISSION] } },
    select: { permission: true, active: true },
  });
}

const RECONCILE_INPUT = {
  view: "reconcile_view",
  preview: "reconcile_preview",
  approve: "reconcile_approve",
  export: "reconcile_export",
  history: "reconcile_history",
} as const;

async function syncReconcilePermissions(
  actor: FinanceActor,
  userId: string,
  roles: readonly FinanceRole[],
  wanted: Partial<Record<keyof typeof RECONCILE_INPUT, boolean>> | undefined,
) {
  if (!actor.isSeniorPastor || !wanted) return;
  const defaults = new Set(defaultReconcileActions(roles));
  for (const [short, action] of Object.entries(RECONCILE_INPUT) as Array<[keyof typeof RECONCILE_INPUT, FinanceReconcileAction]>) {
    const on = wanted[short] === true;
    const grant = FINANCE_RECONCILE_PERMISSION[action];
    const deny = financeReconcileDenyPermission(action);
    if (on && !defaults.has(action)) {
      await prisma.delegatedPermission.upsert({
        where: { userId_permission: { userId, permission: grant } },
        create: { userId, permission: grant, grantedBy: actor.user.id, active: true },
        update: { grantedBy: actor.user.id, active: true },
      });
      await prisma.delegatedPermission.deleteMany({ where: { userId, permission: deny } });
    } else if (!on && defaults.has(action)) {
      await prisma.delegatedPermission.upsert({
        where: { userId_permission: { userId, permission: deny } },
        create: { userId, permission: deny, grantedBy: actor.user.id, active: true },
        update: { grantedBy: actor.user.id, active: true },
      });
      await prisma.delegatedPermission.deleteMany({ where: { userId, permission: grant } });
    } else {
      await prisma.delegatedPermission.deleteMany({ where: { userId, permission: { in: [grant, deny] } } });
    }
  }
}

export async function setFinanceAccess(
  actor: FinanceActor,
  userId: string,
  input: {
    status: "active" | "suspended" | "revoked";
    level?: string;
    accessAdministrator?: boolean;
    reconcile?: Partial<Record<keyof typeof RECONCILE_INPUT, boolean>>;
  },
) {
  assertFinanceAction(actor, "manage_team");
  assertWritesAllowed();
  const memberId = userId.trim();
  if (!memberId) throw new FinanceInputError("Choose a member from the directory.");
  const member = await prisma.user.findUnique({
    where: { id: memberId },
    select: { id: true, name: true, displayName: true },
  });
  if (!member) throw new FinanceInputError("Choose a member from the directory.");
  if (input.accessAdministrator !== undefined && !actor.isSeniorPastor) throw new FinanceAuthError();
  const beforeGrants = await financeGrantsFor(member.id);
  const before = accessSnapshot(beforeGrants);
  const name = member.displayName?.trim() || member.name;
  const level = input.level && isFinanceAccessLevel(input.level) ? input.level : null;
  if (input.status === "active" && input.level && !level && input.level !== "reconcile") {
    throw new FinanceInputError("Choose Finance Administrator, Finance Officer, or Sunday Offering Counter.");
  }

  const reconcileLevel = input.level === "reconcile";
  const reconcileOnly = input.status === "active" && !level && (reconcileLevel || Boolean(input.reconcile && Object.values(input.reconcile).some(Boolean)));
  if (input.status === "revoked") {
    await prisma.delegatedPermission.deleteMany({ where: { userId: member.id, permission: { in: [...FINANCE_JOB_PERMISSIONS, ...financeReconcilePermissionKeys()] } } });
    if (actor.isSeniorPastor) {
      await prisma.delegatedPermission.deleteMany({ where: { userId: member.id, permission: FINANCE_ACCESS_ADMIN_PERMISSION } });
    }
  } else if (input.status === "suspended") {
    await prisma.delegatedPermission.updateMany({
      where: { userId: member.id, permission: { in: [...FINANCE_JOB_PERMISSIONS, ...financeReconcilePermissionKeys()] } },
      data: { active: false },
    });
    if (actor.isSeniorPastor) {
      await prisma.delegatedPermission.updateMany({
        where: { userId: member.id, permission: FINANCE_ACCESS_ADMIN_PERMISSION },
        data: { active: false },
      });
    }
  } else if (reconcileLevel) {
    await prisma.delegatedPermission.deleteMany({ where: { userId: member.id, permission: { in: FINANCE_JOB_PERMISSIONS } } });
  } else if (level) {
    const nextRoles = rolesForAccessLevel(level);
    const nextPermissions = nextRoles.map((role) => FINANCE_ROLE_PERMISSION[role]);
    const remove = FINANCE_JOB_PERMISSIONS.filter((permission) => !nextPermissions.includes(permission));
    await prisma.$transaction([
      prisma.delegatedPermission.deleteMany({ where: { userId: member.id, permission: { in: remove } } }),
      ...nextPermissions.map((permission) => prisma.delegatedPermission.upsert({
        where: { userId_permission: { userId: member.id, permission } },
        create: { userId: member.id, permission, grantedBy: actor.user.id, active: true },
        update: { grantedBy: actor.user.id, active: true },
      })),
    ]);
  } else if (!reconcileOnly) {
    const restored = await prisma.delegatedPermission.updateMany({
      where: { userId: member.id, permission: { in: [...FINANCE_JOB_PERMISSIONS, ...financeReconcilePermissionKeys()] } },
      data: { active: true },
    });
    if (actor.isSeniorPastor) {
      await prisma.delegatedPermission.updateMany({
        where: { userId: member.id, permission: FINANCE_ACCESS_ADMIN_PERMISSION },
        data: { active: true },
      });
    }
    if (restored.count === 0 && !beforeGrants.some((grant) => grant.permission === FINANCE_ACCESS_ADMIN_PERMISSION) && !reconcileOnly) {
      throw new FinanceInputError("Choose Finance Administrator, Finance Officer, or Sunday Offering Counter.");
    }
  }

  if (input.status === "active") {
    const roles = level ? rolesForAccessLevel(level) : reconcileLevel ? [] : before.roles;
    await syncReconcilePermissions(actor, member.id, roles, input.reconcile);
  }

  if (actor.isSeniorPastor && typeof input.accessAdministrator === "boolean" && input.status !== "revoked" && input.status !== "suspended") {
    if (input.accessAdministrator) {
      await prisma.delegatedPermission.upsert({
        where: { userId_permission: { userId: member.id, permission: FINANCE_ACCESS_ADMIN_PERMISSION } },
        create: { userId: member.id, permission: FINANCE_ACCESS_ADMIN_PERMISSION, grantedBy: actor.user.id, active: true },
        update: { grantedBy: actor.user.id, active: true },
      });
    } else {
      await prisma.delegatedPermission.deleteMany({ where: { userId: member.id, permission: FINANCE_ACCESS_ADMIN_PERMISSION } });
    }
  }

  const after = accessSnapshot(await financeGrantsFor(member.id));
  const verb = input.status === "revoked" ? "Revoked finance access" : input.status === "suspended" ? "Suspended finance access" : before.level === "none" ? "Granted finance access" : "Changed finance access";
  await audit(actor, "finance_access", "member", member.id, `${verb} for ${name}: ${after.label}`, before, after);
  return after;
}

export async function grantFinanceRole(actor: FinanceActor, userId: string, role: string, enabled: boolean) {
  if (!enabled) return setFinanceAccess(actor, userId, { status: "revoked" });
  const level: FinanceAccessLevel | null = role === "director"
    ? "administrator"
    : role === "counter"
      ? "counter"
      : role === "entry" || role === "reviewer"
        ? "officer"
        : null;
  if (!level) throw new FinanceInputError("Choose Finance Administrator, Finance Officer, or Sunday Offering Counter.");
  return setFinanceAccess(actor, userId, { status: "active", level });
}

async function loadStatementDraft(actor: FinanceActor, input: { donorName: string; userId?: string; email?: string; start: string; end: string }) {
  assertFinanceAction(actor, "statement");
  const donorKey = donorIdentityKey({ userId: input.userId, email: input.email });
  if (!donorKey) throw new FinanceInputError("Choose the member or enter the donor email. Statements are not matched by name alone.");
  const setting = await prisma.financeSetting.findUnique({ where: { key: "statement_language" } });
  const rows = await prisma.financeContribution.findMany({
    where: {
      status: "verified",
      givenOn: { gte: input.start, lte: input.end },
      ...(input.userId ? { userId: input.userId } : { donorEmail: input.email!.trim().toLowerCase() }),
    },
    include: { allocations: true, adjustments: true },
  });
  const linked = new Set(rows.flatMap((row) => row.allocations.map((allocation) => allocation.givingRecordId).filter((value): value is string => Boolean(value))));
  const excluded = await excludedTestGiftIds();
  const history = (await prisma.givingRecord.findMany({
    where: {
      givenOn: { gte: input.start, lte: input.end },
      ...(input.userId ? { userId: input.userId } : { donorEmail: input.email!.trim().toLowerCase() }),
      ...(linked.size ? { id: { notIn: [...linked] } } : {}),
    },
  })).filter((record) => !excluded.has(record.id));
  const lines = rows.flatMap((row) => {
    const effective = effectiveCents(row.amountCents, row.adjustments.map((item) => item.deltaCents));
    return row.allocations.map((allocation) => ({
      givenOn: row.givenOn,
      fundKey: allocation.fundKey,
      method: row.method,
      amountCents: row.amountCents === 0 ? 0 : Math.round((allocation.amountCents / row.amountCents) * effective),
    }));
  }).filter((line) => line.amountCents > 0);
  const ledgers = history.length
    ? await prisma.givingAnedotDonationLedger.findMany({ where: { givingRecordId: { in: history.map((record) => record.id) } } })
    : [];
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const historyLines = history.map((record) => {
    const ledger = ledgerByGift.get(record.id);
    const split = splitProcessorGift({
      amount: record.amount,
      effectiveAmount: record.effectiveAmount,
      grossAmount: ledger?.grossAmount,
      netAmount: ledger?.netAmount,
      feeAmount: ledger?.feeAmount,
      reversalStatus: record.anedotReversalStatus,
    });
    return { givenOn: record.givenOn, fundKey: record.fund, method: record.method, amountCents: split.contributionCents };
  }).filter((line) => line.amountCents > 0);
  const refunds = rows.flatMap((row) => {
    const effective = effectiveCents(row.amountCents, row.adjustments.map((item) => item.deltaCents));
    const refunded = row.amountCents - effective;
    if (refunded <= 0) return [];
    return [{ givenOn: row.givenOn, amountCents: refunded, reason: row.adjustments.map((item) => item.reason).filter(Boolean).join("; ") || "Refund" }];
  });
  const adjustments = rows.flatMap((row) => row.adjustments.map((item) => ({
    givenOn: row.givenOn,
    deltaCents: item.deltaCents,
    reason: item.reason,
  })));
  const statement = buildDonorStatement({
    donorName: input.donorName,
    start: input.start,
    end: input.end,
    lines: [...lines, ...historyLines],
    refunds,
    adjustments,
    addendum: setting?.value || DEFAULT_STATEMENT_LANGUAGE,
  });
  return { donorKey, statement };
}

export async function draftStatement(actor: FinanceActor, input: { donorName: string; userId?: string; email?: string; start: string; end: string }) {
  const { donorKey, statement } = await loadStatementDraft(actor, input);
  const issue = await prisma.financeStatementIssue.create({
    data: {
      id: id("fstmt"),
      donorKey,
      donorName: input.donorName,
      rangeStart: input.start,
      rangeEnd: input.end,
      totalCents: statement.totalCents,
      status: "draft",
      createdBy: actor.user.id,
    },
  });
  await audit(actor, "draft_statement", "statement", issue.id, `Draft statement for ${input.donorName}`);
  return { statement, issue };
}

export async function statementForPdf(actor: FinanceActor, input: { donorName: string; userId?: string; email?: string; start: string; end: string }) {
  const { donorKey, statement } = await loadStatementDraft(actor, input);
  const issued = await issuedStatementSnapshot(donorKey, input.start, input.end);
  return applyIssuedIdentity(statement, issued, await currentChurchEin());
}

export async function serviceCountForPdf(actor: FinanceActor, countId: string) {
  assertAnyFinanceAction(actor, ["read", "count_read"]);
  const count = await prisma.financeServiceCount.findUnique({ where: { id: countId } });
  if (!count) throw new FinanceInputError("That count was not found.");
  const lines = Array.isArray(count.lines) ? count.lines as { fundKey?: string; method?: string; amountCents?: number }[] : [];
  return {
    serviceDate: count.serviceDate,
    serviceKey: count.serviceKey,
    status: count.status,
    countedByName: count.countedByName,
    notes: count.discrepancyNotes,
    lines: lines
      .filter((line) => line.fundKey && line.method && typeof line.amountCents === "number")
      .map((line) => ({ fundKey: String(line.fundKey), method: String(line.method), amountCents: Number(line.amountCents) })),
  };
}

export async function listStatementIssues(actor: FinanceActor) {
  assertFinanceAction(actor, "statement");
  const issues = await prisma.financeStatementIssue.findMany({ orderBy: { createdAt: "desc" }, take: 80 });
  return issues.map((issue) => ({ ...issue, delivery: "not_sent" as const }));
}

export async function draftAnnualStatements(actor: FinanceActor, year: string) {
  assertFinanceAction(actor, "statement");
  assertWritesAllowed();
  if (!/^\d{4}$/.test(year)) throw new FinanceInputError("Choose a four-digit year.");
  const rows = await financeTransactions();
  const donors = buildDonorDirectory(rows, year).filter((donor) => donor.annualCents > 0 && (donor.userId || donor.donorEmail));
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  let drafts = 0;
  for (const donor of donors.slice(0, 500)) {
    await draftStatement(actor, {
      donorName: donor.donorName,
      userId: donor.userId ?? undefined,
      email: donor.donorEmail ?? undefined,
      start,
      end,
    });
    drafts += 1;
  }
  return { year, drafts, delivery: "not_sent" as const };
}

export async function correctStatement(actor: FinanceActor, issueId: string) {
  assertFinanceAction(actor, "statement");
  assertWritesAllowed();
  const current = await prisma.financeStatementIssue.findUnique({ where: { id: issueId } });
  if (!current || current.status === "draft") throw new FinanceInputError("Choose an issued statement to correct.");
  const userId = current.donorKey.startsWith("member:") ? current.donorKey.slice("member:".length) : undefined;
  const email = current.donorKey.startsWith("email:") ? current.donorKey.slice("email:".length) : undefined;
  if (!userId && !email) throw new FinanceInputError("That statement has no stable donor identity.");
  await prisma.financeStatementIssue.update({ where: { id: issueId }, data: { status: "corrected" } });
  const replacement = await draftStatement(actor, {
    donorName: current.donorName,
    userId,
    email,
    start: current.rangeStart,
    end: current.rangeEnd,
  });
  await audit(actor, "correct_statement", "statement", issueId, `Opened a corrected draft for ${current.donorName}`);
  return replacement;
}

async function currentChurchEin() {
  const row = await prisma.financeSetting.findUnique({ where: { key: CHURCH_EIN_SETTING }, select: { value: true } });
  return normalizeChurchEin(row?.value || "") || DEFAULT_CHURCH_EIN;
}

export async function churchLegalSettings(actor: FinanceActor) {
  assertAnyFinanceAction(actor, ["read", "statement"]);
  const ein = await currentChurchEin();
  return {
    ein,
    canEdit: canEditChurchEin(actor),
    letterhead: churchLetterhead(ein),
  };
}

export async function saveChurchEin(actor: FinanceActor, value: string) {
  if (!canEditChurchEin(actor)) throw new FinanceAuthError();
  assertWritesAllowed();
  const ein = normalizeChurchEin(value);
  if (!ein) throw new FinanceInputError("Enter the church EIN as nine digits.");
  const before = await prisma.financeSetting.findUnique({ where: { key: CHURCH_EIN_SETTING }, select: { value: true } });
  await prisma.financeSetting.upsert({
    where: { key: CHURCH_EIN_SETTING },
    create: { key: CHURCH_EIN_SETTING, value: ein, updatedBy: actor.user.id },
    update: { value: ein, updatedBy: actor.user.id },
  });
  await audit(actor, "save_church_ein", "setting", CHURCH_EIN_SETTING, "Updated the church EIN used on official statements", { ein: before?.value ?? null }, { ein });
  return churchLegalSettings(actor);
}

async function issuedStatementSnapshot(donorKey: string, start: string, end: string) {
  return prisma.financeStatementIssue.findFirst({
    where: { donorKey, status: "issued", rangeStart: start, rangeEnd: end },
    select: { identitySnapshot: true },
  });
}

function applyIssuedIdentity<T extends { language: string; status: string }>(
  statement: T,
  issued: { identitySnapshot: string | null } | null,
  ein: string,
) {
  if (!issued) {
    return { ...statement, language: contributionStatementLanguage(ein), letterhead: churchLetterhead(ein) };
  }
  if (issued.identitySnapshot) {
    return { ...statement, status: "issued", language: issued.identitySnapshot, letterhead: issued.identitySnapshot };
  }
  return { ...statement, status: "issued", language: LEGACY_ISSUED_STATEMENT_LANGUAGE, letterhead: churchLetterhead(null) };
}

export async function issueStatement(actor: FinanceActor, issueId: string) {
  assertFinanceAction(actor, "statement");
  assertWritesAllowed();
  const current = await prisma.financeStatementIssue.findUnique({ where: { id: issueId } });
  if (!current || current.status !== "draft") throw new FinanceInputError("Only a reviewed draft can be issued.");
  const ein = await currentChurchEin();
  const identitySnapshot = contributionStatementLanguage(ein);
  const issue = await prisma.financeStatementIssue.update({
    where: { id: issueId },
    data: { status: "issued", issuedBy: actor.user.id, issuedAt: new Date(), identitySnapshot },
  });
  await audit(actor, "issue_statement", "statement", issueId, `Issued statement for ${issue.donorName}. Delivery not_sent.`, { status: "draft" }, { status: "issued", ein, delivery: "not_sent" });
  return issue;
}

export async function memberStatementForUser(
  member: { id: string; name: string; email?: string | null },
  input: { start: string; end: string },
) {
  const email = member.email?.trim().toLowerCase();
  const own = email
    ? { OR: [{ userId: member.id }, { userId: null, donorEmail: email }] }
    : { userId: member.id };
  const rows = await prisma.financeContribution.findMany({
    where: { status: "verified", givenOn: { gte: input.start, lte: input.end }, ...own },
    include: { allocations: true, adjustments: true },
  });
  const linked = new Set(rows.flatMap((row) => row.allocations.map((allocation) => allocation.givingRecordId).filter((value): value is string => Boolean(value))));
  const excluded = await excludedTestGiftIds();
  const history = (await prisma.givingRecord.findMany({
    where: {
      givenOn: { gte: input.start, lte: input.end },
      ...own,
      ...(linked.size ? { id: { notIn: [...linked] } } : {}),
    },
  })).filter((record) => !excluded.has(record.id));
  const lines = rows.flatMap((row) => {
    const effective = effectiveCents(row.amountCents, row.adjustments.map((item) => item.deltaCents));
    return row.allocations.map((allocation) => ({
      givenOn: row.givenOn,
      fundKey: allocation.fundKey,
      method: row.method,
      amountCents: row.amountCents === 0 ? 0 : Math.round((allocation.amountCents / row.amountCents) * effective),
    }));
  }).filter((line) => line.amountCents > 0);
  const ledgers = history.length
    ? await prisma.givingAnedotDonationLedger.findMany({ where: { givingRecordId: { in: history.map((record) => record.id) } } })
    : [];
  const ledgerByGift = new Map(ledgers.map((row) => [row.givingRecordId, row]));
  const historyLines = history.map((record) => {
    const ledger = ledgerByGift.get(record.id);
    const split = splitProcessorGift({
      amount: record.amount,
      effectiveAmount: record.effectiveAmount,
      grossAmount: ledger?.grossAmount,
      netAmount: ledger?.netAmount,
      feeAmount: ledger?.feeAmount,
      reversalStatus: record.anedotReversalStatus,
    });
    return { givenOn: record.givenOn, fundKey: record.fund, method: record.method, amountCents: split.contributionCents };
  }).filter((line) => line.amountCents > 0);
  const statement = buildDonorStatement({
    donorName: member.name,
    start: input.start,
    end: input.end,
    lines: [...lines, ...historyLines],
  });
  const issued = await prisma.financeStatementIssue.findFirst({
    where: { donorKey: `member:${member.id}`, status: "issued", rangeStart: input.start, rangeEnd: input.end },
    select: { identitySnapshot: true },
  });
  const prepared = applyIssuedIdentity(statement, issued, await currentChurchEin());
  return { ...prepared, status: issued ? "issued" as const : "personal" as const };
}

export async function logExport(actor: FinanceActor, reportKind: string, format: string, start: string, end: string) {
  assertFinanceAction(actor, "export");
  assertWritesAllowed();
  await prisma.financeExportLog.create({
    data: { id: id("fexp"), actorId: actor.user.id, reportKind, format, rangeStart: start, rangeEnd: end },
  });
}

export async function listFunds(actor: FinanceActor) {
  assertAnyFinanceAction(actor, ["read", "count"]);
  const rows = await storedFunds();
  const customRows = rows.filter(isCustomFund).map(asFund);
  const { reconciliationSummarySchedule, summaryScheduleLabel } = await import("@/lib/finance-team/processor-weekly-summary");
  const summarySchedule = await reconciliationSummarySchedule();
  return {
    system: SYSTEM_FUNDS,
    custom: customRows.filter((fund) => fund.active !== false),
    archived: customRows.filter((fund) => fund.active === false),
    reconciliationSummary: {
      weekday: summarySchedule.weekday,
      hour: summarySchedule.hour,
      label: summaryScheduleLabel(summarySchedule.weekday, summarySchedule.hour),
      latest: summarySchedule.latest,
    },
  };
}

export async function addCountCategory(actor: FinanceActor, label: string) {
  if (!actorAllows(actor, "count") && !actorAllows(actor, "manage_funds")) throw new FinanceAuthError();
  assertWritesAllowed();
  const name = label.trim();
  if (!name) throw new FinanceInputError("A category name is required.");
  const stored = await storedFunds();
  const existing = findCatalogFund(name, stored.map(asFund));
  if (existing && SYSTEM_FUNDS.some((fund) => fund.key === existing.key)) return existing;
  if (existing?.active === false) throw new FinanceInputError("That category is archived. A finance administrator can restore it.");
  if (existing) return existing;
  const key = fundKeyFromLabel(name);
  if (!key) throw new FinanceInputError("Use a category name with letters.");
  const error = validateCustomFund({ key, label: name });
  if (error) throw new FinanceInputError(error);
  const sortOrder = stored.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;
  const saved = await prisma.financeFund.create({
    data: { key, label: name, restricted: false, system: false, active: true, sortOrder },
  });
  await audit(actor, "add_count_category", "fund", key, `Added ${saved.label} while counting`);
  return asFund(saved);
}

async function customFundOrThrow(key: string) {
  const row = await prisma.financeFund.findUnique({ where: { key } });
  if (!row || !isCustomFund(row)) throw new FinanceInputError("Only a custom category can be changed.");
  return row;
}

export async function renameFund(actor: FinanceActor, key: string, label: string) {
  assertFinanceAction(actor, "manage_funds");
  assertWritesAllowed();
  const name = label.trim();
  if (!name) throw new FinanceInputError("A category name is required.");
  await customFundOrThrow(key);
  const saved = await prisma.financeFund.update({ where: { key }, data: { label: name } });
  await audit(actor, "rename_fund", "fund", key, `Renamed category to ${saved.label}`);
  return asFund(saved);
}

export async function archiveFund(actor: FinanceActor, key: string, active: boolean) {
  assertFinanceAction(actor, "manage_funds");
  assertWritesAllowed();
  await customFundOrThrow(key);
  const saved = await prisma.financeFund.update({ where: { key }, data: { active } });
  await audit(actor, active ? "restore_fund" : "archive_fund", "fund", key, active ? `Restored ${saved.label}` : `Archived ${saved.label}`);
  return asFund(saved);
}

export async function reorderFunds(actor: FinanceActor, keys: string[]) {
  assertFinanceAction(actor, "manage_funds");
  assertWritesAllowed();
  const stored = (await storedFunds()).filter(isCustomFund);
  const known = new Set(stored.map((row) => row.key));
  if (keys.some((key) => !known.has(key))) throw new FinanceInputError("Choose categories that already exist.");
  await prisma.$transaction(keys.map((key, index) => prisma.financeFund.update({ where: { key }, data: { sortOrder: index + 1 } })));
  await audit(actor, "reorder_funds", "fund", keys[0] ?? "funds", "Reordered offering categories");
  return listFunds(actor);
}

export async function listTeam(actor: FinanceActor) {
  assertFinanceAction(actor, "manage_team");
  const grants = await prisma.delegatedPermission.findMany({
    where: { permission: { in: [...FINANCE_JOB_PERMISSIONS, FINANCE_ACCESS_ADMIN_PERMISSION, ...financeReconcilePermissionKeys()] } },
    orderBy: { createdAt: "desc" },
    select: { userId: true, permission: true, active: true },
  });
  const userIds = [...new Set(grants.map((grant) => grant.userId))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, displayName: true, email: true, phone: true, avatarUrl: true } })
    : [];
  const byUser = new Map(users.map((user) => [user.id, user]));
  const members = userIds.flatMap((userId) => {
    const user = byUser.get(userId);
    if (!user) return [];
    const rows = grants.filter((grant) => grant.userId === userId);
    const snapshot = accessSnapshot(rows);
    const reconcile = reconcileFlags(snapshot.roles, rows);
    const reconcileActive = rows.some((grant) => grant.active && grant.permission.startsWith("finance.reconcile_"));
    const shown = presentMember(user);
    const label = snapshot.roles.length || snapshot.accessAdministrator ? snapshot.label : reconcileActive ? "Reconciliation access" : snapshot.label;
    const status = snapshot.roles.length || snapshot.accessAdministrator ? snapshot.status : reconcileActive ? "active" as const : snapshot.status;
    return [{
      userId,
      name: shown.name,
      email: shown.email,
      phone: shown.phone,
      avatarUrl: shown.avatarUrl,
      label,
      level: snapshot.level,
      status,
      accessAdministrator: snapshot.accessAdministrator,
      reconcile,
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { members, canAppointAccessAdmin: actor.isSeniorPastor, ...actorCapabilities(actor) };
}

export async function listAccessHistory(actor: FinanceActor) {
  assertFinanceAction(actor, "manage_team");
  const events = await prisma.financeAuditEvent.findMany({
    where: { action: { in: ["finance_access", "grant_role"] } },
    orderBy: { createdAt: "desc" },
    take: 40,
    select: { id: true, actorName: true, summary: true, createdAt: true },
  });
  return { events };
}

export async function listSheets(actor: FinanceActor) {
  assertAnyFinanceAction(actor, ["read", "count_read"]);
  const [sheets, counts] = await Promise.all([
    prisma.financeWeeklySheet.findMany({ orderBy: { weekEnding: "desc" }, take: 26 }),
    prisma.financeServiceCount.findMany({ orderBy: { serviceDate: "desc" }, take: 40 }),
  ]);
  return { sheets, counts, ...actorCapabilities(actor) };
}
