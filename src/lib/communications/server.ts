import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { communicationsSmsProvider, inspectSmsConsent, normalizeUsPhone, smsTransportConfigured } from "@/lib/sms-server";
import { smsSegmentCount } from "@/lib/sms-policy";
import { COMMUNICATION_AUDIENCES, audienceByKey, dedupeIds, idsFromJson } from "@/lib/communications/audiences";
import { campaignSaveStatus, canCancelCampaign, dispatchKindForAudience, liveSendAllowed, resolveCommunicationsAccess, transmissionPermissions, type CommunicationsAccess, type SendScope, type TransmissionEnv } from "@/lib/communications/access";
import { executeDispatch, planDispatch, recipientFromConsent, type DispatchRecipient, type SmsProvider } from "@/lib/communications/dispatch";
import { estimateCampaignCents, evaluateSpend } from "@/lib/communications/spend";
import { denverLocalToDate, nextWeeklyDenver, scheduleDecision } from "@/lib/communications/schedule";
import { COMMUNICATION_TEMPLATES } from "@/lib/communications/templates";
import { SMS_SEGMENT_USD, composeOutboundSms, communicationsBulkEnabled, communicationsGroupEnabled, communicationsIndividualEnabled, communicationsSchedulerEnabled } from "@/lib/communications/sms-compose";
import { smsConsentPurposeSummary, smsConsentCoversKids } from "@/lib/sms-consent-copy";

export { denverLocalToDate };

const CHANNELS = ["sms", "push", "email", "whatsapp"] as const;

function presentPhone(phone: string | null, full: boolean) {
  if (!phone) return "";
  return full ? phone : `ending ${phone.slice(-4)}`;
}

async function consented(phone: string) {
  const report = await inspectSmsConsent(phone);
  return report.consented && !report.optedOut;
}

export async function loadCommunicationsAccess(userId: string) {
  if (!useDatabase()) {
    const [seniorPastor, administrator] = await Promise.all([
      isSeniorPastorUser(userId),
      canManageAsAdmin({ id: userId }),
    ]);
    return {
      access: resolveCommunicationsAccess({ signedIn: true, seniorPastor, administrator, ledGroupIds: [] }),
      groups: [] as { id: string; name: string; memberIds: unknown; adminIds: unknown }[],
    };
  }
  const [seniorPastor, administrator, groups] = await Promise.all([
    isSeniorPastorUser(userId),
    canManageAsAdmin({ id: userId }),
    prisma.group.findMany({ select: { id: true, name: true, memberIds: true, adminIds: true } }),
  ]);
  const ledGroupIds = groups.filter((group) => idsFromJson(group.adminIds).includes(userId)).map((group) => group.id);
  return { access: resolveCommunicationsAccess({ signedIn: true, seniorPastor, administrator, ledGroupIds }), groups };
}

function visibleAudiences(access: CommunicationsAccess, groups: { id: string; name: string }[]) {
  const known = new Set(COMMUNICATION_AUDIENCES.map((item) => item.groupId).filter(Boolean));
  const extras = groups
    .filter((group) => !known.has(group.id))
    .filter((group) => access.canViewAllAudiences || access.audienceGroupIds.includes(group.id))
    .map((group) => ({ key: group.id, label: group.name, groupId: group.id, kind: "group" as const }));
  return [
    ...COMMUNICATION_AUDIENCES.filter((item) => item.kind !== "group" || access.canViewAllAudiences || (item.groupId && access.audienceGroupIds.includes(item.groupId))),
    ...extras,
  ];
}

async function peopleFor(ids: string[]) {
  if (!ids.length) return [];
  return prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, phone: true, email: true, participationType: true, pushEnabled: true },
  });
}

export async function summarizeAudience(access: CommunicationsAccess, groups: { id: string; memberIds: unknown }[], audienceKey: string, memberId = "") {
  return (await loadAudienceReport(access, groups, audienceKey, memberId)).summary;
}

