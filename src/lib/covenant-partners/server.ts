import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { COVENANT_COMMUNITY_AUTHOR, COVENANT_WELCOME_CONTENT } from "@/lib/covenant-community-privacy";
import { FinanceAuthError, type FinanceActor } from "@/lib/finance-team/access-server";
import { allowsFinanceAction, type FinanceAction } from "@/lib/finance-team/roles";
import { financePreviewWritesBlocked } from "@/lib/finance-team/preview";
import { splitProcessorGift } from "@/lib/finance-team/processor-gift";
import { excludedTestGiftIds } from "@/lib/finance-team/processor-test-exclusion";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { sendPushToUsers } from "@/lib/push-server";
import { canSendSms, normalizeUsPhone } from "@/lib/sms-server";
import {
  anniversaryDue,
  appreciationKind,
  approvedTemplateBody,
  allocationDecision,
  canAutoAllocate,
  classifyCovenantGift,
  enrollmentMonthStart,
  COVENANT_GROUP_ID,
  commitmentOn,
  csvCell,
  DEFAULT_COMMITMENT_CENTS,
  COMMITMENT_AMOUNT_ERROR,
  isValidCovenantCommitmentCents,
  denverClock,
  duplicateActivePartnership,
  pendingCovenantGroupMembers,
  firstName,
  commitmentLabel,
  financeSummaryDue,
  fulfillmentOf,
  inQuietHours,
  isCovenantFulfillmentFund,
  messageOmitsAmount,
  normalizeOfflineMethod,
  monthBounds,
  monthLabel,
  partnerCreditCents,
  periodKeyFromDate,
  projectedAnnualCents,
  receivedCents,
  remainingCents,
  partnerMessageHour,
  renderedPlaceholderError,
  renderTemplate,
  scheduledKind,
  shiftPeriod,
  shouldRetryDelivery,
  shouldSendReminder,
  summarizeMonth,
  templateLanguageError,
  unresolvedPlaceholder,
  withinCooldown,
  type PartnershipStatus,
  type ReminderKind,
} from "@/lib/covenant-partners/logic";
import { COVENANT_SIGNATURE, pushBody, PUSH_TITLES, templateFor } from "@/lib/covenant-partners/templates";
import { renderFinancePdf } from "@/lib/finance-team/pdf-layout";
import { formatCents } from "@/lib/finance-team/money";
import { presentMember } from "@/lib/finance-team/member-search";
import { buildGroupProgress, canReadGroupProgress, GROUP_PROGRESS_PREFIX, projectGroupProgress } from "@/lib/covenant-partners/group-progress";

export class CovenantInputError extends Error {}

type PartnerStatus = PartnershipStatus;

