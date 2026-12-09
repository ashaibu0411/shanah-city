import { prisma } from "@/lib/db";
import { isSeniorPastorUser } from "@/lib/anedot-pastor";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { inspectSmsConsent, normalizeUsPhone } from "@/lib/sms-server";
import { smsSegmentCount } from "@/lib/sms-policy";
import { COMMUNICATION_AUDIENCES, audienceByKey, dedupeIds, idsFromJson } from "@/lib/communications/audiences";
import { campaignSaveStatus, canCancelCampaign, resolveCommunicationsAccess, type CommunicationsAccess } from "@/lib/communications/access";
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
  }
  return {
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
}

async function spendLimitCents() {
  const row = await prisma.communicationSetting.findUnique({ where: { key: "smsSpendLimitCents" } });
  const value = Number(row?.value ?? "");
  return Number.isFinite(value) && value > 0 ? value : null;
}

export async function communicationsOverview(userId: string) {
  const { access, groups } = await loadCommunicationsAccess(userId);
  if (!access.allowed) return { access, error: "Communications access required." };
  const [campaigns, deliveries, optedOut, recent] = await Promise.all([
    prisma.communicationCampaign.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.smsDelivery.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.smsContactState.count({ where: { optedOut: true } }),
    prisma.communicationCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return {
    access,
    audiences: visibleAudiences(access, groups),
    transmissionEnabled: communicationsTransmissionEnabled({
      COMMUNICATIONS_TRANSMISSION_ENABLED: process.env.COMMUNICATIONS_TRANSMISSION_ENABLED,
      SMS_SENDING_ENABLED: process.env.SMS_SENDING_ENABLED,
    }),
    schedulerEnabled: communicationsSchedulerEnabled({
      COMMUNICATIONS_SCHEDULER_ENABLED: process.env.COMMUNICATIONS_SCHEDULER_ENABLED,
    }),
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
  const limit = await spendLimitCents();
  const estimateCents = Math.round(summary.eligibleSms * preview.segments * SMS_SEGMENT_USD * 100);
  if (input.requestedStatus === "scheduled" && limit !== null && estimateCents > limit) {
    throw new Error("This audience exceeds the SMS spending limit. Save it as a draft or lower the audience.");
  }
  const status = campaignSaveStatus(input.requestedStatus, access.role);
  const scheduledFor = status === "scheduled" ? denverLocalToDate(input.scheduledFor ?? "") : null;
  if (status === "scheduled" && !scheduledFor) throw new Error("Enter a Denver date and time.");
  const campaign = await prisma.communicationCampaign.create({
    data: {
      idempotencyKey: key,
      title: input.title.trim().slice(0, 120),
      subject: input.subject.trim().slice(0, 120),
      body: input.body.trim().slice(0, 1000),
      preview: preview.body,
      channels,
      audienceKey: input.audienceKey,
      audienceSummary: summary,
      status,
      scheduledFor,
      createdBy: userId,
    },
  });
  return { campaign, duplicate: false, willSend: false, schedulerEnabled: false };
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
  const row = await prisma.communicationCampaign.findUnique({ where: { id } });
  if (!row || row.status === "cancelled") throw new Error("That message is not waiting for approval.");
  return prisma.communicationCampaign.update({
    where: { id },
    data: { approvedBy: userId, approvedAt: new Date(), status: row.scheduledFor ? "scheduled" : "draft" },
  });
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
  const rows = await prisma.smsDelivery.findMany({ select: { status: true, bodyPreview: true } });
  const totals = { prepared: rows.length, queued: 0, sent: 0, delivered: 0, undelivered: 0, failed: 0, suppressed: 0, segments: 0 };
  for (const row of rows) {
    totals.segments += smsSegmentCount(row.bodyPreview).segments;
    if (row.status === "queued" || row.status === "sending") totals.queued += 1;
    if (row.status === "sent") totals.sent += 1;
    if (row.status === "delivered") totals.delivered += 1;
    if (row.status === "undelivered") totals.undelivered += 1;
    if (row.status === "failed") totals.failed += 1;
    if (row.status === "suppressed") totals.suppressed += 1;
  }
  const optedOut = await prisma.smsContactState.count({ where: { optedOut: true } });
  return {
    ...totals,
    optedOut,
    estimatedUsd: Math.round(totals.segments * SMS_SEGMENT_USD * 10000) / 10000,
    actualCost: "Twilio did not report a price on these messages.",
    estimateNote: "Estimated from Twilio's published US long-code outbound rate, before carrier fees.",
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
  if (needle.length < 2) return [];
  const allowed = access.canViewAllAudiences ? null : new Set(groups.filter((group) => access.audienceGroupIds.includes(group.id)).flatMap((group) => idsFromJson(group.memberIds)));
  const users = await prisma.user.findMany({
    where: { name: { contains: needle, mode: "insensitive" } },
    select: { id: true, name: true, phone: true },
    take: 8,
  });
  const visible = allowed ? users.filter((user) => allowed.has(user.id)) : users;
  return Promise.all(visible.map(async (user) => {
    const phone = normalizeUsPhone(user.phone ?? "");
    const sms = phone ? await consented(phone) : false;
    return { id: user.id, name: user.name, phone: presentPhone(phone, access.canViewPhones), sms };
  }));
}
