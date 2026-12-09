import { prisma } from "@/lib/db";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { inspectSmsConsent, normalizeUsPhone, smsTransportConfigured } from "@/lib/sms-server";
import { smsSegmentCount } from "@/lib/sms-policy";
import { COMMUNICATION_AUDIENCES, audienceByKey, dedupeIds, idsFromJson } from "@/lib/communications/audiences";
import { campaignSaveStatus, canCancelCampaign, resolveCommunicationsAccess, transmissionPermissions, type CommunicationsAccess } from "@/lib/communications/access";
import { planDispatch, recipientFromConsent, type DispatchRecipient } from "@/lib/communications/dispatch";
import { estimateCampaignCents, evaluateSpend } from "@/lib/communications/spend";
import { COMMUNICATION_TEMPLATES } from "@/lib/communications/templates";
import { SMS_SEGMENT_USD, composeOutboundSms, communicationsSchedulerEnabled, communicationsTransmissionEnabled } from "@/lib/communications/sms-compose";

const CHANNELS = ["sms", "push", "email", "whatsapp"] as const;

export function denverLocalToDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const probe = new Date(`${value}:00Z`);
  if (Number.isNaN(probe.getTime())) return null;
  const name = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", timeZoneName: "shortOffset" })
    .formatToParts(probe)
    .find((part) => part.type === "timeZoneName")?.value ?? "";
  const offset = name.replace("GMT", "");
  if (!/^[+-]\d{1,2}$/.test(offset)) return null;
  const normalized = `${offset.slice(0, 1)}${offset.slice(1).padStart(2, "0")}:00`;
  const date = new Date(`${value}:00${normalized}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function presentPhone(phone: string | null, full: boolean) {
  if (!phone) return "";
  return full ? phone : `ending ${phone.slice(-4)}`;
}

async function consented(phone: string) {
  const report = await inspectSmsConsent(phone);
  return report.consented && !report.optedOut;
}

export async function loadCommunicationsAccess(userId: string) {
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

async function monthSpendCents(db: Pick<typeof prisma, "smsDelivery" | "communicationCampaign">) {
  const range = denverMonthRange();
  const deliveries = await db.smsDelivery.findMany({
    where: range.start && range.end ? { queuedAt: { gte: range.start, lt: range.end } } : {},
    select: { bodyPreview: true, status: true },
  });
  let spentCents = 0;
  let reservedCents = 0;
  for (const row of deliveries) {
    const cents = estimateCampaignCents(1, smsSegmentCount(row.bodyPreview).segments);
    if (row.status === "queued" || row.status === "sending") reservedCents += cents;
    else if (row.status !== "suppressed") spentCents += cents;
  }
  const scheduled = await db.communicationCampaign.findMany({
    where: { status: "scheduled" },
    select: { audienceSummary: true },
  });
  for (const row of scheduled) {
    const summary = row.audienceSummary as { conservativeCents?: unknown };
    if (typeof summary?.conservativeCents === "number" && summary.conservativeCents > 0) reservedCents += summary.conservativeCents;
  }
  return { spentCents, reservedCents };
}

function transmissionEnv() {
  return {
    transmissionEnabled: communicationsTransmissionEnabled({
      COMMUNICATIONS_TRANSMISSION_ENABLED: process.env.COMMUNICATIONS_TRANSMISSION_ENABLED,
      SMS_SENDING_ENABLED: process.env.SMS_SENDING_ENABLED,
    }),
    schedulerEnabled: communicationsSchedulerEnabled({
      COMMUNICATIONS_SCHEDULER_ENABLED: process.env.COMMUNICATIONS_SCHEDULER_ENABLED,
    }),
  };
}

export async function communicationsOverview(userId: string) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  if (!access.allowed) return { access, error: "Communications access required." };
  const [campaigns, deliveries, optedOut, recent, span, limit, spend] = await Promise.all([
    prisma.communicationCampaign.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.smsDelivery.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.smsContactState.count({ where: { optedOut: true } }),
    prisma.communicationCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.smsDelivery.aggregate({ _min: { queuedAt: true }, _max: { queuedAt: true } }),
    spendLimitCents(),
    monthSpendCents(prisma),
  ]);
  const flags = transmissionEnv();
  const budget = evaluateSpend({ limitCents: limit, spentCents: spend.spentCents, reservedCents: spend.reservedCents, campaignCents: 0 });
  return {
    access,
    audiences: visibleAudiences(access, groups),
    transmissionEnabled: flags.transmissionEnabled,
    schedulerEnabled: flags.schedulerEnabled,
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
      sms: "Requires documented consent. Bulk sending is off.",
      push: "Existing notification schedules stay in place. This center does not send them.",
      email: "Existing email delivery stays in place. This center does not send it.",
      whatsapp: "WhatsApp remains on its current setup and is not sent from here.",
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
  const scheduledFor = status === "scheduled" ? denverLocalToDate(input.scheduledFor ?? "") : null;
  if (status === "scheduled" && !scheduledFor) throw new Error("Enter a Denver date and time.");
  const audienceSummary = { ...summary, segments: preview.segments, conservativeCents: estimateCents };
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
        createdBy: userId,
      },
    });
  });
  return { campaign, duplicate: false, willSend: false, schedulerEnabled: false };
}

async function assertWithinSpendLimit(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], estimateCents: number) {
  await tx.$queryRaw`SELECT "key" FROM "CommunicationSetting" WHERE "key" = 'smsSpendLimitCents' FOR UPDATE`;
  const limit = await spendLimitCents();
  if (limit === null) return;
  const spend = await monthSpendCents(tx);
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
      await assertWithinSpendLimit(tx, estimateCents);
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
  const permissions = transmissionPermissions(access.role, transmissionEnv());
  const plan = planDispatch({
    rawBody: input.body,
    recipients: report.recipients,
    prior: prior.map((row) => ({ idempotencyKey: row.idempotencyKey, phone: row.phone, status: row.status, providerSid: row.messageSid })),
    campaignKey: key,
    authorized: false,
    kind: input.audienceKey === "individual" ? "individual" : "bulk",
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
    willSend: false as const,
    reason: "Sending is disabled until the Senior Pastor authorizes transmission.",
  };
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
    return [{
      id: state.phone,
      name: person?.name ?? "No matching member",
      phone: state.phone,
      status: state.optedOut ? "Opted out" : active ? "Consent on file" : "No current consent",
      purposes: active ? "Announcements, services, events, ministry updates, visitor follow-up" : "None until a new consent form is submitted",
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
  const rows = await prisma.smsDelivery.findMany({ select: { status: true, bodyPreview: true, providerPriceUnits: true } });
  const totals = { prepared: rows.length, queued: 0, sent: 0, delivered: 0, undelivered: 0, failed: 0, suppressed: 0, segments: 0 };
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
  }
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