function id(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function assertWrites() {
  if (financePreviewWritesBlocked()) throw new CovenantInputError("Preview deployments cannot change partnerships or contact partners.");
}

function allows(actor: FinanceActor, action: FinanceAction) {
  if (actor.isAdmin) return true;
  return allowsFinanceAction({ roles: actor.roles, isAdmin: false, action });
}

function assertCovenant(actor: FinanceActor, action: FinanceAction) {
  if (!allows(actor, action)) throw new FinanceAuthError();
}

function dollars(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

function reminderIsStale(kind: string, periodKey: string | null, clock: { periodKey: string; day: number }) {
  if (!periodKey || periodKey.length !== 7) return false;
  if (periodKey < clock.periodKey) return true;
  const dueDay = kind === "month_open" ? 1 : kind === "gentle" || kind === "personalized" ? 15 : kind === "month_end" ? 25 : null;
  return dueDay != null && clock.day > dueDay + 1;
}

function uniqueConflict(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function asIds(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

async function audit(actor: FinanceActor, action: string, entityId: string, summary: string, before?: unknown, after?: unknown) {
  await prisma.financeAuditEvent.create({
    data: {
      id: id("faudit"),
      actorId: actor.user.id,
      actorName: actor.user.name,
      action,
      entityType: "covenant_partnership",
      entityId,
      summary,
      before: before === undefined ? undefined : (before as Prisma.InputJsonValue),
      after: after === undefined ? undefined : (after as Prisma.InputJsonValue),
    },
  });
}

export async function covenantSettings() {
  const rows = await prisma.financeSetting.findMany({ where: { key: { startsWith: "covenant." } } });
  const map = new Map(rows.map((row) => [row.key, row.value]));
  const defaultCents = Number(map.get("covenant.defaultCents") ?? DEFAULT_COMMITMENT_CENTS);
  return {
    automation: map.get("covenant.automation") === "on",
    defaultCents: Number.isFinite(defaultCents) && defaultCents > 0 ? defaultCents : DEFAULT_COMMITMENT_CENTS,
    quietStart: Number(map.get("covenant.quietStart") ?? 21),
    quietEnd: Number(map.get("covenant.quietEnd") ?? 8),
    cooldownHours: Number(map.get("covenant.cooldownHours") ?? 72),
    smsApproved: map.get("covenant.smsApproved") === "on",
    monthOpen: map.get("covenant.monthOpen") === "on",
    appreciation: map.get("covenant.appreciation") === "on",
    midReminder: map.get("covenant.midReminder") === "on",
    finalReminder: map.get("covenant.finalReminder") === "on",
    fulfillment: map.get("covenant.fulfillment") === "on",
    teamSummary: map.get("covenant.teamSummary") === "on",
    welcome: map.get("covenant.welcome") === "on",
    anniversary: map.get("covenant.anniversary") === "on",
    emailDelivery: map.get("covenant.email") === "on",
    inboxDelivery: map.get("covenant.inbox") === "on",
    pushDelivery: map.get("covenant.push") === "on",
  };
}

function kindAutomation(settings: Awaited<ReturnType<typeof covenantSettings>>, kind: string) {
  if (!settings.automation) return false;
  const enabled: Record<string, boolean> = {
    month_open: settings.monthOpen,
    gentle: settings.midReminder,
    personalized: settings.midReminder,
    month_end: settings.finalReminder,
    preferred: settings.midReminder,
    partial: settings.appreciation,
    fulfilled: settings.fulfillment,
    welcome: settings.welcome,
    anniversary: settings.anniversary,
    paused: settings.welcome,
    resumed: settings.welcome,
    annual: settings.anniversary,
    team_followup: settings.teamSummary,
  };
  return enabled[kind] === true;
}

async function approvedBody(kind: string) {
  const row = await prisma.covenantTemplate.findUnique({ where: { key: kind } });
  return approvedTemplateBody(row, templateFor(kind));
}

function partnerPeriods(partner: {
  status: string;
  startDate: string;
  commitments: { amountCents: number; effectiveOn: string }[];
  allocations: { periodKey: string; amountCents: number; status: string }[];
  followUp: boolean;
}, periodKey: string) {
  const bounds = monthBounds(periodKey);
  const status = (partner.status === "paused" || partner.status === "ended" ? partner.status : "active") as PartnerStatus;
  const commitmentCents = commitmentOn(partner.commitments, bounds.end);
  const got = receivedCents(partner.allocations.map((row) => ({ ...row, status: row.status as "applied" | "review" | "void" })), periodKey);
  return {
    status,
    commitmentCents,
    receivedCents: got,
    remainingCents: remainingCents(got, commitmentCents, status),
    fulfillment: fulfillmentOf(got, commitmentCents, status),
    label: commitmentLabel({
      status,
      received: got,
      commitment: commitmentCents,
      started: partner.startDate <= bounds.end,
      monthClosed: bounds.end < denverClock().isoDate,
    }),
    followUp: partner.followUp,
    started: partner.startDate <= bounds.end,
  };
}

export async function covenantOverview(actor: FinanceActor, periodKey: string) {
  assertCovenant(actor, "covenant_read");
  const partners = await prisma.covenantPartnership.findMany({ include: { commitments: true, allocations: true } });
  const rows = partners.filter((partner) => partner.startDate <= monthBounds(periodKey).end).map((partner) => partnerPeriods(partner, periodKey));
  const summary = summarizeMonth(rows.map((row) => ({ status: row.status, commitmentCents: row.commitmentCents, receivedCents: row.receivedCents, followUp: row.followUp })));
  const year = periodKey.slice(0, 4);
  const actualAnnualCents = partners.reduce((sum, partner) => sum + partner.allocations.filter((row) => row.periodKey.startsWith(year) && row.status === "applied").reduce((inner, row) => inner + row.amountCents, 0), 0);
  const previous = shiftPeriod(periodKey, -1);
  const priorRows = partners.map((partner) => partnerPeriods(partner, previous));
  const prior = summarizeMonth(priorRows.map((row) => ({ status: row.status, commitmentCents: row.commitmentCents, receivedCents: row.receivedCents, followUp: false })));
  const trend = Array.from({ length: 6 }, (_, index) => shiftPeriod(periodKey, index - 5)).map((key) => ({
    periodKey: key,
    actualCents: summarizeMonth(partners.map((partner) => {
      const month = partnerPeriods(partner, key);
      return { status: month.status, commitmentCents: month.commitmentCents, receivedCents: month.receivedCents, followUp: false };
    })).actualCents,
  }));
  const recent = await prisma.covenantAllocation.findMany({
    where: { status: "applied" },
    orderBy: { createdAt: "desc" },
    take: 6,
    include: { partnership: { select: { inviteName: true } } },
  });
  const clock = denverClock();
  return {
    periodKey,
    label: monthLabel(periodKey),
    ...summary,
    projectedAnnualCents: projectedAnnualCents(summary.expectedCents),
    actualAnnualCents,
    comparisonCents: summary.actualCents - prior.actualCents,
    trend,
    recent: recent.map((row) => ({ id: row.id, name: row.partnership.inviteName, amountCents: row.amountCents, periodKey: row.periodKey, source: row.source })),
    nextReminder: scheduledKind({ day: clock.day, month: clock.month, periodKey: clock.periodKey }, 1),
    incomeNote: "Partnership totals classify tithe that is already in the church books. They are not additional income.",
  };
}

export async function listCovenantPartners(actor: FinanceActor, periodKey: string) {
  assertCovenant(actor, "covenant_read");
  const partners = await prisma.covenantPartnership.findMany({ orderBy: { inviteName: "asc" }, include: { commitments: true, allocations: true } });
  return partners.map((partner) => {
    const month = partnerPeriods(partner, periodKey);
    return {
      id: partner.id,
      name: partner.inviteName,
      email: partner.inviteEmail,
      phone: partner.invitePhone,
      userId: partner.userId,
      kind: partner.kind,
      startDate: partner.startDate,
      preferredDay: partner.preferredDay,
      ...month,
    };
  });
}

/** Live, read-only roster projection. No enrollment, financial or notification writes. */
export async function covenantPartnerDirectory(actor: FinanceActor, periodKey: string) {
  assertCovenant(actor, "covenant_read");
  const [partners, group] = await Promise.all([
    listCovenantPartners(actor, periodKey),
    prisma.group.findUnique({ where: { id: COVENANT_GROUP_ID }, select: { memberIds: true } }),
  ]);
  const memberIds = [...new Set(asIds(group?.memberIds))];
  const members = memberIds.length
    ? await prisma.user.findMany({
        where: { id: { in: memberIds } },
        select: { id: true, name: true, displayName: true, email: true, phone: true },
        orderBy: { name: "asc" },
      })
    : [];
  const pending = pendingCovenantGroupMembers(memberIds, members, partners.map(row => ({ userId: row.userId, inviteEmail: row.email })))
    .map(presentMember);
  return { partners, pendingCommitments: pending, canEnroll: allows(actor, "covenant_manage") && !financePreviewWritesBlocked() };
}

export async function getCovenantPartner(actor: FinanceActor, partnershipId: string, periodKey: string) {
  assertCovenant(actor, "covenant_read");
  const partner = await prisma.covenantPartnership.findUnique({
    where: { id: partnershipId },
    include: { commitments: { orderBy: { effectiveOn: "asc" } }, allocations: { orderBy: { createdAt: "desc" } }, messages: { orderBy: { createdAt: "desc" }, take: 30 } },
  });
  if (!partner) throw new CovenantInputError("Partnership not found.");
  const month = partnerPeriods(partner, periodKey);
  const year = periodKey.slice(0, 4);
  const annualCents = partner.allocations.filter((row) => row.periodKey.startsWith(year) && row.status === "applied").reduce((sum, row) => sum + row.amountCents, 0);
  const givingIds = partner.allocations.map((row) => row.givingRecordId).filter((value): value is string => Boolean(value));
  const contributionIds = partner.allocations.map((row) => row.contributionId).filter((value): value is string => Boolean(value));
  const [gifts, financeRows] = await Promise.all([
    givingIds.length ? prisma.givingRecord.findMany({ where: { id: { in: givingIds } } }) : Promise.resolve([]),
    contributionIds.length ? prisma.financeContribution.findMany({ where: { id: { in: contributionIds } } }) : Promise.resolve([]),
  ]);
  const allocations = partner.allocations.map((row) => {
    const gift = gifts.find((item) => item.id === row.givingRecordId);
    const finance = financeRows.find((item) => item.id === row.contributionId);
    const reference = gift?.stripeInvoiceId || gift?.stripeSessionId || gift?.anedotDonationId || finance?.reference || "";
    return {
      ...row,
      givenOn: gift?.givenOn || finance?.givenOn || "",
      method: gift?.method || finance?.method || row.source,
      fund: gift?.fund || "",
      reference: reference ? reference.slice(-8) : "",
    };
  });
  return { ...partner, allocations, month, annualCents, anniversary: `${monthLabel(partner.startDate.slice(0, 7)).split(" ")[0]} ${partner.startDate.slice(0, 4)}` };
}

function cleanName(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) throw new CovenantInputError("Enter the partner's name.");
  return name;
}

export async function enrollCovenantPartner(actor: FinanceActor, input: {
  userId?: string | null;
  inviteName: string;
  inviteEmail?: string | null;
  invitePhone?: string | null;
  householdLabel?: string | null;
  kind?: string;
  startDate: string;
  preferredDay?: number;
  amountCents?: number;
  notes?: string | null;
  pushEnabled?: boolean;
  emailEnabled?: boolean;
  smsConsent?: boolean;
  preferredChannel?: string;
  communityOptIn?: boolean;
}) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) throw new CovenantInputError("Choose a start date.");
  const preferredDay = Math.min(28, Math.max(1, Number(input.preferredDay ?? 1)));
  const amountCents = Number(input.amountCents);
  if (!isValidCovenantCommitmentCents(amountCents)) throw new CovenantInputError(COMMITMENT_AMOUNT_ERROR);
  const user = input.userId ? await prisma.user.findUnique({ where: { id: input.userId } }) : null;
  if (input.userId && !user) throw new CovenantInputError("That member was not found.");
  const inviteName = user ? (user.displayName || user.name) : cleanName(input.inviteName);
  const inviteEmail = (user?.email || input.inviteEmail || "").trim().toLowerCase() || null;
  const invitePhone = user?.phone || input.invitePhone || null;
  if (!user && !inviteEmail && !invitePhone) throw new CovenantInputError("An invite needs an email or phone number.");
  if (input.smsConsent && !invitePhone) throw new CovenantInputError("SMS consent needs a phone number.");
  const active = await prisma.covenantPartnership.findMany({ where: { status: "active" }, select: { userId: true, inviteEmail: true, status: true } });
  if (duplicateActivePartnership(active.map((row) => ({ userId: row.userId, email: row.inviteEmail, status: row.status })), { userId: user?.id ?? null, email: inviteEmail })) {
    throw new CovenantInputError("This person already has an active Covenant Partnership.");
  }
  const partnershipId = id("cov");
  try {
    await prisma.covenantPartnership.create({
      data: {
        id: partnershipId,
        userId: user?.id ?? null,
        inviteName,
        inviteEmail,
        invitePhone,
        householdLabel: input.householdLabel?.trim() || null,
        kind: input.kind === "household" ? "household" : "individual",
        startDate: input.startDate,
        preferredDay,
        notes: input.notes?.trim() || null,
        pushEnabled: input.pushEnabled !== false,
        emailEnabled: input.emailEnabled !== false,
        smsConsent: Boolean(input.smsConsent),
        preferredChannel: ["push", "email", "sms", "none"].includes(String(input.preferredChannel)) ? String(input.preferredChannel) : "push",
        communityOptIn: Boolean(input.communityOptIn),
        createdBy: actor.user.id,
        commitments: { create: { id: id("ccom"), amountCents, effectiveOn: input.startDate, createdBy: actor.user.id } },
      },
    });
  } catch (error) {
    if (uniqueConflict(error)) throw new CovenantInputError("This person already has an active Covenant Partnership.");
    throw error;
  }
  if (input.communityOptIn && user) await joinCovenantCommunity(actor, partnershipId);
  const welcomeSettings = await covenantSettings();
  await rememberMessage({ partnershipId, kind: "welcome", periodKey: periodKeyFromDate(input.startDate), automation: kindAutomation(welcomeSettings, "welcome"), name: inviteName, userId: user?.id ?? null, email: inviteEmail, phone: invitePhone, channel: String(input.preferredChannel || "push"), pushEnabled: input.pushEnabled !== false, emailEnabled: input.emailEnabled !== false, smsConsent: Boolean(input.smsConsent) });
  if (user) await matchPartnerGifts(actor, partnershipId);
  await audit(actor, "covenant_enroll", partnershipId, `Enrolled ${inviteName}`);
  return { id: partnershipId };
}

async function ensureCovenantGroup(actor: FinanceActor) {
  const existing = await prisma.group.findUnique({ where: { id: COVENANT_GROUP_ID } });
  if (existing) return existing;
  await prisma.group.create({
    data: {
      id: COVENANT_GROUP_ID,
      name: "Covenant Partners",
      description: "A private family for Covenant Partners. Contribution amounts are never posted here.",
      category: "ministry",
      campusId: "colorado",
      createdBy: actor.user.id,
      creatorName: actor.user.name,
      visibility: "private",
      memberIds: [],
      adminIds: allows(actor, "covenant_manage") ? [actor.user.id] : [],
      requiresApproval: true,
      isSystem: true,
      signupVisible: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
  const welcome = await prisma.communityPost.findFirst({
    where: { targetGroupId: COVENANT_GROUP_ID, content: COVENANT_WELCOME_CONTENT },
    select: { id: true },
  });
  if (!welcome) {
    await prisma.communityPost.create({
      data: {
        id: id("cpost"),
        author: COVENANT_COMMUNITY_AUTHOR,
        authorId: null,
        campusId: "colorado",
        content: COVENANT_WELCOME_CONTENT,
        timeAgo: "Just now",
        type: "announcement",
        targetGroupId: COVENANT_GROUP_ID,
        targetGroupName: "Covenant Partners",
      },
    });
  }
  return prisma.group.findUnique({ where: { id: COVENANT_GROUP_ID } });
}

export async function openCovenantFamily(actor: FinanceActor) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  await ensureCovenantGroup(actor);
  await audit(actor, "covenant_community", COVENANT_GROUP_ID, "Prepared the private Covenant Partners family");
  return { groupId: COVENANT_GROUP_ID };
}

async function joinCovenantCommunity(actor: FinanceActor, partnershipId: string) {
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId } });
  if (!partner?.userId) return { joined: false };
  await ensureCovenantGroup(actor);
  const group = await prisma.group.findUnique({ where: { id: COVENANT_GROUP_ID } });
  const members = asIds(group?.memberIds);
  if (group && !members.includes(partner.userId)) {
    await prisma.group.update({ where: { id: COVENANT_GROUP_ID }, data: { memberIds: [...members, partner.userId], updatedAt: new Date() } });
  }
  await prisma.covenantPartnership.update({ where: { id: partnershipId }, data: { communityOptIn: true } });
  return { joined: true, groupId: COVENANT_GROUP_ID };
}

export async function updateCovenantPartner(actor: FinanceActor, partnershipId: string, input: Record<string, unknown>) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  const current = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId } });
  if (!current) throw new CovenantInputError("Partnership not found.");
  const preferredDay = input.preferredDay == null ? undefined : Math.min(28, Math.max(1, Number(input.preferredDay)));
  const smsConsent = input.smsConsent == null ? undefined : Boolean(input.smsConsent);
  if (smsConsent && !current.invitePhone) throw new CovenantInputError("SMS consent needs a phone number.");
  const updated = await prisma.covenantPartnership.update({
    where: { id: partnershipId },
    data: {
      preferredDay,
      notes: input.notes == null ? undefined : String(input.notes).slice(0, 2000),
      householdLabel: input.householdLabel == null ? undefined : String(input.householdLabel).slice(0, 120),
      kind: input.kind === "household" || input.kind === "individual" ? input.kind : undefined,
      remindersPaused: input.remindersPaused == null ? undefined : Boolean(input.remindersPaused),
      followUp: input.followUp == null ? undefined : Boolean(input.followUp),
      followUpNote: input.followUpNote == null ? undefined : String(input.followUpNote).slice(0, 500),
      pushEnabled: input.pushEnabled == null ? undefined : Boolean(input.pushEnabled),
      emailEnabled: input.emailEnabled == null ? undefined : Boolean(input.emailEnabled),
      smsConsent,
      preferredChannel: typeof input.preferredChannel === "string" && ["push", "email", "sms", "none"].includes(input.preferredChannel) ? input.preferredChannel : undefined,
    },
  });
  await audit(actor, "covenant_update", partnershipId, "Updated partnership details");
  return updated;
}

