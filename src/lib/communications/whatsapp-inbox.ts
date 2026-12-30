import { prisma } from "@/lib/db";
import type { CommunicationsAccess } from "@/lib/communications/access";
import { estimateCampaignCents, SUGGESTED_MONTHLY_LIMIT_CENTS } from "@/lib/communications/spend";
import { denverLocalToDate, denverParts } from "@/lib/communications/schedule";
import { contactInitials, memberMatchForPhone, whatsAppRecentDuplicate, whatsAppReplyDecision, whatsAppSpendDecision, whatsAppTemplateBoard, whatsAppTemplates, whatsAppWindowOpen, WHATSAPP_WINDOW_MS } from "@/lib/communications/whatsapp-policy";
import { normalizeUsPhone, postTwilioMessage, smsTransportConfigured } from "@/lib/sms-server";

function senderPhone() {
  const raw = (process.env.TWILIO_WHATSAPP_SENDER ?? "").replace(/^whatsapp:/i, "");
  const phone = normalizeUsPhone(raw);
  return phone && smsTransportConfigured() ? phone : null;
}

function repliesEnabled() {
  return process.env.COMMUNICATIONS_WHATSAPP_REPLIES_ENABLED === "true";
}

function maskPhone(phone: string, full: boolean) {
  return full ? phone : `ending ${phone.slice(-4)}`;
}

async function controlsPaused() {
  const rows = await prisma.communicationSetting.findMany({
    where: { key: { in: ["smsPaused", "smsWhatsappDisabled"] } },
  });
  return rows.some((row) => row.value === "true");
}

export async function recordInboundWhatsApp(input: { phone: string; body: string; messageSid: string | null; profileName?: string | null }) {
  const phone = normalizeUsPhone(input.phone);
  if (!phone) return;
  if (input.messageSid) {
    const existing = await prisma.whatsAppMessage.findFirst({ where: { messageSid: input.messageSid }, select: { id: true } });
    if (existing) return;
  }
  const now = new Date();
  await prisma.whatsAppConversation.upsert({
    where: { phone },
    create: {
      phone,
      contactName: input.profileName?.trim().slice(0, 120) || null,
      status: "open",
      unreadCount: 1,
      lastInboundAt: now,
      lastMessageAt: now,
    },
    update: {
      contactName: input.profileName?.trim().slice(0, 120) || undefined,
      status: "open",
      unreadCount: { increment: 1 },
      lastInboundAt: now,
      lastMessageAt: now,
    },
  });
  await prisma.whatsAppMessage.create({
    data: {
      phone,
      direction: "in",
      bodyPreview: input.body.slice(0, 320),
      messageSid: input.messageSid,
      status: "received",
    },
  });
  await linkWhatsAppReplyToGuest(phone, input.body, input.messageSid);
}

async function linkWhatsAppReplyToGuest(phone: string, body: string, messageSid: string | null) {
  try {
    const candidates = await prisma.guestSubmission.findMany({
      where: { phone: { contains: phone.slice(-4) } },
      select: { id: true, phone: true },
      take: 20,
    });
    const guest = candidates.find((row) => normalizeUsPhone(row.phone ?? "") === phone);
    if (!guest) return;
    if (messageSid) {
      const existing = await prisma.guestFollowUpActivity.findFirst({
        where: { guestId: guest.id, kind: "WhatsApp reply", note: { contains: messageSid } },
        select: { id: true },
      });
      if (existing) return;
    }
    await prisma.guestFollowUpActivity.create({
      data: {
        guestId: guest.id,
        kind: "WhatsApp reply",
        outcome: "received",
        note: `${messageSid ?? "no-sid"}: ${body.replace(/\s+/g, " ").trim().slice(0, 160)}`,
        actorId: "whatsapp-inbound",
        actorName: "WhatsApp",
      },
    });
  } catch {
    // A follow-up record must not reject the inbound webhook.
  }
}