async function loadAudienceReport(access: CommunicationsAccess, groups: { id: string; memberIds: unknown }[], audienceKey: string, memberId = "") {
  const defined = audienceByKey(audienceKey);
  const extra = groups.find((group) => group.id === audienceKey);
  const groupId = defined?.groupId ?? extra?.id;
  const kind = defined?.kind ?? (extra ? "group" : null);
  if (!kind) throw new Error("Choose an audience.");
  if (groupId && !access.canViewAllAudiences && !access.audienceGroupIds.includes(groupId)) {
    throw new Error("That audience is outside your ministry.");
  }
  let ids: string[] = [];
  if (kind === "individual") ids = memberId ? [memberId] : [];
  else if (kind === "members") ids = (await prisma.user.findMany({ where: { participationType: "member" }, select: { id: true } })).map((user) => user.id);
  else if (kind === "visitors") ids = (await prisma.user.findMany({ where: { participationType: { in: ["visitor", "guest"] } }, select: { id: true } })).map((user) => user.id);
  else if (kind === "parents") ids = dedupeIds((await prisma.familyMember.findMany({ select: { userId: true } })).map((row) => row.userId));
  else ids = idsFromJson(groups.find((group) => group.id === groupId)?.memberIds);
  ids = dedupeIds(ids);
  const people = await peopleFor(ids);
  const phones = people.flatMap((person) => {
    const phone = normalizeUsPhone(person.phone ?? "");
    return phone ? [phone] : [];
  });
  const [states, optIns, stops] = await Promise.all([
    phones.length ? prisma.smsContactState.findMany({ where: { phone: { in: phones } } }) : Promise.resolve([]),
    phones.length ? prisma.smsConsentEvent.findMany({ where: { phone: { in: phones }, eventType: "web_opt_in" }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
    phones.length ? prisma.smsConsentEvent.findMany({ where: { phone: { in: phones }, eventType: "carrier_stop" }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const opted = new Set(states.filter((state) => state.optedOut).map((state) => state.phone));
  const latestOptIn = new Map<string, Date>();
  const latestStop = new Map<string, Date>();
  for (const event of optIns) if (!latestOptIn.has(event.phone)) latestOptIn.set(event.phone, event.createdAt);
  for (const event of stops) if (!latestStop.has(event.phone)) latestStop.set(event.phone, event.createdAt);
  let eligibleSms = 0;
  let optedOut = 0;
  let missingPhone = 0;
  let missingEmail = 0;
  let pushReady = 0;
  const recipients: DispatchRecipient[] = [];
  for (const person of people) {
    const phone = normalizeUsPhone(person.phone ?? "");
    if (!person.email) missingEmail += 1;
    if (person.pushEnabled) pushReady += 1;
    if (!phone) {
      missingPhone += 1;
      continue;
    }
    const consentAt = latestOptIn.get(phone);
    const stopAt = latestStop.get(phone);
    const allowed = Boolean(consentAt && (!stopAt || consentAt > stopAt) && !opted.has(phone));
    if (opted.has(phone) || (stopAt && (!consentAt || stopAt >= consentAt))) optedOut += 1;
    else if (allowed) eligibleSms += 1;
    recipients.push(recipientFromConsent({
      id: person.id,
      phone,
      optedOut: opted.has(phone),
      suppressed: false,
      optInAt: consentAt ? consentAt.toISOString() : null,
      stopAt: stopAt ? stopAt.toISOString() : null,
    }));
  }
  const summary = {
    selected: people.length,
    eligibleSms,
    optedOut,
    missingPhone,
    missingEmail,
    pushReady,
    whatsAppReady: 0,
    estimatedUsd: Math.round(eligibleSms * SMS_SEGMENT_USD * 10000) / 10000,
    membershipIsNotConsent: true,
  };
  return { summary, recipients };
}

async function spendLimitCents() {
  const row = await prisma.communicationSetting.findUnique({ where: { key: "smsSpendLimitCents" } });
  const value = Number(row?.value ?? "");
  return Number.isFinite(value) && value > 0 ? value : null;
}

function denverMonthRange(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  if (!year || !month) return { start: null, end: null };
  const start = denverLocalToDate(`${year}-${String(month).padStart(2, "0")}-01T00:00`);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const end = denverLocalToDate(`${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00`);
  return { start, end };
}

function formatDenverDay(date: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", year: "numeric" }).format(date);
}

function deliveryCents(row: { bodyPreview: string; providerPriceUnits: number | null }) {
  if (row.providerPriceUnits && row.providerPriceUnits > 0) return Math.ceil(row.providerPriceUnits / 100);
  return estimateCampaignCents(1, smsSegmentCount(row.bodyPreview).segments);
}

async function monthSpendCents(db: Pick<typeof prisma, "smsDelivery" | "communicationCampaign">, excludeCampaignId?: string) {
  const range = denverMonthRange();
  const deliveries = await db.smsDelivery.findMany({
    where: range.start && range.end ? { queuedAt: { gte: range.start, lt: range.end } } : {},
    select: { bodyPreview: true, status: true, providerPriceUnits: true },
  });
  let spentCents = 0;
  let reservedCents = 0;
  for (const row of deliveries) {
    const cents = deliveryCents(row);
    if (row.status === "queued" || row.status === "sending" || row.status === "reserving") reservedCents += cents;
    else if (row.status !== "suppressed") spentCents += cents;
  }
  const scheduled = await db.communicationCampaign.findMany({
    where: { status: { in: ["scheduled", "reserving"] } },
    select: { id: true, audienceSummary: true },
  });
  for (const row of scheduled) {
    if (row.id === excludeCampaignId) continue;
    const summary = row.audienceSummary as { conservativeCents?: unknown };
    if (typeof summary?.conservativeCents === "number" && summary.conservativeCents > 0) reservedCents += summary.conservativeCents;
  }
  return { spentCents, reservedCents };
}

const CONTROL_KEYS = ["smsPaused", "smsIndividualDisabled", "smsGroupDisabled", "smsBulkDisabled", "smsScheduleDisabled", "smsKidsDisabled", "smsWhatsappDisabled", "smsFinanceDisabled"] as const;

async function readControls() {
  const rows = await prisma.communicationSetting.findMany({ where: { key: { in: [...CONTROL_KEYS] } } });
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const on = (key: string) => values.get(key) === "true";
  return {
    paused: on("smsPaused"),
    individualDisabled: on("smsIndividualDisabled"),
    groupDisabled: on("smsGroupDisabled"),
    bulkDisabled: on("smsBulkDisabled"),
    scheduleDisabled: on("smsScheduleDisabled"),
    kidsDisabled: on("smsKidsDisabled"),
    whatsappDisabled: on("smsWhatsappDisabled"),
    financeDisabled: on("smsFinanceDisabled"),
  };
}

export async function sendCategorySms(input: {
  phone: string;
  body: string;
  purpose: string;
  idempotencyKey: string;
  category: "kids" | "finance";
  enabled: boolean;
}) {
  if (!input.enabled) return { submitted: false, status: "disabled" as const, reason: "This category is not authorized." };
  const controls = await readControls();
  if (controls.paused) return { submitted: false, status: "paused" as const, reason: "All SMS transmission is paused." };
  if (input.category === "kids" && controls.kidsDisabled) return { submitted: false, status: "paused" as const, reason: "Kids Ministry SMS is paused." };
  if (input.category === "finance" && controls.financeDisabled) return { submitted: false, status: "paused" as const, reason: "Finance SMS is paused." };
  const consent = await inspectSmsConsent(input.phone);
  const categoryConsent = input.category === "kids" ? consent.kidsConsented : consent.consented;
  if (!consent.phone || !categoryConsent || consent.optedOut) {
    return { submitted: false, status: "consent_required" as const, reason: input.category === "kids" ? "Children's ministry SMS consent is required." : "Documented SMS consent is required." };
  }
  const composed = composeOutboundSms(input.body);
    const cents = estimateCampaignCents(1, composed.segments);
  const reserved = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT value FROM "CommunicationSetting" WHERE key = 'smsSpendLimitCents' FOR UPDATE`;
    const limitRow = await tx.communicationSetting.findUnique({ where: { key: "smsSpendLimitCents" } });
    const limit = Number(limitRow?.value ?? "");
    if (!Number.isFinite(limit) || limit <= 0) return false;
    const spend = await monthSpendCents(tx, undefined);
    const decision = evaluateSpend({ limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents, campaignCents: cents });
    if (!decision.allowed) return false;
    await tx.smsDelivery.create({
      data: {
        idempotencyKey: input.idempotencyKey,
        phone: consent.phone!,
        purpose: input.purpose.slice(0, 40),
        bodyPreview: composed.body.slice(0, 320),
        status: "reserving",
        source: "communications",
      },
    });
    return true;
  }).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002") return "duplicate" as const;
    throw error;
  });
  if (reserved === "duplicate") return { submitted: false, status: "duplicate" as const, reason: "This message was already reserved." };
  if (!reserved) return { submitted: false, status: "spend_blocked" as const, reason: "Save an approved monthly SMS limit before sending, or this message would exceed it." };
  const result = await communicationsSmsProvider().send({
    idempotencyKey: input.idempotencyKey,
    phone: consent.phone,
    body: composed.body,
    purpose: input.purpose,
  });
  if ("sid" in result || "ambiguous" in result) return { submitted: true, status: "ambiguous" in result ? "ambiguous" as const : "submitted" as const, reason: null };
  return { submitted: false, status: "failed" as const, reason: "Twilio did not accept the message." };
}

function transmissionEnv(controls: Awaited<ReturnType<typeof readControls>>, limitApproved: boolean): TransmissionEnv {
  return {
    individualEnabled: communicationsIndividualEnabled({ COMMUNICATIONS_INDIVIDUAL_ENABLED: process.env.COMMUNICATIONS_INDIVIDUAL_ENABLED }),
    groupEnabled: communicationsGroupEnabled({ COMMUNICATIONS_GROUP_ENABLED: process.env.COMMUNICATIONS_GROUP_ENABLED }),
    bulkEnabled: communicationsBulkEnabled({ COMMUNICATIONS_BULK_ENABLED: process.env.COMMUNICATIONS_BULK_ENABLED }),
    schedulerEnabled: communicationsSchedulerEnabled({ COMMUNICATIONS_SCHEDULER_ENABLED: process.env.COMMUNICATIONS_SCHEDULER_ENABLED }),
    paused: controls.paused,
    limitApproved,
    individualDisabled: controls.individualDisabled,
    groupDisabled: controls.groupDisabled,
    bulkDisabled: controls.bulkDisabled,
    scheduleDisabled: controls.scheduleDisabled,
  };
}

export async function communicationsOverview(userId: string) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  if (!access.allowed) return { access, error: "Communications access required." };
  const [campaigns, deliveries, optedOut, recent, span, limit, spend, controls] = await Promise.all([
    prisma.communicationCampaign.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.smsDelivery.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.smsContactState.count({ where: { optedOut: true } }),
    prisma.communicationCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.smsDelivery.aggregate({ _min: { queuedAt: true }, _max: { queuedAt: true } }),
    spendLimitCents(),
    monthSpendCents(prisma),
    readControls(),
  ]);
  const flags = transmissionEnv(controls, limit !== null);
  const budget = evaluateSpend({ limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents, campaignCents: 0 });
  return {
    access,
    audiences: visibleAudiences(access, groups),
    transmissionEnabled: flags.individualEnabled || flags.groupEnabled || flags.bulkEnabled,
    schedulerEnabled: flags.schedulerEnabled,
    controls: flags,
    smsConnected: smsTransportConfigured(),
    permissions: transmissionPermissions(access.role, flags),
    periodLabel: span._min.queuedAt && span._max.queuedAt ? `${formatDenverDay(span._min.queuedAt)} – ${formatDenverDay(span._max.queuedAt)}` : "No recorded messages",
    spendLimitCents: limit,
    spend: { ...spend, ...budget },
    campaigns: Object.fromEntries(campaigns.map((row) => [row.status, row._count._all])),
    recentCampaigns: access.canViewAllAudiences ? recent : recent.filter((row) => row.createdBy === userId),
    deliveries: Object.fromEntries(deliveries.map((row) => [row.status, row._count._all])),
    optedOut,
    channels: {
      sms: "Individual, group, and confirmed bulk SMS stay available to the Senior Pastor.",
      push: "Existing notification schedules stay in place. This center does not send them.",
      email: "Existing email delivery stays in place. This center does not send it.",
      whatsapp: "The confirmed WhatsApp sender has its own inbox, consent, and monthly limit. Automated notices stay off until templates are approved.",
      kids: "Kids Ministry uses the app first. Kids SMS sends only when the recorded consent includes children's ministry notifications.",
      finance: "A future verified gift can send a thank-you text with a secure receipt link. It does not ask for another gift, and earlier gifts are not texted again.",
    },
  };
}

export async function saveCommunicationCampaign(userId: string, input: {
  idempotencyKey: string;
  title: string;
  subject: string;
  body: string;
  audienceKey: string;
  memberId?: string;
  channels: string[];
  requestedStatus: string;
  scheduledFor?: string;
  recurrence?: string;
  recurrenceWeekday?: number;
  recurrenceTime?: string;
}) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  if (!access.canCompose) throw new Error("You can prepare messages only for a ministry you lead.");
  const key = input.idempotencyKey.trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(key)) throw new Error("Save the draft again.");
  const existing = await prisma.communicationCampaign.findUnique({ where: { idempotencyKey: key } });
  if (existing) return { campaign: existing, duplicate: true, willSend: false };
  const channels = input.channels.filter((channel) => CHANNELS.includes(channel as typeof CHANNELS[number]));
  if (!channels.length) throw new Error("Choose at least one channel to prepare.");
  if (channels.includes("whatsapp")) {
    // Record the request, but never hand it to the WhatsApp sender.
  }
  const preview = composeOutboundSms(input.body);
  const summary = await summarizeAudience(access, groups, input.audienceKey, input.memberId ?? "");
  const estimateCents = estimateCampaignCents(summary.eligibleSms, preview.segments);
  const status = campaignSaveStatus(input.requestedStatus, access.role);
  const weekly = input.recurrence === "weekly";
  if (weekly && (!Number.isInteger(input.recurrenceWeekday) || (input.recurrenceWeekday ?? -1) < 0 || (input.recurrenceWeekday ?? -1) > 6 || !/^\d{2}:\d{2}$/.test(input.recurrenceTime ?? ""))) {
    throw new Error("Choose a Denver weekday and time. No service reminder is created automatically.");
  }
  const scheduledFor = input.requestedStatus === "scheduled"
    ? weekly
      ? nextWeeklyDenver(Number(input.recurrenceWeekday), input.recurrenceTime ?? "", new Date())
      : denverLocalToDate(input.scheduledFor ?? "")
    : null;
  if (input.requestedStatus === "scheduled" && !scheduledFor) throw new Error("Enter a Denver date and time.");
  const audienceSummary = { ...summary, segments: preview.segments, conservativeCents: estimateCents, memberId: input.memberId ?? "" };
  const campaign = await prisma.$transaction(async (tx) => {
    if (status === "scheduled") await assertWithinSpendLimit(tx, estimateCents);
    return tx.communicationCampaign.create({
      data: {
        idempotencyKey: key,
        title: input.title.trim().slice(0, 120),
        subject: input.subject.trim().slice(0, 120),
        body: input.body.trim().slice(0, 1000),
        preview: preview.body,
        channels,
        audienceKey: input.audienceKey,
        audienceSummary,
        status,
        scheduledFor,
        recurrence: weekly ? "weekly" : null,
        recurrenceWeekday: weekly ? Number(input.recurrenceWeekday) : null,
        recurrenceTime: weekly ? input.recurrenceTime ?? null : null,
        createdBy: userId,
      },
    });
  });
  return { campaign, duplicate: false, willSend: false, schedulerEnabled: false };
}

async function assertWithinSpendLimit(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], estimateCents: number, excludeCampaignId?: string) {
  await tx.$queryRaw`SELECT "key" FROM "CommunicationSetting" WHERE "key" = 'smsSpendLimitCents' FOR UPDATE`;
  const limit = await spendLimitCents();
  if (limit === null) return;
  const spend = await monthSpendCents(tx, excludeCampaignId);
  const decision = evaluateSpend({ limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents, campaignCents: estimateCents });
  if (!decision.allowed) throw new Error(decision.blockReason ?? "This message would exceed the approved monthly SMS limit.");
}

export async function cancelCommunicationCampaign(userId: string, id: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canCompose) throw new Error("Communications access required.");
  const row = await prisma.communicationCampaign.findUnique({ where: { id } });
  if (!row || !canCancelCampaign(row.status)) throw new Error("That message can no longer be cancelled.");
  if (!access.canViewAllAudiences && row.createdBy !== userId) throw new Error("You can cancel only your own drafts.");
  return prisma.communicationCampaign.update({ where: { id }, data: { status: "cancelled", cancelledAt: new Date() } });
}

export async function approveCommunicationCampaign(userId: string, id: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canApprove) throw new Error("Only the Senior Pastor can approve a communication.");
  return prisma.$transaction(async (tx) => {
    const row = await tx.communicationCampaign.findUnique({ where: { id } });
    if (!row || row.status !== "pending_approval") throw new Error("That message is not waiting for approval.");
    const nextStatus = row.scheduledFor ? "scheduled" : "draft";
    if (nextStatus === "scheduled") {
      const summary = row.audienceSummary as { conservativeCents?: unknown };
      const estimateCents = typeof summary.conservativeCents === "number" ? summary.conservativeCents : 0;
      await assertWithinSpendLimit(tx, estimateCents, row.id);
    }
    return tx.communicationCampaign.update({
      where: { id },
      data: { approvedBy: userId, approvedAt: new Date(), status: nextStatus },
    });
  });
}

export async function pauseCommunicationCampaign(userId: string, id: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canCompose) throw new Error("Communications access required.");
  const row = await prisma.communicationCampaign.findUnique({ where: { id } });
  if (!row || row.status !== "scheduled") throw new Error("Only a scheduled message can be paused.");
  if (!access.canViewAllAudiences && row.createdBy !== userId) throw new Error("You can pause only your own schedules.");
  return prisma.communicationCampaign.update({ where: { id }, data: { status: "paused" } });
}

export async function resumeCommunicationCampaign(userId: string, id: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canCompose) throw new Error("Communications access required.");
  return prisma.$transaction(async (tx) => {
    const row = await tx.communicationCampaign.findUnique({ where: { id } });
    if (!row || row.status !== "paused") throw new Error("That schedule is not paused.");
    if (!access.canViewAllAudiences && row.createdBy !== userId) throw new Error("You can resume only your own schedules.");
    if (!row.scheduledFor) throw new Error("Enter a Denver date and time.");
    const summary = row.audienceSummary as { conservativeCents?: unknown };
    const estimateCents = typeof summary.conservativeCents === "number" ? summary.conservativeCents : 0;
    await assertWithinSpendLimit(tx, estimateCents);
    return tx.communicationCampaign.update({ where: { id }, data: { status: "scheduled" } });
  });
}

export async function reviewOutboundSms(userId: string, input: { body: string; audienceKey: string; memberId?: string; campaignKey?: string }) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  if (!access.canCompose) throw new Error("Communications access required.");
  const report = await loadAudienceReport(access, groups, input.audienceKey, input.memberId ?? "");
  const key = (input.campaignKey ?? "preview").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || "preview";
  const prior = await prisma.smsDelivery.findMany({
    where: { idempotencyKey: { startsWith: `${key}:` } },
    select: { idempotencyKey: true, phone: true, status: true, messageSid: true },
  });
  const limit = await spendLimitCents();
  const spend = await monthSpendCents(prisma);
  const controls = await readControls();
  const permissions = transmissionPermissions(access.role, transmissionEnv(controls, limit !== null));
  const audience = audienceByKey(input.audienceKey);
  const kind = dispatchKindForAudience(audience?.kind ?? (groups.some((group) => group.id === input.audienceKey) ? "group" : null), report.summary.eligibleSms);
  const plan = planDispatch({
    rawBody: input.body,
    recipients: report.recipients,
    prior: prior.map((row) => ({ idempotencyKey: row.idempotencyKey, phone: row.phone, status: row.status, providerSid: row.messageSid })),
    campaignKey: key,
    authorized: true,
    kind,
    permissions,
    spend: { limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents },
  });
  return {
    body: plan.body,
    segments: plan.segments,
    encoding: plan.encoding,
    selected: report.summary.selected,
    eligible: plan.eligible.length,
    excluded: plan.excluded.length + report.summary.missingPhone,
    missingPhone: report.summary.missingPhone,
    optedOut: report.summary.optedOut,
    estimatedCents: plan.estimatedCents,
    spentCents: spend.spentCents,
    reservedCents: spend.reservedCents,
    remainingCents: plan.remainingCents,
    warning: plan.warning,
    overLimit: plan.overLimit,
    limitActive: limit !== null,
    scope: kind,
    readyToSend: plan.transmit,
    willSend: false as const,
    reason: plan.reason ?? "Review complete. Sending still requires a separate confirmation.",
  };
}

export async function transmitCommunicationCampaign(userId: string, input: { id: string; confirm: boolean; confirmBulk?: boolean }, provider?: SmsProvider | null) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  const row = await prisma.communicationCampaign.findUnique({ where: { id: input.id } });
  if (!row || row.status === "cancelled" || row.status === "paused" || row.status === "submitted" || row.status === "reserving") {
    return { willSend: false, reason: row?.status === "submitted" ? "This message was already submitted to Twilio and cannot be recalled." : "That message is not ready to send." };
  }
  if (row.status === "pending_approval") return { willSend: false, reason: "Approval does not send a message. Confirm transmission separately." };
  if (!access.canViewAllAudiences && row.createdBy !== userId) return { willSend: false, reason: "You can send only your own prepared message." };
  const report = await loadAudienceReport(access, groups, row.audienceKey, "");
  const audience = audienceByKey(row.audienceKey);
  const audienceScope = dispatchKindForAudience(audience?.kind ?? (groups.some((group) => group.id === row.audienceKey) ? "group" : null), report.summary.eligibleSms);
  const limit = await spendLimitCents();
  const controls = await readControls();
  if (controls.paused) return { willSend: false, reason: "Communications Center SMS is paused." };
  if (limit === null) return { willSend: false, reason: "Save an approved monthly SMS limit before sending." };
  const env = transmissionEnv(controls, true);
  const permissions = transmissionPermissions(access.role, env);
  const gate = liveSendAllowed({
    role: access.role,
    scope: "individual",
    audienceScope,
    confirmed: input.confirm === true,
    confirmBulk: input.confirmBulk === true,
    transportConfigured: smsTransportConfigured(),
    permissions,
  });
  if (!gate.ok) return { willSend: false, reason: gate.reason };
  const memberId = row.audienceKey === "individual" ? recipientId(row.audienceSummary) : "";
  const fresh = memberId ? await loadAudienceReport(access, groups, row.audienceKey, memberId) : report;
  const prior = await prisma.smsDelivery.findMany({
    where: { idempotencyKey: { startsWith: `${row.id}:` } },
    select: { idempotencyKey: true, phone: true, status: true, messageSid: true },
  });
  const spend = await monthSpendCents(prisma);
  const plan = planDispatch({
    rawBody: row.body,
    recipients: fresh.recipients,
    prior: prior.map((item) => ({ idempotencyKey: item.idempotencyKey, phone: item.phone, status: item.status, providerSid: item.messageSid })),
    campaignKey: row.id,
    authorized: true,
    kind: audienceScope,
    permissions,
    spend: { limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents },
  });
  if (!plan.transmit) return { willSend: false, reason: plan.reason, estimatedCents: plan.estimatedCents, eligible: plan.eligible.length, excluded: plan.excluded.length };
  const reserved = await prisma.$transaction(async (tx) => {
    await assertWithinSpendLimit(tx, plan.estimatedCents, row.id);
    const updated = await tx.communicationCampaign.updateMany({
      where: { id: row.id, status: { in: ["draft", "scheduled"] } },
      data: { status: "reserving" },
    });
    return updated.count === 1;
  });
  if (!reserved) return { willSend: false, reason: "This message is already being sent." };
  const result = await executeDispatch(plan, provider ?? communicationsSmsProvider());
  const handedOff = result.submitted.some((item) => item.status === "queued" || item.status === "ambiguous");
  await prisma.communicationCampaign.update({
    where: { id: row.id },
    data: { status: handedOff ? "submitted" : "draft" },
  });
  return {
    willSend: result.transmitted,
    reason: result.transmitted ? "Submitted to Twilio. A message already accepted by Twilio cannot be recalled." : (result.reason ?? "Twilio did not accept the message."),
    submitted: result.submitted.length,
  };
}

function recipientId(summary: unknown) {
  const value = summary as { memberId?: unknown };
  return typeof value?.memberId === "string" ? value.memberId : "";
}

export async function setCommunicationControl(userId: string, key: string, enabled: boolean) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canEditSettings) throw new Error("Only the Senior Pastor can change communication controls.");
  if (!CONTROL_KEYS.includes(key as typeof CONTROL_KEYS[number])) throw new Error("That control is not available.");
  return prisma.communicationSetting.upsert({
    where: { key },
    create: { key, value: enabled ? "true" : "false", updatedBy: userId },
    update: { value: enabled ? "true" : "false", updatedBy: userId },
  });
}

export async function cancelPendingCampaigns(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canEditSettings) throw new Error("Only the Senior Pastor can cancel pending campaigns.");
  const result = await prisma.communicationCampaign.updateMany({
    where: { status: { in: ["draft", "scheduled", "pending_approval", "paused", "reserving"] } },
    data: { status: "cancelled", cancelledAt: new Date() },
  });
  return { cancelled: result.count, note: "Messages already accepted by Twilio stay with the carrier and cannot be recalled." };
}

export async function communicationWhatsAppInbox(userId: string, query: string, selectedPhone = "") {
  const { access } = await loadCommunicationsAccess(userId);
  const { communicationWhatsAppInbox: loadInbox } = await import("@/lib/communications/whatsapp-inbox");
  return loadInbox(userId, access, query, selectedPhone);
}

export async function communicationScheduleHistory(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.allowed) throw new Error("Communications access required.");
  return prisma.communicationScheduleRun.findMany({ orderBy: { createdAt: "desc" }, take: 30 });
}

/** Scheduled execution stays off unless COMMUNICATIONS_SCHEDULER_ENABLED is exactly "true". */
export async function runDueCommunications(now = new Date()) {
  const schedulerEnabled = communicationsSchedulerEnabled({ COMMUNICATIONS_SCHEDULER_ENABLED: process.env.COMMUNICATIONS_SCHEDULER_ENABLED });
  if (!schedulerEnabled) return { executed: 0, skipped: 0, reason: "Scheduled execution is disabled." };
  const controls = await readControls();
  if (controls.paused || controls.scheduleDisabled) return { executed: 0, skipped: 0, reason: "The Senior Pastor has disabled scheduled messaging." };
  const due = await prisma.communicationCampaign.findMany({
    where: { status: "scheduled", scheduledFor: { lte: now } },
    orderBy: { scheduledFor: "asc" },
    take: 20,
  });
  let executed = 0;
  let skipped = 0;
  for (const row of due) {
    if (!row.scheduledFor) continue;
    const occurrenceKey = row.scheduledFor.toISOString();
    const existing = await prisma.communicationScheduleRun.findUnique({
      where: { campaignId_occurrenceKey: { campaignId: row.id, occurrenceKey } },
    });
    const decision = scheduleDecision({
      dueAt: row.scheduledFor,
      now,
      staleMinutes: row.staleAfterMinutes || 90,
      enabled: true,
      alreadyRan: Boolean(existing),
    });
    if (decision === "wait") continue;
    if (decision !== "run") {
      await recordScheduleRun(row.id, occurrenceKey, decision, "The occurrence was not sent.");
      await advanceSchedule(row, now);
      skipped += 1;
      continue;
    }
    const claimed = await recordScheduleRun(row.id, occurrenceKey, "started", "Consent and spending are checked immediately before submission.");
    if (!claimed) {
      skipped += 1;
      continue;
    }
    const pastorId = row.approvedBy || row.createdBy;
    const result = await transmitCommunicationCampaign(pastorId, { id: row.id, confirm: true });
    await prisma.communicationScheduleRun.update({
      where: { campaignId_occurrenceKey: { campaignId: row.id, occurrenceKey } },
      data: { status: result.willSend ? "submitted" : "blocked", detail: result.reason ?? "Submitted." },
    });
    if (row.recurrence === "weekly") await advanceSchedule(row, now);
    if (result.willSend) executed += 1;
    else skipped += 1;
  }
  return { executed, skipped, reason: null };
}

async function recordScheduleRun(campaignId: string, occurrenceKey: string, status: string, detail: string) {
  try {
    await prisma.communicationScheduleRun.create({ data: { campaignId, occurrenceKey, status, detail } });
    return true;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002") return false;
    throw error;
  }
}

async function advanceSchedule(row: { id: string; recurrence: string | null; recurrenceWeekday: number | null; recurrenceTime: string | null }, now: Date) {
  if (row.recurrence === "weekly" && row.recurrenceWeekday !== null && row.recurrenceTime) {
    const next = nextWeeklyDenver(row.recurrenceWeekday, row.recurrenceTime, now);
    await prisma.communicationCampaign.update({ where: { id: row.id }, data: { status: "scheduled", scheduledFor: next } });
    return;
  }
  await prisma.communicationCampaign.update({ where: { id: row.id }, data: { status: "skipped" } });
}

export async function communicationTemplates(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.allowed) throw new Error("Communications access required.");
  const saved = await prisma.communicationTemplate.findMany();
  const byKey = new Map(saved.map((row) => [row.key, row]));
  return COMMUNICATION_TEMPLATES.map((seed) => {
    const custom = byKey.get(seed.key);
    return custom ? { ...seed, title: custom.title, subject: custom.subject, body: custom.body, purpose: custom.purpose, custom: true } : { ...seed, custom: false };
  });
}

export async function saveCommunicationTemplate(userId: string, input: { key: string; title: string; subject: string; body: string }) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canManageTemplates) throw new Error("Template editing is limited to church administrators.");
  const seed = COMMUNICATION_TEMPLATES.find((item) => item.key === input.key);
  if (!seed) throw new Error("Choose one of the church templates.");
  if (/covenant|fundraising|donation/i.test(`${input.title} ${input.body}`)) throw new Error("Covenant Partner fundraising texts stay off.");
  const body = input.body.trim().slice(0, 1000);
  if (body.length < 8) throw new Error("Write the template message.");
  return prisma.communicationTemplate.upsert({
    where: { key: seed.key },
    create: { key: seed.key, title: input.title.trim().slice(0, 120) || seed.title, subject: input.subject.trim().slice(0, 120) || seed.subject, body, purpose: seed.purpose, updatedBy: userId },
    update: { title: input.title.trim().slice(0, 120) || seed.title, subject: input.subject.trim().slice(0, 120) || seed.subject, body, updatedBy: userId },
  });
}

export async function communicationHistory(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.allowed) throw new Error("Communications access required.");
  const [messages, campaigns] = await Promise.all([
    prisma.smsDelivery.findMany({ orderBy: { queuedAt: "desc" }, take: 40 }),
    prisma.communicationCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  return {
    messages: messages.map((row) => ({
      id: row.id,
      messageSid: access.canViewPhones ? row.messageSid : row.messageSid ? "Recorded" : null,
      phone: presentPhone(row.phone, access.canViewPhones),
      purpose: row.purpose,
      status: row.status,
      errorCode: row.errorCode,
      queuedAt: row.queuedAt,
      sentAt: row.sentAt,
      deliveredAt: row.deliveredAt,
      failedAt: row.failedAt,
      segments: smsSegmentCount(row.bodyPreview).segments,
    })),
    campaigns: access.canViewAllAudiences ? campaigns : campaigns.filter((row) => row.createdBy === userId),
  };
}

export async function consentDirectory(userId: string, query: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canViewPhones) throw new Error("The consent directory is limited to church administrators.");
  const needle = query.trim().toLowerCase();
  const [states, events, users] = await Promise.all([
    prisma.smsContactState.findMany({ orderBy: { updatedAt: "desc" }, take: 100 }),
    prisma.smsConsentEvent.findMany({ orderBy: { createdAt: "desc" }, take: 300 }),
    prisma.user.findMany({ where: { phone: { not: null } }, select: { id: true, name: true, phone: true } }),
  ]);
  const byPhone = new Map(users.flatMap((user) => {
    const phone = normalizeUsPhone(user.phone ?? "");
    return phone ? [[phone, user] as const] : [];
  }));
  return states.flatMap((state) => {
    const person = byPhone.get(state.phone);
    const related = events.filter((event) => event.phone === state.phone);
    const latest = related[0];
    const optIn = related.find((event) => event.eventType === "web_opt_in");
    const stop = related.find((event) => event.eventType === "carrier_stop");
    const haystack = `${person?.name ?? ""} ${state.phone}`.toLowerCase();
    if (needle && !haystack.includes(needle)) return [];
    const active = Boolean(optIn && (!stop || optIn.createdAt > stop.createdAt) && !state.optedOut);
    const kidsCovered = active && smsConsentCoversKids(optIn ?? {});
    return [{
      id: state.phone,
      name: person?.name ?? "No matching member",
      phone: state.phone,
      status: state.optedOut ? "Opted out" : active ? "Consent on file" : "No current consent",
      kidsCovered,
      purposes: smsConsentPurposeSummary({ active, source: optIn?.source, disclosureVersion: optIn?.disclosureVersion }),
      source: optIn?.source ?? "None",
      consentedAt: optIn?.createdAt ?? null,
      changedAt: latest?.createdAt ?? state.updatedAt,
      optOuts: related.filter((event) => event.eventType === "carrier_stop").map((event) => event.createdAt),
      renewal: "A STOP stays in place until the person submits the SMS consent form again. START does not restore consent, and an administrator cannot create it.",
    }];
  });
}

export async function communicationUsage(userId: string) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canViewPhones) throw new Error("Usage is limited to church administrators.");
  const rows = await prisma.smsDelivery.findMany({ select: { status: true, bodyPreview: true, providerPriceUnits: true, purpose: true } });
  const totals = { prepared: rows.length, queued: 0, sent: 0, delivered: 0, undelivered: 0, failed: 0, suppressed: 0, segments: 0 };
  const byCategory: Record<string, { count: number; failed: number; cents: number }> = {
    sms: { count: 0, failed: 0, cents: 0 },
    whatsapp: { count: 0, failed: 0, cents: 0 },
    kids: { count: 0, failed: 0, cents: 0 },
    finance: { count: 0, failed: 0, cents: 0 },
  };
  let reportedUnits = 0;
  let reportedCount = 0;
  for (const row of rows) {
    totals.segments += smsSegmentCount(row.bodyPreview).segments;
    if (row.status === "queued" || row.status === "sending") totals.queued += 1;
    if (row.status === "sent") totals.sent += 1;
    if (row.status === "delivered") totals.delivered += 1;
    if (row.status === "undelivered") totals.undelivered += 1;
    if (row.status === "failed") totals.failed += 1;
    if (row.status === "suppressed") totals.suppressed += 1;
    if (row.providerPriceUnits) {
      reportedUnits += row.providerPriceUnits;
      reportedCount += 1;
    }
    const bucket = row.purpose.startsWith("kids") ? "kids" : row.purpose.startsWith("finance") ? "finance" : row.purpose.startsWith("whatsapp") ? "whatsapp" : "sms";
    byCategory[bucket].count += 1;
    if (row.status === "failed" || row.status === "undelivered") byCategory[bucket].failed += 1;
    if (row.status !== "suppressed") byCategory[bucket].cents += deliveryCents(row);
  }
  const whatsappFailed = await prisma.whatsAppMessage.count({ where: { status: { in: ["failed", "undelivered"] } } });
  const whatsappCount = await prisma.whatsAppMessage.count();
  byCategory.whatsapp.count += whatsappCount;
  byCategory.whatsapp.failed += whatsappFailed;
  const optedOut = await prisma.smsContactState.count({ where: { optedOut: true } });
  const limit = await spendLimitCents();
  const spend = await monthSpendCents(prisma);
  const budget = evaluateSpend({ limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents, campaignCents: 0 });
  return {
    ...totals,
    optedOut,
    estimatedUsd: Math.round(totals.segments * SMS_SEGMENT_USD * 10000) / 10000,
    conservativeCents: estimateCampaignCents(1, totals.segments),
    actualCost: reportedCount
      ? `Twilio reported $${(reportedUnits / 10000).toFixed(4)} on ${reportedCount} of ${rows.length} messages.`
      : "Twilio did not report a price on these messages.",
    byCategory,
    estimateNote: "The conservative total adds a carrier-fee allowance to Twilio's published US long-code rate. It is not an invoice.",
    spendLimitCents: limit,
    ...spend,
    ...budget,
  };
}

export async function saveCommunicationSettings(userId: string, spendLimitCents: number) {
  const { access } = await loadCommunicationsAccess(userId);
  if (!access.canEditSettings) throw new Error("Only the Senior Pastor can change communication settings.");
  if (!Number.isInteger(spendLimitCents) || spendLimitCents < 0 || spendLimitCents > 100000) {
    throw new Error("Enter a spending limit in cents.");
  }
  return prisma.communicationSetting.upsert({
    where: { key: "smsSpendLimitCents" },
    create: { key: "smsSpendLimitCents", value: String(spendLimitCents), updatedBy: userId },
    update: { value: String(spendLimitCents), updatedBy: userId },
  });
}

export async function searchCommunicationMembers(userId: string, query: string) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  if (!access.canCompose) throw new Error("Communications access required.");
  const needle = query.trim();
  if (needle.length < 1) return [];
  const allowed = access.canViewAllAudiences ? null : new Set(groups.filter((group) => access.audienceGroupIds.includes(group.id)).flatMap((group) => idsFromJson(group.memberIds)));
  const users = await prisma.user.findMany({
    where: { name: { contains: needle, mode: "insensitive" } },
    select: { id: true, name: true, phone: true, avatarUrl: true },
    take: 8,
  });
  const visible = allowed ? users.filter((user) => allowed.has(user.id)) : users;
  return Promise.all(visible.map(async (user) => {
    const phone = normalizeUsPhone(user.phone ?? "");
    const sms = phone ? await consented(phone) : false;
    const parts = (user.name ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
    return {
      id: user.id,
      name: user.name,
      phone: presentPhone(phone, access.canViewPhones),
      sms,
      avatarUrl: user.avatarUrl,
      initials: parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?",
    };
  }));
}