export async function setCovenantStatus(actor: FinanceActor, partnershipId: string, status: PartnerStatus) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  if (!["active", "paused", "ended"].includes(status)) throw new CovenantInputError("Choose a partnership status.");
  const current = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId } });
  if (!current) throw new CovenantInputError("Partnership not found.");
  if (status === "active") {
    const active = await prisma.covenantPartnership.findMany({ where: { status: "active", NOT: { id: partnershipId } }, select: { userId: true, inviteEmail: true, status: true } });
    if (duplicateActivePartnership(active.map((row) => ({ userId: row.userId, email: row.inviteEmail, status: row.status })), { userId: current.userId, email: current.inviteEmail })) {
      throw new CovenantInputError("Another active partnership already uses this member.");
    }
  }
  try {
    const updated = await prisma.covenantPartnership.update({
      where: { id: partnershipId },
      data: { status, endedAt: status === "ended" ? new Date() : null, remindersPaused: status === "ended" ? true : undefined },
    });
    await audit(actor, "covenant_status", partnershipId, `Status ${status}`);
    if ((status === "paused" && current.status === "active") || (status === "active" && current.status === "paused")) {
      const settings = await covenantSettings();
      const kind = status === "paused" ? "paused" : "resumed";
      await rememberMessage({
        partnershipId,
        kind,
        periodKey: denverClock().isoDate,
        automation: kindAutomation(settings, kind),
        name: current.inviteName,
        userId: current.userId,
        email: current.inviteEmail,
        phone: current.invitePhone,
        channel: current.preferredChannel,
        pushEnabled: current.pushEnabled,
        emailEnabled: current.emailEnabled,
        smsConsent: current.smsConsent,
      });
    }
    return updated;
  } catch (error) {
    if (uniqueConflict(error)) throw new CovenantInputError("Another active partnership already uses this member.");
    throw error;
  }
}

export async function addCovenantCommitment(actor: FinanceActor, partnershipId: string, amountCents: number, effectiveOn: string, note?: string) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveOn)) throw new CovenantInputError("Choose the date this commitment begins.");
  if (!isValidCovenantCommitmentCents(amountCents)) throw new CovenantInputError(COMMITMENT_AMOUNT_ERROR);
  const row = await prisma.covenantCommitment.create({
    data: { id: id("ccom"), partnershipId, amountCents, effectiveOn, note: note?.slice(0, 300) || null, createdBy: actor.user.id },
  });
  await audit(actor, "covenant_commitment", partnershipId, `Commitment ${(amountCents / 100).toFixed(2)} from ${effectiveOn}`);
  return row;
}

export async function allocateCovenantGift(actor: FinanceActor, input: { partnershipId: string; givingRecordId?: string | null; contributionId?: string | null; periodKey?: string | null; reason?: string | null; rejectExisting?: boolean; appreciate?: boolean }) {
  assertCovenant(actor, "covenant_allocate");
  assertWrites();
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: input.partnershipId }, include: { commitments: true, allocations: true } });
  if (!partner) throw new CovenantInputError("Partnership not found.");
  const gift = await loadGift(input);
  const existing = await findAllocation(gift.givingRecordId, gift.contributionId);
  if (existing && existing.status !== "review" && input.rejectExisting) throw new CovenantInputError("That gift is already allocated to a partnership.");
  const creditCents = partnerCreditCents({
    amount: gift.amount,
    amountCents: gift.amountCents,
    effectiveAmount: gift.effectiveAmount,
    verified: gift.verified || Boolean(existing && existing.status !== "review"),
  });
  if (!existing || existing.status === "review") {
    const decision = canAutoAllocate({
      partnerStatus: partner.status === "paused" || partner.status === "ended" ? partner.status : "active",
      donorUserId: gift.userId,
      partnerUserId: partner.userId,
      fund: gift.fund,
      verified: gift.verified,
      creditCents,
      alreadyAllocated: false,
    });
    if (!decision.ok) throw new CovenantInputError(allocationMessage(decision.reason));
  }
  const giftPeriod = periodKeyFromDate(gift.givenOn);
  const requested = input.periodKey || giftPeriod;
  const month = allocationDecision({
    giftPeriod,
    requestedPeriod: requested,
    currentPeriod: denverClock().periodKey,
    canChooseMonth: allows(actor, "covenant_manage"),
    reason: input.reason ?? "",
  });
  if (!month.ok) throw new CovenantInputError(month.reason === "reason_required" ? "Enter a reason for a past month or a different commitment month." : month.reason === "month_locked" ? "Only a finance administrator can apply a gift to a different month." : "Choose the commitment month.");
  return applyAllocation(actor, partner, { ...gift, creditCents, periodKey: requested, appreciate: input.appreciate === false ? false : month.appreciate, reason: input.reason ?? "" });
}

async function findAllocation(givingRecordId: string | null, contributionId: string | null) {
  const ors = [
    ...(givingRecordId ? [{ givingRecordId }] : []),
    ...(contributionId ? [{ contributionId }] : []),
  ];
  if (!ors.length) return null;
  return prisma.covenantAllocation.findFirst({ where: { OR: ors } });
}

async function loadGift(input: { givingRecordId?: string | null; contributionId?: string | null }) {
  if (input.givingRecordId) {
    const record = await prisma.givingRecord.findUnique({ where: { id: input.givingRecordId } });
    if (!record) throw new CovenantInputError("Gift not found.");
    const ledger = record.source === "anedot"
      ? await prisma.givingAnedotDonationLedger.findUnique({ where: { givingRecordId: record.id } })
      : null;
    const split = splitProcessorGift({
      amount: Number(record.amount),
      effectiveAmount: record.effectiveAmount == null ? null : Number(record.effectiveAmount),
      grossAmount: ledger?.grossAmount,
      netAmount: ledger?.netAmount,
      feeAmount: ledger?.feeAmount,
      reversalStatus: record.anedotReversalStatus,
    });
    return {
      givingRecordId: record.id,
      contributionId: null as string | null,
      userId: record.userId,
      amount: split.contributionCents / 100,
      amountCents: split.contributionCents,
      effectiveAmount: split.status === "reversed" ? 0 : split.contributionCents / 100,
      fund: record.fund,
      source: record.source,
      givenOn: record.givenOn,
      notes: record.notes,
      verified: split.status !== "reversed" && split.contributionCents > 0,
    };
  }
  if (!input.contributionId) throw new CovenantInputError("Choose a gift to allocate.");
  const contribution = await prisma.financeContribution.findUnique({ where: { id: input.contributionId }, include: { allocations: true, adjustments: true } });
  if (!contribution) throw new CovenantInputError("Gift not found.");
  const tithe = contribution.allocations.find((row) => isCovenantFulfillmentFund(row.fundKey));
  const effective = contribution.amountCents + contribution.adjustments.reduce((sum, row) => sum + row.deltaCents, 0);
  const credit = !tithe || contribution.amountCents <= 0 || contribution.status === "reversed" || effective <= 0
    ? 0
    : Math.max(0, Math.round((tithe.amountCents / contribution.amountCents) * effective));
  return {
    givingRecordId: tithe?.givingRecordId ?? null,
    contributionId: contribution.id,
    userId: contribution.userId,
    amount: credit / 100,
    amountCents: credit,
    effectiveAmount: credit / 100,
    fund: tithe?.fundKey ?? "",
    source: contribution.method,
    givenOn: contribution.givenOn,
    notes: contribution.notes,
    verified: contribution.status === "verified" && credit > 0,
  };
}

function allocationMessage(reason: string) {
  if (reason === "already_allocated") return "That gift is already allocated to a partnership.";
  if (reason === "not_linked") return "The gift is not linked to this partner.";
  if (reason === "not_tithe") return "Only tithe, including an existing Covenant Seed gift, can fulfill a Covenant Partnership.";
  if (reason === "not_verified") return "Pending or failed payments are not counted.";
  if (reason === "inactive") return "Paused or ended partnerships do not receive new allocations.";
  return "This gift cannot be allocated.";
}

async function applyAllocation(actor: FinanceActor, partner: { id: string; userId: string | null; inviteName: string; inviteEmail: string | null; invitePhone: string | null; preferredChannel: string; pushEnabled: boolean; emailEnabled: boolean; smsConsent: boolean; commitments: { amountCents: number; effectiveOn: string }[]; allocations: { periodKey: string; amountCents: number; status: string }[] }, gift: { givingRecordId: string | null; contributionId: string | null; creditCents: number; periodKey: string; source: string; notes?: string | null; appreciate?: boolean; reason?: string }) {
  const bounds = monthBounds(gift.periodKey);
  const before = receivedCents(partner.allocations.map((row) => ({ ...row, status: row.status as "applied" | "review" | "void" })), gift.periodKey);
  const existing = await findAllocation(gift.givingRecordId, gift.contributionId);
  if (existing && existing.status !== "review") {
    if (existing.amountCents !== gift.creditCents) {
      await prisma.covenantAllocation.update({ where: { id: existing.id }, data: { amountCents: gift.creditCents, status: gift.creditCents > 0 ? "applied" : "void" } });
      if (gift.creditCents < existing.amountCents) {
        await prisma.covenantPartnership.update({ where: { id: partner.id }, data: { reversalReview: true, followUp: true, followUpNote: "A refund or reversal reduced a partnership gift. Review before any new reminder." } });
      }
    }
    return existing;
  }
  let created;
  try {
    created = existing
      ? await prisma.covenantAllocation.update({
          where: { id: existing.id },
          data: {
            periodKey: gift.periodKey,
            givingRecordId: gift.givingRecordId,
            contributionId: gift.contributionId ?? existing.contributionId,
            amountCents: gift.creditCents,
            source: gift.source,
            status: "applied",
            note: gift.reason?.slice(0, 300) || existing.note,
            allocatedBy: actor.user.id,
          },
        })
      : await prisma.covenantAllocation.create({
          data: {
            id: id("calloc"),
            partnershipId: partner.id,
            periodKey: gift.periodKey,
            givingRecordId: gift.givingRecordId,
            contributionId: gift.contributionId,
            amountCents: gift.creditCents,
            source: gift.source,
            status: "applied",
            note: gift.reason?.slice(0, 300) || null,
            allocatedBy: actor.user.id,
          },
        });
  } catch (error) {
    if (uniqueConflict(error)) throw new CovenantInputError("That gift is already allocated to a partnership.");
    throw error;
  }
  const commitment = commitmentOn(partner.commitments, bounds.end);
  const after = before + gift.creditCents;
  const kind = appreciationKind(before, after, commitment);
  if (after >= commitment) {
    await prisma.covenantMessage.updateMany({
      where: { partnershipId: partner.id, periodKey: gift.periodKey, kind: { in: ["gentle", "personalized", "month_end", "preferred"] }, status: { in: ["queued", "held"] } },
      data: { status: "cancelled" },
    });
  }
  if (kind && gift.appreciate !== false) {
    const settings = await covenantSettings();
    await rememberMessage({
      partnershipId: partner.id,
      kind,
      periodKey: gift.periodKey,
      automation: kindAutomation(settings, kind),
      name: partner.inviteName,
      userId: partner.userId,
      email: partner.inviteEmail,
      phone: partner.invitePhone,
      channel: partner.preferredChannel,
      pushEnabled: partner.pushEnabled,
      emailEnabled: partner.emailEnabled,
      smsConsent: partner.smsConsent,
      commitment: dollars(commitment),
      contributed: dollars(after),
      remaining: dollars(Math.max(0, commitment - after)),
      contribution: dollars(gift.creditCents),
    });
  }
  if (gift.notes && /monthly recurring/i.test(gift.notes) && (gift.source === "stripe" || gift.source === "anedot")) {
    await prisma.covenantPartnership.update({ where: { id: partner.id }, data: { recurringStatus: "active", recurringProvider: gift.source } });
  }
  await audit(actor, "covenant_allocate", partner.id, `Allocated ${(gift.creditCents / 100).toFixed(2)} to ${gift.periodKey}`);
  return created;
}