export async function recordWhatsAppStatus(input: { messageSid: string; status: string; errorCode?: string | null }) {
  const status = input.status.toLowerCase();
  if (!["queued", "sent", "delivered", "read", "failed", "undelivered"].includes(status)) return;
  if (!input.messageSid) return;
  await prisma.whatsAppMessage.updateMany({
    where: { messageSid: input.messageSid },
    data: { status, errorCode: input.errorCode?.slice(0, 16) || null },
  });
  const financeStatus = status === "delivered" || status === "read"
    ? "delivered"
    : status === "sent"
      ? "accepted"
      : status === "failed" || status === "undelivered"
        ? "failed"
        : "pending";
  const kidsStatus = financeStatus === "delivered"
    ? "WhatsApp delivered"
    : financeStatus === "accepted"
      ? "WhatsApp accepted"
      : financeStatus === "failed"
        ? "WhatsApp failed"
        : "WhatsApp pending";
  await prisma.financeAcknowledgment.updateMany({
    where: { providerMessageSid: input.messageSid },
    data: { status: financeStatus, error: input.errorCode?.slice(0, 80) || null },
  }).catch(() => null);
  await prisma.kidsParentNotice.updateMany({
    where: { providerMessageSid: input.messageSid },
    data: { status: kidsStatus },
  }).catch(() => null);
  const { recordWhatsAppControlledTestStatus } = await import("@/lib/communications/whatsapp-controlled-test-server");
  await recordWhatsAppControlledTestStatus({
    messageSid: input.messageSid,
    status,
    errorCode: input.errorCode,
  }).catch(() => null);
}