export async function matchPartnerGifts(actor: FinanceActor, partnershipId: string) {
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId } });
  if (!partner) throw new CovenantInputError("Partnership not found.");
  return reconcilePartnerContributions(actor, partnershipId, periodKeyFromDate(partner.startDate));
}

const RECONCILE_REASON = "Reconciled existing contributions for this commitment month.";

function referenceTail(value: string | null | undefined) {
  const text = value?.trim() ?? "";
  return text ? text.slice(-8) : "";
}

function systemActor(name: string): FinanceActor {
  return { user: { id: "covenant", name }, isAdmin: true, roles: [] } as unknown as FinanceActor;
}

type MonthCandidate = {
  id: string;
  givingRecordId: string | null;
  contributionId: string | null;
  name: string;
  givenOn: string;
  amountCents: number;
  method: string;
  fund: string;
  reference: string;
  disposition: "allocated" | "eligible" | "review" | "excluded";
  reason: string;
};

async function collectMonthCandidates(partner: { id: string; userId: string | null; inviteEmail: string | null; status: string }, periodKey: string) {
  const bounds = monthBounds(periodKey);
  const email = partner.inviteEmail?.trim().toLowerCase() || "";
  if (!partner.userId && !email) return [];
  const excluded = await excludedTestGiftIds();
  const [records, contributions, allocations] = await Promise.all([
    prisma.givingRecord.findMany({
      where: {
        givenOn: { gte: bounds.start, lte: bounds.end },
        OR: [
          ...(partner.userId ? [{ userId: partner.userId }] : []),
          ...(email ? [{ userId: null, donorEmail: { equals: email, mode: "insensitive" as const } }] : []),
        ],
      },
    }),
    partner.userId
      ? prisma.financeContribution.findMany({
          where: { userId: partner.userId, givenOn: { gte: bounds.start, lte: bounds.end } },
          include: { allocations: true, adjustments: true },
        })
      : Promise.resolve([]),
    prisma.covenantAllocation.findMany({
      where: { status: { not: "void" } },
      select: { givingRecordId: true, contributionId: true, amountCents: true, status: true, periodKey: true },
    }),
  ]);
  const taken = new Set(allocations.filter((row) => row.status === "applied").flatMap((row) => [row.givingRecordId, row.contributionId].filter((value): value is string => Boolean(value))));
  const rows: MonthCandidate[] = [];
  const seenGiving = new Set<string>();
  for (const record of records) {
    seenGiving.add(record.id);
    const ledger = record.source === "anedot"
      ? await prisma.givingAnedotDonationLedger.findUnique({ where: { givingRecordId: record.id } })
      : null;
    const split = splitProcessorGift({
      amount: Number(record.amount),
      effectiveAmount: record.effectiveAmount == null ? null : Number(record.effectiveAmount),
      grossAmount: ledger?.grossAmount,
      netAmount: ledger?.netAmount,
      feeAmount: ledger?.feeAmount,
      reversalStatus: record.anedotReversalStatus,
    });
    const emailMatch = Boolean(email && record.donorEmail?.trim().toLowerCase() === email);
    const decision = classifyCovenantGift({
      partnerStatus: partner.status,
      partnerUserId: partner.userId,
      donorUserId: record.userId,
      emailMatch,
      fund: record.fund,
      verified: split.status !== "reversed" && split.contributionCents > 0,
      reversed: split.status === "reversed",
      creditCents: split.contributionCents,
      givenOn: record.givenOn,
      periodKey,
      alreadyAllocated: taken.has(record.id),
      excludedTest: excluded.has(record.id),
    });
    rows.push({
      id: record.id,
      givingRecordId: record.id,
      contributionId: null,
      name: record.donorName,
      givenOn: record.givenOn,
      amountCents: split.contributionCents,
      method: record.method || record.source,
      fund: record.fund,
      reference: referenceTail(record.stripeInvoiceId || record.stripeSessionId || record.anedotDonationId),
      disposition: decision.disposition,
      reason: decision.reason,
    });
  }
  for (const contribution of contributions) {
    const tithe = contribution.allocations.find((line) => isCovenantFulfillmentFund(line.fundKey));
    if (tithe?.givingRecordId && seenGiving.has(tithe.givingRecordId)) continue;
    const effective = contribution.amountCents + contribution.adjustments.reduce((sum, row) => sum + row.deltaCents, 0);
    const credit = !tithe || contribution.amountCents <= 0 ? 0 : Math.max(0, Math.round((tithe.amountCents / contribution.amountCents) * effective));
    const decision = classifyCovenantGift({
      partnerStatus: partner.status,
      partnerUserId: partner.userId,
      donorUserId: contribution.userId,
      emailMatch: true,
      fund: tithe?.fundKey ?? contribution.allocations[0]?.fundKey ?? "",
      verified: contribution.status === "verified" && credit > 0,
      reversed: contribution.status === "reversed" || effective <= 0,
      creditCents: credit,
      givenOn: contribution.givenOn,
      periodKey,
      alreadyAllocated: taken.has(contribution.id) || Boolean(tithe?.givingRecordId && taken.has(tithe.givingRecordId)),
      excludedTest: excluded.has(contribution.id),
    });
    rows.push({
      id: contribution.id,
      givingRecordId: tithe?.givingRecordId ?? null,
      contributionId: contribution.id,
      name: contribution.donorName,
      givenOn: contribution.givenOn,
      amountCents: credit,
      method: contribution.method,
      fund: tithe?.fundKey ?? "",
      reference: referenceTail(contribution.reference),
      disposition: decision.disposition,
      reason: decision.reason,
    });
  }
  return rows.sort((a, b) => a.givenOn.localeCompare(b.givenOn) || a.id.localeCompare(b.id));
}

function summarizeCandidates(rows: MonthCandidate[], commitmentCents: number) {
  const eligibleCents = rows.filter((row) => row.disposition === "eligible" || row.disposition === "allocated").reduce((sum, row) => sum + row.amountCents, 0);
  return {
    rows,
    eligibleCents,
    allocatedCents: rows.filter((row) => row.disposition === "allocated").reduce((sum, row) => sum + row.amountCents, 0),
    newCents: rows.filter((row) => row.disposition === "eligible").reduce((sum, row) => sum + row.amountCents, 0),
    reviewCount: rows.filter((row) => row.disposition === "review").length,
    commitmentCents,
    remainingCents: Math.max(0, commitmentCents - eligibleCents),
    fulfilled: commitmentCents > 0 && eligibleCents >= commitmentCents,
    exceededCents: Math.max(0, eligibleCents - commitmentCents),
  };
}

export async function previewEnrollmentContributions(actor: FinanceActor, userId: string, startDate: string, commitmentCents = DEFAULT_COMMITMENT_CENTS) {
  assertCovenant(actor, "covenant_read");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) throw new CovenantInputError("Choose a start date.");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) return summarizeCandidates([], commitmentCents);
  const periodKey = periodKeyFromDate(startDate);
  const rows = await collectMonthCandidates({ id: "", userId: user.id, inviteEmail: user.email, status: "active" }, periodKey);
  return { periodKey, monthStart: enrollmentMonthStart(startDate), ...summarizeCandidates(rows, commitmentCents) };
}

export async function reconcilePartnerContributions(actor: FinanceActor, partnershipId: string, periodKey = denverClock().periodKey) {
  assertCovenant(actor, "covenant_allocate");
  assertWrites();
  if (!/^\d{4}-\d{2}$/.test(periodKey)) throw new CovenantInputError("Choose the commitment month.");
  if (periodKey < denverClock().periodKey && !allows(actor, "covenant_manage")) throw new CovenantInputError("Only a finance administrator can reconcile an earlier month.");
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId }, include: { commitments: true } });
  if (!partner) throw new CovenantInputError("Partnership not found.");
  const before = await collectMonthCandidates(partner, periodKey);
  let matched = 0;
  for (const row of before) {
    if (row.disposition !== "eligible") continue;
    try {
      await allocateCovenantGift(actor, {
        partnershipId,
        givingRecordId: row.givingRecordId,
        contributionId: row.givingRecordId ? null : row.contributionId,
        periodKey,
        reason: RECONCILE_REASON,
        appreciate: false,
      });
      matched += 1;
    } catch (error) {
      console.error("[covenant] reconcile skipped", error instanceof Error ? error.message : error);
    }
  }
  const after = await collectMonthCandidates(partner, periodKey);
  const commitmentCents = commitmentOn(partner.commitments, monthBounds(periodKey).end);
  await audit(actor, "covenant_reconcile", partnershipId, `Reconciled ${periodKey}. ${matched} contribution${matched === 1 ? "" : "s"} allocated.`);
  return { matched, periodKey, ...summarizeCandidates(after, commitmentCents) };
}

export async function syncGivingRecord(givingRecordId: string) {
  try {
    const record = await prisma.givingRecord.findUnique({ where: { id: givingRecordId } });
    if (!record?.userId || !isCovenantFulfillmentFund(record.fund)) return;
    if (periodKeyFromDate(record.givenOn) !== denverClock().periodKey) return;
    if ((await excludedTestGiftIds()).has(record.id)) return;
    const partner = await prisma.covenantPartnership.findFirst({ where: { userId: record.userId, status: "active" } });
    if (!partner) return;
    await allocateCovenantGift(systemActor("Giving"), { partnershipId: partner.id, givingRecordId: record.id });
  } catch (error) {
    console.error("[covenant] giving sync skipped", error instanceof Error ? error.message : error);
  }
}

export async function covenantMemberPreview(actor: FinanceActor, userId: string) {
  assertCovenant(actor, "covenant_read");
  if (!userId) return null;
  const partner = await prisma.covenantPartnership.findFirst({
    where: { userId, status: { in: ["active", "paused"] } },
    include: { commitments: true, allocations: true },
    orderBy: { createdAt: "desc" },
  });
  if (!partner) return null;
  const periodKey = denverClock().periodKey;
  const month = partnerPeriods(partner, periodKey);
  return {
    partnershipId: partner.id,
    name: partner.inviteName,
    status: partner.status,
    periodKey,
    commitmentCents: month.commitmentCents,
    receivedCents: month.receivedCents,
    remainingCents: month.remainingCents,
    label: month.label,
  };
}

export async function recordCovenantContribution(actor: FinanceActor, input: {
  partnershipId: string;
  amountCents: number;
  method: string;
  givenOn: string;
  periodKey: string;
  reference?: string | null;
  verificationStatus?: string | null;
  evidence?: string | null;
  notes?: string | null;
  reason?: string | null;
  serviceCountId?: string | null;
  offPlatformIntentId?: string | null;
  idempotencyKey?: string | null;
}) {
  assertCovenant(actor, "covenant_allocate");
  if (!allows(actor, "record")) throw new FinanceAuthError();
  assertWrites();
  const method = normalizeOfflineMethod(input.method ?? "");
  if (!method) throw new CovenantInputError("Choose Cash App, Zelle, cash, check, bank transfer, or another approved method.");
  if (!Number.isInteger(input.amountCents) || input.amountCents < 100) throw new CovenantInputError("Enter the contribution amount.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.givenOn ?? "")) throw new CovenantInputError("Enter the date the payment was received.");
  if (!/^\d{4}-\d{2}$/.test(input.periodKey ?? "")) throw new CovenantInputError("Choose the commitment month.");
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: input.partnershipId } });
  if (!partner?.userId) throw new CovenantInputError("This partnership is not linked to a member.");
  if (partner.status !== "active") throw new CovenantInputError("Paused or ended partnerships do not receive new contributions.");
  const decision = allocationDecision({
    giftPeriod: periodKeyFromDate(input.givenOn),
    requestedPeriod: input.periodKey,
    currentPeriod: denverClock().periodKey,
    canChooseMonth: allows(actor, "covenant_manage"),
    reason: input.reason ?? "",
  });
  if (!decision.ok) throw new CovenantInputError(decision.reason === "reason_required" ? "Enter a reason for a past month or a different commitment month." : "Choose the commitment month.");
  const notes = [input.notes?.trim(), input.evidence?.trim() ? `Evidence: ${input.evidence.trim()}` : "", "Designation: Covenant Partners."].filter(Boolean).join("\n");
  const { recordContribution, FinanceInputError } = await import("@/lib/finance-team/workspace-server");
  let saved;
  try {
    saved = await recordContribution(actor, {
    idempotencyKey: input.idempotencyKey?.trim() || id("covenant-gift"),
    donorKind: "member",
    userId: partner.userId,
    donorName: partner.inviteName,
    donorEmail: partner.inviteEmail,
    donorPhone: partner.invitePhone,
    amountCents: input.amountCents,
    method,
    reference: input.reference?.trim() || null,
    givenOn: input.givenOn,
    allocations: [{ fundKey: "tithe", amountCents: input.amountCents }],
    acknowledgmentPreference: "none",
    notes,
  }, {
    requestedStatus: input.verificationStatus === "verified" ? "verified" : "pending",
    serviceCountId: input.serviceCountId || null,
    offPlatformIntentId: input.offPlatformIntentId || null,
    covenantApply: { periodKey: input.periodKey, reason: input.reason ?? "" },
  });
  } catch (error) {
    if (error instanceof FinanceInputError) throw new CovenantInputError(error.message);
    throw error;
  }
  if (!saved) throw new CovenantInputError("The contribution was not recorded.");
  return { contributionId: saved.id, status: saved.status, counted: saved.status === "verified" };
}

export async function holdCovenantContribution(actor: FinanceActor, contributionId: string, periodKey: string, reason?: string) {
  assertCovenant(actor, "covenant_allocate");
  assertWrites();
  const contribution = await prisma.financeContribution.findUnique({ where: { id: contributionId }, include: { allocations: true } });
  if (!contribution?.userId) throw new CovenantInputError("Choose a member contribution.");
  const partner = await prisma.covenantPartnership.findFirst({ where: { userId: contribution.userId, status: "active" } });
  if (!partner) throw new CovenantInputError("This member does not have an active Covenant Partnership.");
  const tithe = contribution.allocations.find((line) => isCovenantFulfillmentFund(line.fundKey));
  if (!tithe) throw new CovenantInputError("Only tithe, including an existing Covenant Seed gift, can fulfill a Covenant Partnership.");
  const existing = await findAllocation(tithe.givingRecordId, contribution.id);
  if (existing) return existing;
  return prisma.covenantAllocation.create({
    data: {
      id: id("calloc"),
      partnershipId: partner.id,
      periodKey,
      givingRecordId: tithe.givingRecordId,
      contributionId: contribution.id,
      amountCents: tithe.amountCents,
      source: contribution.method,
      status: "review",
      note: reason?.slice(0, 300) || null,
      allocatedBy: actor.user.id,
    },
  });
}

export async function applyRecordedTithe(actor: FinanceActor, contributionId: string, periodKey: string, reason?: string) {
  const contribution = await prisma.financeContribution.findUnique({ where: { id: contributionId } });
  if (!contribution?.userId) return null;
  const partner = await prisma.covenantPartnership.findFirst({ where: { userId: contribution.userId, status: "active" } });
  if (!partner) return null;
  return allocateCovenantGift(actor, { partnershipId: partner.id, contributionId, periodKey, reason });
}

export async function searchCovenantGifts(actor: FinanceActor, partnershipId: string, query: { reference?: string; method?: string; givenOn?: string; amountCents?: number; fund?: string }) {
  assertCovenant(actor, "covenant_allocate");
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId } });
  if (!partner?.userId) throw new CovenantInputError("This partnership is not linked to a member.");
  const taken = await prisma.covenantAllocation.findMany({ select: { givingRecordId: true, contributionId: true } });
  const takenGifts = new Set(taken.map((row) => row.givingRecordId).filter((value): value is string => Boolean(value)));
  const takenContributions = new Set(taken.map((row) => row.contributionId).filter((value): value is string => Boolean(value)));
  const reference = query.reference?.trim().toLowerCase() ?? "";
  const method = query.method ? normalizeOfflineMethod(query.method) ?? query.method : "";
  const excluded = await excludedTestGiftIds();
  const records = await prisma.givingRecord.findMany({
    where: { userId: partner.userId, fund: { in: ["tithe", "tithes", "covenant_seed"] }, ...(query.givenOn ? { givenOn: query.givenOn } : {}) },
    orderBy: { givenOn: "desc" },
    take: 40,
  });
  const contributions = await prisma.financeContribution.findMany({
    where: { userId: partner.userId, status: "verified", ...(query.givenOn ? { givenOn: query.givenOn } : {}) },
    include: { allocations: true },
    orderBy: { givenOn: "desc" },
    take: 40,
  });
  const linkedRecords = new Set(contributions.flatMap((row) => row.allocations.map((line) => line.givingRecordId).filter((value): value is string => Boolean(value))));
  const fromRecords = records.filter((record) => !takenGifts.has(record.id) && !excluded.has(record.id) && !linkedRecords.has(record.id)).filter((record) => {
    if (method && record.method !== method && record.source !== method) return false;
    if (query.amountCents && Math.round(Number(record.amount) * 100) !== query.amountCents) return false;
    if (reference && !`${record.notes ?? ""} ${record.id}`.toLowerCase().includes(reference)) return false;
    return true;
  }).map((record) => ({
    id: record.id,
    kind: "giving" as const,
    amountCents: Math.round(Number(record.effectiveAmount ?? record.amount) * 100),
    method: record.method || record.source,
    givenOn: record.givenOn,
    reference: record.id,
    fund: record.fund,
    serviceCountId: null as string | null,
    inServiceCount: false,
  }));
  const fromContributions = contributions.filter((row) => !takenContributions.has(row.id)).flatMap((row) => {
    const tithe = row.allocations.find((line) => isCovenantFulfillmentFund(line.fundKey));
    if (!tithe || (tithe.givingRecordId && takenGifts.has(tithe.givingRecordId))) return [];
    if (method && row.method !== method) return [];
    if (query.amountCents && tithe.amountCents !== query.amountCents && row.amountCents !== query.amountCents) return [];
    if (query.fund && !isCovenantFulfillmentFund(query.fund) && tithe.fundKey !== query.fund) return [];
    if (reference && !`${row.reference ?? ""} ${row.notes ?? ""}`.toLowerCase().includes(reference)) return [];
    return [{
      id: row.id,
      kind: "contribution" as const,
      amountCents: tithe.amountCents,
      method: row.method,
      givenOn: row.givenOn,
      reference: row.reference,
      fund: tithe.fundKey,
      serviceCountId: row.serviceCountId,
      inServiceCount: Boolean(row.serviceCountId),
    }];
  });
  return [...fromContributions, ...fromRecords].slice(0, 25);
}

export async function correctCovenantAllocation(actor: FinanceActor, allocationId: string, input: { action: "void" | "move"; periodKey?: string | null; reason: string }) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  const reason = input.reason?.trim() ?? "";
  if (reason.length < 8) throw new CovenantInputError("Enter the reason for this correction.");
  const current = await prisma.covenantAllocation.findUnique({ where: { id: allocationId } });
  if (!current) throw new CovenantInputError("Allocation not found.");
  const before = { id: current.id, partnershipId: current.partnershipId, periodKey: current.periodKey, amountCents: current.amountCents, source: current.source, status: current.status, givingRecordId: current.givingRecordId, contributionId: current.contributionId };
  if (input.action === "move") {
    if (!/^\d{4}-\d{2}$/.test(input.periodKey ?? "")) throw new CovenantInputError("Choose the commitment month.");
    const updated = await prisma.covenantAllocation.update({ where: { id: allocationId }, data: { periodKey: input.periodKey!, note: reason.slice(0, 300) } });
    await audit(actor, "covenant_allocation_corrected", current.partnershipId, `Moved ${current.source} allocation to ${input.periodKey}. ${reason}`, before, updated);
    return updated;
  }
  const updated = await prisma.covenantAllocation.update({
    where: { id: allocationId },
    data: { status: "void", givingRecordId: null, contributionId: null, note: `Released ${current.givingRecordId ?? current.contributionId ?? ""}. ${reason}`.slice(0, 300) },
  });
  await audit(actor, "covenant_allocation_corrected", current.partnershipId, `Removed ${current.source} allocation from ${current.periodKey} without deleting the contribution. ${reason}`, before, { ...updated, releasedGivingRecordId: current.givingRecordId, releasedContributionId: current.contributionId });
  return updated;
}

/** Classify an Anedot tithe onto the partner's month. Does not create a second gift. */
export async function syncAnedotGivingRecord(givingRecordId: string) {
  try {
    const record = await prisma.givingRecord.findUnique({ where: { id: givingRecordId } });
    if (!record?.userId || !isCovenantFulfillmentFund(record.fund)) return;
    const partner = await prisma.covenantPartnership.findFirst({ where: { userId: record.userId, status: "active" } });
    if (!partner) return;
    const actor = { user: { id: "anedot", name: "Anedot giving" }, isAdmin: true, roles: [] } as unknown as FinanceActor;
    await allocateCovenantGift(actor, { partnershipId: partner.id, givingRecordId: record.id });
  } catch (error) {
    console.error("[covenant] anedot sync skipped", error instanceof Error ? error.message : error);
  }
}