export async function communicationWhatsAppInbox(userId: string, access: CommunicationsAccess, query: string, selectedPhone = "") {
  if (!access.canViewPhones) throw new Error("WhatsApp conversations are limited to church administrators.");
  const needle = query.trim().toLowerCase();
  const conversations = await prisma.whatsAppConversation.findMany({ orderBy: { lastMessageAt: "desc" }, take: 80 });
  const phones = conversations.map((row) => row.phone);
  const people = phones.length
    ? await prisma.user.findMany({ where: { phone: { not: null } }, select: { id: true, name: true, displayName: true, phone: true }, take: 500 })
    : [];
  const staffIds = [...new Set(conversations.map((row) => row.assignedTo).filter((id): id is string => Boolean(id)))];
  const staff = staffIds.length
    ? await prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true, displayName: true } })
    : [];
  const staffName = new Map(staff.map((person) => [person.id, (person.displayName || person.name).trim()]));
  const memberFor = (phone: string, preferred?: string | null) => memberMatchForPhone(phone, people, preferred);
  const latest = phones.length
    ? await prisma.whatsAppMessage.findMany({ where: { phone: { in: phones } }, orderBy: { createdAt: "desc" }, take: 400 })
    : [];
  const preview = new Map<string, string>();
  for (const row of latest) if (!preview.has(row.phone)) preview.set(row.phone, row.bodyPreview);
  const visible = conversations.filter((row) => {
    const member = memberFor(row.phone, row.contactName);
    const haystack = `${member?.name ?? ""} ${row.contactName ?? ""} ${row.phone} ${preview.get(row.phone) ?? ""}`.toLowerCase();
    return !needle || haystack.includes(needle);
  });
  const selected = normalizeUsPhone(selectedPhone);
  let thread = null;
  if (selected && visible.some((row) => row.phone === selected)) {
    await prisma.whatsAppConversation.update({ where: { phone: selected }, data: { unreadCount: 0 } });
    const [messages, conversation, consent] = await Promise.all([
      prisma.whatsAppMessage.findMany({ where: { phone: selected }, orderBy: { createdAt: "asc" }, take: 80 }),
      prisma.whatsAppConversation.findUnique({ where: { phone: selected } }),
      prisma.whatsAppContactState.findUnique({ where: { phone: selected } }),
    ]);
    const decision = whatsAppReplyDecision({
      repliesEnabled: repliesEnabled(),
      senderConfigured: Boolean(senderPhone()),
      paused: await controlsPaused(),
      whatsAppOptedIn: Boolean(consent?.optedIn),
      whatsAppOptedOut: Boolean(consent && consent.optedIn === false && consent.optedOutAt),
      lastInboundAt: conversation?.lastInboundAt ?? null,
      approvedTemplateSids: whatsAppTemplates(process.env.TWILIO_WHATSAPP_TEMPLATE_SIDS),
    });
    const member = memberFor(selected, conversation?.contactName);
    const inboundAt = conversation?.lastInboundAt ?? null;
    thread = {
      phone: selected,
      name: member?.name || conversation?.contactName || "WhatsApp contact",
      member: Boolean(member),
      userId: member?.userId || null,
      initials: contactInitials(member?.name || conversation?.contactName),
      status: conversation?.status ?? "open",
      assignedTo: conversation?.assignedTo ?? null,
      assignedName: conversation?.assignedTo ? staffName.get(conversation.assignedTo) ?? "Staff member" : null,
      notes: conversation?.notes ?? "",
      windowOpen: whatsAppWindowOpen(inboundAt),
      windowExpiresAt: inboundAt ? new Date(inboundAt.getTime() + WHATSAPP_WINDOW_MS).toISOString() : null,
      consent: consent?.optedIn ? "Consent on file" : "WhatsApp consent required",
      optedOut: Boolean(consent && !consent.optedIn && consent.optedOutAt),
      canReply: decision.ok,
      replyReason: decision.reason,
      messages: messages.map((row) => ({
        id: row.id,
        direction: row.direction,
        body: row.bodyPreview,
        status: row.status,
        createdAt: row.createdAt,
        messageSid: row.messageSid,
        canRetry: row.direction === "out" && (row.status === "failed" || row.status === "undelivered"),
      })),
    };
  }
  return {
    sendingEnabled: repliesEnabled() && Boolean(senderPhone()),
    note: senderPhone()
      ? "The confirmed Shanah City WhatsApp sender is on file. A reply inside 24 hours needs separate WhatsApp consent. Outside that window, an approved template is required. Automated WhatsApp notices stay off. SMS consent does not authorize a WhatsApp message."
      : "WhatsApp is separate from SMS. SMS consent does not authorize a WhatsApp message.",
    unread: visible.reduce((sum, row) => sum + row.unreadCount, 0),
    templates: whatsAppTemplateBoard({
      approvedSids: whatsAppTemplates(process.env.TWILIO_WHATSAPP_TEMPLATE_SIDS),
      kidsConfigured: process.env.TWILIO_WHATSAPP_KIDS_TEMPLATE_SIDS,
    }),
    conversations: visible.map((row) => {
      const member = memberFor(row.phone, row.contactName);
      return {
      phone: maskPhone(row.phone, true),
      name: member?.name || row.contactName || row.phone,
      member: Boolean(member),
      userId: member?.userId || null,
      initials: contactInitials(member?.name || row.contactName),
      status: row.status,
      unread: row.unreadCount,
      assignedTo: row.assignedTo,
      assignedName: row.assignedTo ? staffName.get(row.assignedTo) ?? "Staff member" : null,
      assignedToMe: row.assignedTo === userId,
      preview: preview.get(row.phone) ?? "",
      lastMessageAt: row.lastMessageAt,
      windowOpen: whatsAppWindowOpen(row.lastInboundAt),
    };
    }),
    thread,
  };
}

export async function updateWhatsAppConversation(userId: string, access: CommunicationsAccess, input: { phone: string; status?: string; assign?: "me" | "clear"; notes?: string }) {
  if (!access.canViewPhones) throw new Error("WhatsApp conversations are limited to church administrators.");
  const phone = normalizeUsPhone(input.phone);
  if (!phone) throw new Error("Choose a conversation.");
  const data: { status?: string; assignedTo?: string | null; notes?: string } = {};
  if (input.status && ["open", "pending", "resolved"].includes(input.status)) data.status = input.status;
  if (input.assign === "me") data.assignedTo = userId;
  if (input.assign === "clear") data.assignedTo = null;
  if (typeof input.notes === "string") data.notes = input.notes.trim().slice(0, 2000);
  await prisma.whatsAppConversation.update({ where: { phone }, data });
  return { willSend: false };
}