export async function syncVerifiedContribution(contributionId: string) {
  try {
    const contribution = await prisma.financeContribution.findUnique({ where: { id: contributionId }, include: { allocations: true } });
    if (!contribution || contribution.status !== "verified" || !contribution.userId) return;
    const partner = await prisma.covenantPartnership.findFirst({ where: { userId: contribution.userId, status: "active" } });
    const tithe = contribution.allocations.find((line) => isCovenantFulfillmentFund(line.fundKey));
    const hold = await findAllocation(tithe?.givingRecordId ?? null, contribution.id);
    if (hold?.status === "review") {
      if (!partner) return;
      const actor = { user: { id: contribution.recordedBy, name: contribution.recordedByName }, isAdmin: true, roles: [] } as unknown as FinanceActor;
      await allocateCovenantGift(actor, { partnershipId: partner.id, contributionId: contribution.id, periodKey: hold.periodKey, reason: hold.note || "Verified reported payment." });
      return;
    }
    if (hold && hold.status !== "void") return;
    if (!partner || !tithe || tithe.amountCents <= 0) return;
    if (periodKeyFromDate(contribution.givenOn) !== denverClock().periodKey) return;
    const excluded = await excludedTestGiftIds();
    if (excluded.has(contribution.id) || (tithe.givingRecordId && excluded.has(tithe.givingRecordId))) return;
    const actor = { user: { id: contribution.recordedBy, name: contribution.recordedByName }, isAdmin: true, roles: [] } as unknown as FinanceActor;
    await allocateCovenantGift(actor, {
      partnershipId: partner.id,
      contributionId: contribution.id,
      givingRecordId: tithe.givingRecordId,
      periodKey: periodKeyFromDate(contribution.givenOn),
      reason: "Verified tithe applied to the active Covenant Partnership.",
    });
  } catch (error) {
    console.error("[covenant] sync skipped", error instanceof Error ? error.message : error);
  }
}

export async function syncContributionCorrection(contributionId: string) {
  const contribution = await prisma.financeContribution.findUnique({ where: { id: contributionId }, include: { allocations: true, adjustments: true } });
  if (!contribution) return;
  const effective = contribution.amountCents + contribution.adjustments.reduce((sum, row) => sum + row.deltaCents, 0);
  const tithe = contribution.allocations.find((line) => isCovenantFulfillmentFund(line.fundKey));
  const share = !tithe || contribution.amountCents === 0 ? 0 : Math.round((tithe.amountCents / contribution.amountCents) * effective);
  const allocation = await findAllocation(tithe?.givingRecordId ?? null, contribution.id);
  if (!allocation || allocation.status === "void") return;
  const nextStatus = share > 0 && contribution.status !== "reversed" ? "applied" : "void";
  await prisma.covenantAllocation.update({ where: { id: allocation.id }, data: { amountCents: Math.max(0, share), status: nextStatus } });
  if (share < allocation.amountCents) {
    await prisma.covenantPartnership.update({
      where: { id: allocation.partnershipId },
      data: { reversalReview: true, followUp: true, followUpNote: "A refund or correction reduced a partnership gift. Review before any new reminder." },
    });
  }
}

export async function covenantQueue(actor: FinanceActor) {
  assertCovenant(actor, "covenant_read");
  const partners = await prisma.covenantPartnership.findMany({ where: { status: "active", userId: { not: null } }, select: { id: true, userId: true, inviteName: true, inviteEmail: true } });
  const userIds = partners.map((partner) => partner.userId).filter((value): value is string => Boolean(value));
  const intents = userIds.length
    ? await prisma.givingHubOffPlatformIntent.findMany({ where: { userId: { in: userIds }, status: "pending_finance" }, orderBy: { createdAt: "desc" }, take: 40 })
    : [];
  const review = await prisma.covenantAllocation.findMany({ where: { status: "review" }, include: { partnership: { select: { inviteName: true } } }, take: 40 });
  return {
    intents: intents.map((intent) => ({
      id: intent.id,
      userId: intent.userId,
      name: partners.find((partner) => partner.userId === intent.userId)?.inviteName ?? "Partner",
      partnershipId: partners.find((partner) => partner.userId === intent.userId)?.id ?? "",
      amount: intent.amount,
      methodKey: intent.methodKey,
      fund: intent.fund,
    })),
    review: review.map((row) => ({ id: row.id, name: row.partnership.inviteName, amountCents: row.amountCents, periodKey: row.periodKey })),
    needsReview: (await Promise.all(partners.map(async (partner) => {
      const rows = await collectMonthCandidates({ id: partner.id, userId: partner.userId, inviteEmail: partner.inviteEmail, status: "active" }, denverClock().periodKey);
      return rows.filter((row) => row.disposition === "review").map((row) => ({ ...row, partnershipId: partner.id, partnerName: partner.inviteName }));
    }))).flat(),
  };
}

async function rememberMessage(input: {
  partnershipId: string;
  kind: string;
  periodKey: string;
  automation: boolean;
  name: string;
  userId: string | null;
  email: string | null;
  phone: string | null;
  channel: string;
  pushEnabled: boolean;
  emailEnabled: boolean;
  smsConsent: boolean;
  commitment?: string;
  contributed?: string;
  remaining?: string;
  contribution?: string;
}) {
  const key = `covenant:${input.partnershipId}:${input.periodKey}:${input.kind}`;
  const labelKey = input.periodKey.length === 4 ? `${input.periodKey}-12` : input.periodKey;
  const existingFirst = await prisma.covenantMessage.findUnique({ where: { idempotencyKey: key } });
  if (existingFirst && !shouldRetryDelivery(existingFirst.status, existingFirst.attempts)) return existingFirst;
  const body = renderTemplate(await approvedBody(input.kind), {
    firstName: firstName(input.name),
    fullName: input.name,
    month: monthLabel(labelKey),
    commitment: input.commitment,
    contributed: input.contributed,
    remaining: input.remaining,
    contribution: input.contribution,
    signature: COVENANT_SIGNATURE,
  });
  if (renderedPlaceholderError(body)) {
    return prisma.covenantMessage.upsert({
      where: { idempotencyKey: key },
      update: { status: "skipped", error: "unresolved_placeholder" },
      create: { id: id("cmsg"), partnershipId: input.partnershipId, kind: input.kind, channel: "push", periodKey: input.periodKey, status: "skipped", idempotencyKey: key, body, error: "unresolved_placeholder", recipient: input.userId || input.email },
    });
  }
  const existing = existingFirst;
  const channel = input.channel === "email" || input.channel === "sms" || input.channel === "none" ? input.channel : "push";
  const row = existing ?? await prisma.covenantMessage.create({
    data: { id: id("cmsg"), partnershipId: input.partnershipId, kind: input.kind, channel, periodKey: input.periodKey, status: "held", idempotencyKey: key, body, recipient: input.userId || input.email },
  });
  if (!input.automation || channel === "none") return prisma.covenantMessage.update({ where: { id: row.id }, data: { status: "held" } });
  return deliverMessage(row.id, { userId: input.userId, email: input.email, phone: input.phone, pushEnabled: input.pushEnabled, emailEnabled: input.emailEnabled, smsConsent: input.smsConsent, force: false });
}

async function deliverMessage(messageId: string, target: { userId: string | null; email: string | null; phone: string | null; pushEnabled: boolean; emailEnabled: boolean; smsConsent: boolean; force: boolean }) {
  const message = await prisma.covenantMessage.findUnique({ where: { id: messageId } });
  if (!message) return null;
  if (financePreviewWritesBlocked()) return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: "skipped", error: "preview" } });
  const settings = await covenantSettings();
  const clock = denverClock();
  if (!target.force && inQuietHours(clock.hour, settings.quietStart, settings.quietEnd)) {
    return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: "queued" } });
  }
  const pushText = pushBody(message.kind);
  try {
    if ((message.channel === "push" || target.force) && target.userId && target.pushEnabled && (target.force || settings.inboxDelivery || settings.pushDelivery)) {
      const payload = { title: PUSH_TITLES[message.kind] ?? "Covenant Partnership", body: messageOmitsAmount(pushText) ? pushText : "A private note is waiting in the app.", url: "/covenant" };
      if (target.force || settings.inboxDelivery) await recordPushInboxItem(target.userId, payload, message.idempotencyKey);
      if (target.force || settings.pushDelivery) await sendPushToUsers([target.userId], payload, "announcements", { inboxDedupeKey: message.idempotencyKey });
      return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: "sent", sentAt: new Date(), attempts: { increment: 1 }, error: null } });
    }
    if (message.channel === "email" && target.email && target.emailEnabled && (target.force || settings.emailDelivery)) {
      const sent = await sendCovenantEmail(target.email, message.body, message.idempotencyKey);
      return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: sent ? "sent" : "failed", sentAt: sent ? new Date() : null, attempts: { increment: 1 }, error: sent ? null : "email_not_delivered" } });
    }
    if (message.channel === "sms" && target.phone && target.smsConsent && settings.smsApproved) {
      const phone = normalizeUsPhone(target.phone);
      if (!phone || !(await canSendSms(phone, "marketing")) || process.env.SMS_SENDING_ENABLED !== "true") {
        return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: "skipped", error: "sms_not_allowed" } });
      }
      const sent = await sendCovenantSms(phone, pushBody(message.kind));
      return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: sent ? "sent" : "failed", sentAt: sent ? new Date() : null, attempts: { increment: 1 }, error: sent ? null : "sms_not_delivered" } });
    }
    return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: "skipped", error: "channel_disabled" } });
  } catch (error) {
    return prisma.covenantMessage.update({ where: { id: messageId }, data: { status: "failed", attempts: { increment: 1 }, error: error instanceof Error ? error.message : "delivery_failed" } });
  }
}

async function sendCovenantEmail(to: string, text: string, idempotencyKey: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim() || process.env.GIVING_REPORT_FROM_EMAIL?.trim();
  if (!apiKey || !from) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ from, to: [to], subject: "Covenant Partnership", text }),
  });
  return response.ok;
}

async function sendCovenantSms(phone: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID;
  if (!sid || !token || !service) return false;
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: phone, MessagingServiceSid: service, Body: `${body} Reply STOP to opt out.` }),
  });
  return response.ok;
}

export async function processCovenantReminders(now = new Date()) {
  const settings = await covenantSettings();
  const clock = denverClock(now);
  const kind = scheduledKind({ day: clock.day, month: clock.month, periodKey: clock.periodKey }, 1);
  const partners = await prisma.covenantPartnership.findMany({ where: { status: { in: ["active", "paused"] } }, include: { commitments: true, allocations: true } });
  const userIds = partners.map((partner) => partner.userId).filter((value): value is string => Boolean(value));
  const pending = userIds.length
    ? await prisma.givingHubOffPlatformIntent.findMany({ where: { userId: { in: userIds }, status: "pending_finance" }, select: { userId: true } })
    : [];
  const pendingUsers = new Set(pending.map((row) => row.userId));
  let sent = 0;
  let skipped = 0;
  if (!inQuietHours(clock.hour, settings.quietStart, settings.quietEnd)) {
    const queued = await prisma.covenantMessage.findMany({ where: { status: "queued" }, include: { partnership: true }, take: 50 });
    for (const message of queued) {
      if (reminderIsStale(message.kind, message.periodKey, clock)) {
        await prisma.covenantMessage.update({ where: { id: message.id }, data: { status: "skipped", error: "stale" } });
        skipped += 1;
        continue;
      }
      if (!message.partnership || !settings.automation || !kindAutomation(settings, message.kind)) continue;
      await deliverMessage(message.id, {
        userId: message.partnership.userId,
        email: message.partnership.inviteEmail,
        phone: message.partnership.invitePhone,
        pushEnabled: message.partnership.pushEnabled,
        emailEnabled: message.partnership.emailEnabled,
        smsConsent: message.partnership.smsConsent,
        force: false,
      });
      sent += 1;
    }
  }
  for (const partner of partners) {
    const month = partnerPeriods(partner, clock.periodKey);
    const kinds: ReminderKind[] = [];
    const preferred = scheduledKind({ day: clock.day, month: clock.month, periodKey: clock.periodKey }, partner.preferredDay);
    if (preferred) kinds.push(preferred);
    if (anniversaryDue(partner.startDate, clock.isoDate)) kinds.push("anniversary");
    const last = await prisma.covenantMessage.findFirst({ where: { partnershipId: partner.id, status: "sent" }, orderBy: { sentAt: "desc" } });
    for (const item of kinds) {
      if (item === "team_followup") continue;
      const decision = shouldSendReminder({
        kind: item,
        status: month.status,
        fulfilled: month.fulfillment === "fulfilled" || month.fulfillment === "exceeded",
        remindersPaused: partner.remindersPaused,
        automationEnabled: kindAutomation(settings, item) && partnerMessageHour(clock.hour),
        channelAllowed: partner.preferredChannel !== "none",
        unresolvedReport: partner.userId ? pendingUsers.has(partner.userId) : false,
        alreadySent: Boolean(await prisma.covenantMessage.findUnique({ where: { idempotencyKey: `covenant:${partner.id}:${clock.periodKey}:${item}` } })),
        cooldown: withinCooldown(last?.sentAt ?? null, now, settings.cooldownHours),
        quietHours: inQuietHours(clock.hour, settings.quietStart, settings.quietEnd),
        reversalReview: partner.reversalReview,
      });
      if (!decision.send && decision.reason !== "quiet_hours") {
        skipped += 1;
        continue;
      }
      await rememberMessage({
        partnershipId: partner.id,
        kind: item,
        periodKey: item === "anniversary" ? clock.isoDate.slice(0, 4) : clock.periodKey,
        automation: decision.reason === "quiet_hours" ? true : decision.send,
        name: partner.inviteName,
        userId: partner.userId,
        email: partner.inviteEmail,
        phone: partner.invitePhone,
        channel: partner.preferredChannel,
        pushEnabled: partner.pushEnabled,
        emailEnabled: partner.emailEnabled,
        smsConsent: partner.smsConsent,
        commitment: dollars(month.commitmentCents),
        contributed: dollars(month.receivedCents),
        remaining: dollars(month.remainingCents),
      });
      if (decision.send) sent += 1;
      else skipped += 1;
    }
  }
  if (financeSummaryDue(clock) && kindAutomation(settings, "team_followup")) {
    const reportPeriod = shiftPeriod(clock.periodKey, -1);
    const needing = partners.filter((partner) => partner.status === "active" && partnerPeriods(partner, reportPeriod).fulfillment !== "fulfilled" && partnerPeriods(partner, reportPeriod).fulfillment !== "exceeded").length;
    const key = `covenant:team:${reportPeriod}:summary`;
    const existing = await prisma.covenantMessage.findUnique({ where: { idempotencyKey: key } });
    if (!existing) {
      const directors = await prisma.delegatedPermission.findMany({ where: { permission: "finance.director", active: true }, select: { userId: true } });
      const pastor = await prisma.pastoralRoleSlot.findUnique({ where: { role: "senior_pastor" }, select: { userId: true } });
      const recipients = [...new Set([pastor?.userId, ...directors.map((director) => director.userId)].filter((value): value is string => Boolean(value)))];
      const body = `Covenant Partners summary for ${monthLabel(reportPeriod)} is ready. ${needing} active partnerships were not fulfilled. Open Finance for the private report. Individual amounts are not included here.`;
      await prisma.covenantMessage.create({ data: { id: id("cmsg"), kind: "team_followup", channel: "push", periodKey: clock.periodKey, status: "sent", idempotencyKey: key, body, sentAt: new Date() } });
      const payload = { title: "Covenant Partners summary", body: "The private monthly Covenant Partners report is ready in Finance.", url: "/finance/covenant" };
      for (const userId of recipients) {
        await recordPushInboxItem(userId, payload, key);
      }
      if (recipients.length) await sendPushToUsers(recipients, payload, "announcements", { inboxDedupeKey: key });
      sent += 1;
    }
  }
  return { examined: partners.length, sent, skipped, automation: settings.automation, periodKey: clock.periodKey };
}

export async function listCovenantMessages(actor: FinanceActor) {
  assertCovenant(actor, "covenant_read");
  const messages = await prisma.covenantMessage.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { partnership: { select: { inviteName: true } } } });
  return messages.map((message) => ({
    id: message.id,
    name: message.partnership?.inviteName ?? (message.idempotencyKey.startsWith("covenant:test:") ? "Signed-in administrator" : "Finance team"),
    kind: message.kind,
    channel: message.channel,
    status: message.status,
    periodKey: message.periodKey,
    error: message.error,
    test: message.idempotencyKey.startsWith("covenant:test:"),
    createdAt: message.createdAt.toISOString(),
    sentAt: message.sentAt?.toISOString() ?? null,
    body: message.body.slice(0, 240),
  }));
}