export async function replyToWhatsApp(access: CommunicationsAccess, input: { phone: string; body: string; templateSid?: string }) {
  if (!access.canViewPhones) throw new Error("WhatsApp conversations are limited to church administrators.");
  const phone = normalizeUsPhone(input.phone);
  if (!phone) return { willSend: false, reason: "Choose a conversation." };
  const [conversation, consent, paused] = await Promise.all([
    prisma.whatsAppConversation.findUnique({ where: { phone } }),
    prisma.whatsAppContactState.findUnique({ where: { phone } }),
    controlsPaused(),
  ]);
  const decision = whatsAppReplyDecision({
    repliesEnabled: repliesEnabled(),
    senderConfigured: Boolean(senderPhone()),
    paused,
    whatsAppOptedIn: Boolean(consent?.optedIn),
    whatsAppOptedOut: Boolean(consent && !consent.optedIn && consent.optedOutAt),
    lastInboundAt: conversation?.lastInboundAt ?? null,
    templateSid: input.templateSid,
    approvedTemplateSids: whatsAppTemplates(process.env.TWILIO_WHATSAPP_TEMPLATE_SIDS),
  });
  if (!decision.ok) return { willSend: false, reason: decision.reason };
  const from = senderPhone();
  if (!from) return { willSend: false, reason: "The WhatsApp sender is not configured on the church number." };
  const body = input.body.trim().slice(0, 1000);
  if (body.length < 1) return { willSend: false, reason: "Write the reply." };
  const now = new Date();
  const recent = await prisma.whatsAppMessage.findFirst({
    where: { phone, direction: "out", status: { notIn: ["failed", "undelivered"] } },
    orderBy: { createdAt: "desc" },
    select: { bodyPreview: true, createdAt: true },
  });
  if (whatsAppRecentDuplicate({ body, recentBody: recent?.bodyPreview ?? null, recentAt: recent?.createdAt ?? null, now })) {
    return { willSend: false, reason: "That reply was just submitted." };
  }
  const parts = denverParts(now);
  const monthStart = denverLocalToDate(`${parts.year}-${parts.month}-01T00:00`) ?? new Date(now.getFullYear(), now.getMonth(), 1);
  const [limitRow, sentCount] = await Promise.all([
    prisma.communicationSetting.findUnique({ where: { key: "whatsappSpendLimitCents" } }),
    prisma.whatsAppMessage.count({ where: { direction: "out", createdAt: { gte: monthStart }, status: { notIn: ["failed", "undelivered"] } } }),
  ]);
  const limitCents = Number(limitRow?.value ?? "");
  const spend = whatsAppSpendDecision({
    limitCents: Number.isFinite(limitCents) && limitCents > 0 ? limitCents : SUGGESTED_MONTHLY_LIMIT_CENTS,
    spentCents: estimateCampaignCents(sentCount, 1),
    nextCents: estimateCampaignCents(1, 1),
  });
  if (!spend.allowed) return { willSend: false, reason: spend.reason };
  const contentSid = decision.mode === "template" ? input.templateSid : undefined;
  const posted = await postTwilioMessage(phone, body, from, contentSid);
  const status = posted.outcome === "accepted" ? posted.status : posted.outcome === "ambiguous" ? "sending" : "failed";
  await prisma.whatsAppMessage.create({
    data: {
      phone,
      direction: "out",
      bodyPreview: body.slice(0, 320),
      messageSid: posted.outcome === "accepted" ? posted.sid : null,
      status,
      errorCode: posted.outcome === "rejected" ? posted.errorCode : null,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { phone },
    data: { lastMessageAt: new Date(), status: "pending" },
  });
  return { willSend: posted.outcome !== "rejected", reason: posted.outcome === "rejected" ? "WhatsApp did not accept the reply." : "Submitted to WhatsApp." };
}