export async function sendCovenantTest(actor: FinanceActor, kind: string, channel = "inbox") {
  assertCovenant(actor, "covenant_message");
  assertWrites();
  const safeKind = COVENANT_TEMPLATES_KIND(kind);
  const safeChannel = channel === "email" || channel === "push" ? channel : "inbox";
  const recent = await prisma.covenantMessage.findFirst({
    where: {
      recipient: actor.user.id,
      idempotencyKey: { startsWith: `covenant:test:${actor.user.id}:` },
      createdAt: { gte: new Date(Date.now() - 8000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    return {
      ok: true,
      duplicate: true,
      inbox: null,
      push: null,
      email: null,
      body: pushBody(safeKind),
      message: "A test was just sent. Wait a moment before sending another.",
    };
  }
  const body = renderTemplate(await approvedBody(safeKind), { firstName: firstName(actor.user.name), month: monthLabel(denverClock().periodKey) });
  const key = `covenant:test:${actor.user.id}:${Date.now()}`;
  const payload = { title: "Covenant message preview", body: pushBody(safeKind), url: "/finance/covenant?tab=test" };
  let inbox: "created" | null = null;
  let push: "accepted" | "submitted" | "not_submitted" | "failed" | null = null;
  let email: "submitted" | "failed" | null = null;
  let status = "sent";
  let error: string | null = null;
  if (safeChannel === "inbox") {
    await recordPushInboxItem(actor.user.id, payload, key);
    inbox = "created";
  } else if (safeChannel === "push") {
    if (financePreviewWritesBlocked()) {
      push = "not_submitted";
      status = "skipped";
      error = "preview_writes_blocked";
    } else {
      const result = await sendPushToUsers([actor.user.id], payload, "announcements", { inboxDedupeKey: key });
      if (result.deliveredUsers > 0) {
        push = "accepted";
        inbox = "created";
      } else if (result.sent > 0) {
        push = "submitted";
      } else if (result.failedUsers > 0) {
        push = "failed";
        status = "failed";
        error = "push_failed";
      } else {
        push = "not_submitted";
        status = "failed";
        error = "no_device";
      }
    }
  } else {
    const to = actor.user.email;
    const sent = to ? await sendCovenantEmail(to, `${body}\n\nThis is a test sent only to the signed-in administrator.`, key) : false;
    email = sent ? "submitted" : "failed";
    if (!sent) {
      status = "failed";
      error = to ? "email_not_accepted" : "no_email";
    }
  }
  await prisma.covenantMessage.create({
    data: {
      id: id("cmsg"),
      kind: safeKind,
      channel: safeChannel,
      status,
      idempotencyKey: key,
      body,
      recipient: actor.user.id,
      error,
      sentAt: status === "sent" ? new Date() : null,
    },
  });
  await audit(actor, "covenant_test", actor.user.id, `Sent a test ${safeKind} ${safeChannel} message to self`);
  return { ok: true, duplicate: false, inbox, push, email, body, message: describeTestResult({ inbox, push, email }) };
}

function describeTestResult(result: { inbox: string | null; push: string | null; email: string | null }) {
  const parts: string[] = [];
  if (result.inbox === "created") parts.push("In-app notification created.");
  if (result.push === "accepted") parts.push("The push service accepted the notification for a device.");
  else if (result.push === "submitted") parts.push("Push notification submitted.");
  else if (result.push === "failed") parts.push("Push notification failed.");
  else if (result.push === "not_submitted") parts.push("No device push was submitted.");
  if (result.email === "submitted") parts.push("Email submitted.");
  else if (result.email === "failed") parts.push("Email was not submitted.");
  return parts.join(" ") || "Test recorded.";
}

export async function sendCovenantPersonal(actor: FinanceActor, partnershipId: string, note: string) {
  assertCovenant(actor, "covenant_message");
  assertWrites();
  const text = note.trim();
  if (text.length < 20 || text.length > 1000) throw new CovenantInputError("Write a short personal note.");
  const language = templateLanguageError(text);
  if (language) throw new CovenantInputError(language);
  const partner = await prisma.covenantPartnership.findUnique({ where: { id: partnershipId } });
  if (!partner || partner.status === "ended") throw new CovenantInputError("Choose an open partnership.");
  const channel = partner.preferredChannel === "email" || partner.preferredChannel === "sms" || partner.preferredChannel === "none" ? partner.preferredChannel : "push";
  const key = `covenant:personal:${partnershipId}:${Date.now()}`;
  const row = await prisma.covenantMessage.create({
    data: { id: id("cmsg"), partnershipId, kind: "personal", channel, periodKey: denverClock().periodKey, status: "held", idempotencyKey: key, body: text, recipient: partner.userId || partner.inviteEmail },
  });
  await deliverMessage(row.id, {
    userId: partner.userId,
    email: partner.inviteEmail,
    phone: partner.invitePhone,
    pushEnabled: partner.pushEnabled,
    emailEnabled: partner.emailEnabled,
    smsConsent: partner.smsConsent,
    force: true,
  });
  await audit(actor, "covenant_personal", partnershipId, "Sent a personal note");
  return { ok: true };
}

function COVENANT_TEMPLATES_KIND(kind: string) {
  return ["welcome", "gentle", "month_end", "partial", "fulfilled", "month_open", "anniversary", "paused", "resumed"].includes(kind) ? kind : "gentle";
}

export async function saveCovenantTemplate(actor: FinanceActor, key: string, draftBody: string, approve: boolean) {
  assertCovenant(actor, "covenant_message");
  assertWrites();
  const language = templateLanguageError(draftBody);
  if (language) throw new CovenantInputError(language);
  const placeholder = unresolvedPlaceholder(draftBody);
  if (placeholder) throw new CovenantInputError(placeholder);
  if (draftBody.trim().length < 20) throw new CovenantInputError("Write the full message before saving.");
  const current = await prisma.covenantTemplate.findUnique({ where: { key } });
  const body = approve ? draftBody.trim() : (current?.body || templateFor(key));
  const saved = await prisma.covenantTemplate.upsert({
    where: { key },
    update: { body, draftBody: approve ? null : draftBody.trim(), approved: approve, updatedBy: actor.user.id },
    create: { key, body, draftBody: approve ? null : draftBody.trim(), approved: approve, updatedBy: actor.user.id },
  });
  await audit(actor, "covenant_template", key, approve ? "Approved template" : "Saved template draft");
  return saved;
}

export async function listCovenantTemplates(actor: FinanceActor) {
  assertCovenant(actor, "covenant_read");
  const rows = await prisma.covenantTemplate.findMany();
  const keys = ["welcome", "month_open", "gentle", "month_end", "partial", "fulfilled", "anniversary", "paused", "resumed", "quarterly", "annual"];
  return keys.map((key) => {
    const row = rows.find((item) => item.key === key);
    return { key, body: row?.body || templateFor(key), draftBody: row?.draftBody ?? "", approved: row?.approved !== false };
  });
}

export async function saveCovenantSettings(actor: FinanceActor, input: Record<string, string>) {
  assertCovenant(actor, "covenant_manage");
  assertWrites();
  const allowed = ["covenant.automation", "covenant.defaultCents", "covenant.quietStart", "covenant.quietEnd", "covenant.cooldownHours", "covenant.smsApproved", "covenant.monthOpen", "covenant.appreciation", "covenant.midReminder", "covenant.finalReminder", "covenant.fulfillment", "covenant.teamSummary", "covenant.welcome", "covenant.anniversary", "covenant.email", "covenant.inbox", "covenant.push"] as const;
  for (const key of allowed) {
    if (input[key] == null) continue;
    await prisma.financeSetting.upsert({
      where: { key },
      update: { value: String(input[key]), updatedBy: actor.user.id },
      create: { key, value: String(input[key]), updatedBy: actor.user.id },
    });
  }
  await audit(actor, "covenant_settings", "settings", "Updated Covenant Partner settings");
  return covenantSettings();
}

export async function covenantReport(actor: FinanceActor, periodKey: string) {
  const overview = await covenantOverview(actor, periodKey);
  const partners = await listCovenantPartners(actor, periodKey);
  return { overview, partners };
}

export function covenantCsv(report: Awaited<ReturnType<typeof covenantReport>>) {
  const lines = [[
    "Name", "Status", "Commitment", "Received", "Remaining", "Fulfillment",
  ].map(csvCell).join(",")];
  for (const partner of report.partners) {
    lines.push([partner.name, partner.status, (partner.commitmentCents / 100).toFixed(2), (partner.receivedCents / 100).toFixed(2), (partner.remainingCents / 100).toFixed(2), partner.fulfillment].map(csvCell).join(","));
  }
  lines.push(["Expected", "Actual", "Projected annual", "Actual annual"].map(csvCell).join(","));
  lines.push([report.overview.expectedCents / 100, report.overview.actualCents / 100, report.overview.projectedAnnualCents / 100, report.overview.actualAnnualCents / 100].map((value) => csvCell(value)).join(","));
  return lines.join("\n");
}

export async function covenantPdf(report: Awaited<ReturnType<typeof covenantReport>>, generatedOn: string) {
  const overview = report.overview;
  const rows = report.partners.map((partner) => [
    partner.name,
    partner.status,
    formatCents(partner.commitmentCents),
    formatCents(partner.receivedCents),
    formatCents(partner.remainingCents),
    partner.label || partner.fulfillment,
  ]);
  return renderFinancePdf({
    title: "Covenant Partners report",
    period: overview.label,
    generatedOn,
    summary: [
      { label: "Expected", value: formatCents(overview.expectedCents) },
      { label: "Received", value: formatCents(overview.actualCents) },
      { label: "Remaining", value: formatCents(overview.remainingCents) },
      { label: "Fulfillment", value: `${overview.fulfillmentPercent}%`, emphasis: true },
    ],
    blocks: [
      { type: "paragraph", text: "Classification of tithe. Not additional church income." },
      {
        type: "pairs",
        pairs: {
          title: "This period",
          rows: [
            ["Active", String(overview.active)],
            ["Paused", String(overview.paused)],
            ["Ended", String(overview.ended)],
            ["Projected annual", formatCents(overview.projectedAnnualCents)],
            ["Actual annual", formatCents(overview.actualAnnualCents)],
          ],
        },
      },
      ...(rows.length
        ? [{ type: "table" as const, table: { title: "Partners", columns: ["Name", "Status", "Commitment", "Received", "Remaining", "Fulfillment"], rows, align: ["left" as const, "left" as const, "right" as const, "right" as const, "right" as const, "right" as const] } }]
        : [{ type: "empty" as const, text: "No Covenant Partners are recorded for this period." }]),
      ...(overview.incomeNote ? [{ type: "paragraph" as const, text: overview.incomeNote }] : []),
    ],
    disclaimer: "Covenant Partner amounts classify tithe. They are not a second gift and they are not additional church income. Automated reminders and texts stay off until those settings are turned on.",
  });
}

// A separate cron publishes one immutable aggregate per Denver day. No donor
// messages are sent, and no contribution or partnership records are modified.
export async function publishCovenantGroupProgress(now = new Date()) {
  if (!useDatabase() || financePreviewWritesBlocked()) return { status: "disabled" };
  const clock = denverClock(now);
  const key = GROUP_PROGRESS_PREFIX + clock.isoDate;
  if (await prisma.financeSetting.findUnique({ where: { key } })) return { status: "already_published" };
  const partners = await prisma.covenantPartnership.findMany({
    where: { startDate: { lte: monthBounds(clock.periodKey).end } },
    select: {
      userId: true, status: true, startDate: true, followUp: true,
      commitments: { select: { amountCents: true, effectiveOn: true } },
      allocations: { where: { periodKey: clock.periodKey, status: "applied" }, select: { periodKey: true, amountCents: true, status: true } },
    },
  });
  const snapshot = buildGroupProgress(partners.map((partner) => {
    const month = partnerPeriods(partner, clock.periodKey);
    return { userId: partner.userId, status: month.status, commitmentCents: month.commitmentCents, receivedCents: month.receivedCents };
  }), clock.isoDate);
  try {
    await prisma.financeSetting.create({ data: { key, value: JSON.stringify(snapshot), updatedBy: "system:covenant-group-progress" } });
  } catch (error) {
    if (!uniqueConflict(error)) throw error;
    return { status: "already_published" };
  }
  return { status: "published" };
}

async function readCovenantGroupProgress(status: string, isoDate: string) {
  if (!canReadGroupProgress(status)) return null;
  const row = await prisma.financeSetting.findFirst({
    where: { key: { startsWith: GROUP_PROGRESS_PREFIX + isoDate.slice(0, 7), lte: GROUP_PROGRESS_PREFIX + isoDate } },
    orderBy: { key: "desc" },
    select: { value: true },
  });
  if (!row) return null;
  try {
    return projectGroupProgress(JSON.parse(row.value), isoDate);
  } catch {
    return null;
  }
}

export async function memberCovenant(userId: string) {
  // The isolated QA flag selects the synthetic Prisma stub, never a database connection.
  if (!useDatabase() && !(process.env.MARRIAGE_E2E_ISOLATED === "1" && process.env.VERCEL_ENV !== "production")) return null;
  const partner = await prisma.covenantPartnership.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { commitments: { orderBy: { effectiveOn: "asc" } }, allocations: { where: { status: "applied" }, orderBy: { createdAt: "desc" } }, messages: { orderBy: { createdAt: "desc" }, take: 12 } },
  });
  if (!partner) return null;
  const clock = denverClock();
  const month = partnerPeriods(partner, clock.periodKey);
  const year = clock.periodKey.slice(0, 4);
  const annualCents = partner.allocations.filter((row) => row.periodKey.startsWith(year)).reduce((sum, row) => sum + row.amountCents, 0);
  return {
    id: partner.id,
    name: firstName(partner.inviteName),
    fullName: partner.inviteName,
    status: partner.status,
    startDate: partner.startDate,
    preferredDay: partner.preferredDay,
    kind: partner.kind,
    month,
    groupProgress: await readCovenantGroupProgress(partner.status, clock.isoDate),
    annualCents,
    recurringStatus: partner.recurringStatus,
    recurringProvider: partner.recurringProvider,
    communityOptIn: partner.communityOptIn,
    groupId: partner.communityOptIn ? COVENANT_GROUP_ID : null,
    pushEnabled: partner.pushEnabled,
    emailEnabled: partner.emailEnabled,
    smsConsent: partner.smsConsent,
    preferredChannel: partner.preferredChannel,
    remindersPaused: partner.remindersPaused,
    history: partner.allocations.map((row) => ({ id: row.id, periodKey: row.periodKey, amountCents: row.amountCents, source: row.source })),
    messages: partner.messages.map((row) => ({ id: row.id, kind: row.kind, body: row.body, createdAt: row.createdAt })),
  };
}

export async function updateOwnCovenant(userId: string, input: Record<string, unknown>) {
  const partner = await prisma.covenantPartnership.findFirst({ where: { userId, status: { in: ["active", "paused"] } } });
  if (!partner) throw new CovenantInputError("No covenant partnership.");
  if (input.action === "correction") {
    return prisma.covenantPartnership.update({ where: { id: partner.id }, data: { followUp: true, followUpNote: String(input.note ?? "Partner requested a correction.").slice(0, 500) } });
  }
  if (input.action === "community") return joinCovenantCommunity({ user: { id: userId, name: partner.inviteName }, isAdmin: false, roles: [] } as unknown as FinanceActor, partner.id);
  if (input.action === "recurring") {
    return prisma.covenantPartnership.update({ where: { id: partner.id }, data: { recurringStatus: "requested" } });
  }
  const smsConsent = input.smsConsent == null ? undefined : Boolean(input.smsConsent);
  if (smsConsent && !partner.invitePhone) throw new CovenantInputError("SMS consent needs a phone number on your profile.");
  return prisma.covenantPartnership.update({
    where: { id: partner.id },
    data: {
      pushEnabled: input.pushEnabled == null ? undefined : Boolean(input.pushEnabled),
      emailEnabled: input.emailEnabled == null ? undefined : Boolean(input.emailEnabled),
      smsConsent,
      remindersPaused: input.remindersPaused == null ? undefined : Boolean(input.remindersPaused),
      preferredChannel: typeof input.preferredChannel === "string" && ["push", "email", "sms", "none"].includes(input.preferredChannel) ? input.preferredChannel : undefined,
      preferredDay: input.preferredDay == null ? undefined : Math.min(28, Math.max(1, Number(input.preferredDay))),
    },
  });
}
