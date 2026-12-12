import { prisma } from "@/lib/db";
import { sendPushToUsers } from "@/lib/push-server";
import type { KidCheckIn } from "@/lib/member-types";
import type { KidsIncident, KidsLesson } from "@/lib/kids-types";
import { getConfiguredKidsGroupId } from "@/lib/kids-access-server";
import { getGroups } from "@/lib/group-server";
import { isKidsMinistryGroup } from "@/lib/kids-types";
import { chooseKidsChannel, denverServiceDay, kidsNoticeCopy, kidsNoticeKey, kidsSmsPurpose, kidsTemplateKey, type KidsNoticeKind } from "@/lib/communications/kids-parent-notice";
import { sendApprovedWhatsAppTemplate, whatsAppSenderPhone } from "@/lib/communications/whatsapp-template-send";
import { kidsPickupAccessUrl } from "@/lib/kids-pickup-access";
import { inspectSmsConsent, normalizeUsPhone } from "@/lib/sms-server";

async function getKidsTeamUserIds() {
  const configuredId = getConfiguredKidsGroupId();
  const groups = await getGroups();
  const ids = new Set<string>();

  for (const group of groups) {
    if (group.id === configuredId || isKidsMinistryGroup(group)) {
      for (const memberId of group.memberIds) {
        ids.add(memberId);
      }
    }
  }

  return [...ids];
}

export async function notifyKidsCheckIn(checkIn: KidCheckIn) {
  const userIds = await getKidsTeamUserIds().then((ids) =>
    ids.filter((id) => id !== checkIn.parentUserId),
  );
  const hasAllergy = Boolean(checkIn.allergies?.trim());
  const hasMedical = Boolean(checkIn.medicalNotes?.trim());
  const urgent = hasAllergy || hasMedical;

  // Lock-screen notifications must never contain children's names or medical details.
  const body = urgent
    ? "A child has a safety note requiring staff review. Open the secure Kids Ministry dashboard."
    : "A child has checked in. Open the secure Kids Ministry dashboard for details.";

  return sendPushToUsers(
    userIds,
    {
      title: urgent ? "Kids check-in — safety alert" : "Kids check-in",
      body,
      url: `/kids-ministry?service=${encodeURIComponent(checkIn.service)}`,
    },
    "kids",
  );
}

export async function notifyKidsLessonPublished(lesson: KidsLesson) {
  const userIds = await getKidsTeamUserIds();
  return sendPushToUsers(
    userIds.filter((id) => id !== lesson.createdBy),
    {
      title: "Kids lesson published",
      body: `${lesson.ageGroup}: ${lesson.title}`,
      url: `/kids-ministry?week=${encodeURIComponent(lesson.weekStarting)}`,
    },
    "kids",
  );
}

export async function notifyKidsIncident(incident: KidsIncident) {
  if (!incident.parentUserId) {
    return { sent: 0, skipped: 1, configured: false };
  }

  return sendPushToUsers(
    [incident.parentUserId],
    {
      title: "Kids ministry update",
      body: "Please sign in to review a private Kids Ministry update.",
      url: "/profile",
    },
    "kids",
  );
}

/** Notify the linked guardian without exposing the pickup secret on the lock screen. */
export async function notifyGuardianKidsCheckIn(checkIn: KidCheckIn) {
  return notifyParentForCheckIn(checkIn, "check_in");
}

export async function notifyGuardianKidsCheckOut(checkIn: KidCheckIn) {
  return notifyParentForCheckIn(checkIn, "checkout");
}

export async function notifyParentForCheckIn(checkIn: KidCheckIn, kind: KidsNoticeKind) {
  const day = denverServiceDay(checkIn.checkedInAt);
  const parent = checkIn.parentUserId
    ? await prisma.user.findUnique({ where: { id: checkIn.parentUserId }, select: { phone: true, pushEnabled: true } })
    : null;
  const pickupPhone = checkIn.authorizedPickup?.find((contact) => contact.phone)?.phone ?? "";
  const phone = normalizeUsPhone(parent?.phone || pickupPhone);
  const parentKey = phone || checkIn.parentUserId || checkIn.id;
  const key = kidsNoticeKey({ kind, parentKey, service: checkIn.service, day });
  const existing = await prisma.kidsParentNotice.findUnique({ where: { idempotencyKey: key } });
  if (existing) {
    return { status: await liveNoticeStatus(existing.status, key), channel: existing.channel, consolidated: true, parentPhone: phone, deliveryNote: "Already notified for this family." };
  }
  const [web, native] = checkIn.parentUserId
    ? await Promise.all([
      prisma.pushSubscription.count({ where: { userId: checkIn.parentUserId } }),
      prisma.nativePushToken.count({ where: { userId: checkIn.parentUserId } }),
    ])
    : [0, 0];
  const hasApp = Boolean(checkIn.parentUserId && parent?.pushEnabled !== false && (web > 0 || native > 0));
  const consent = phone ? await inspectSmsConsent(phone) : { consented: false, optedOut: false, kidsConsented: false, phone: null };
  const whatsAppState = phone ? await prisma.whatsAppContactState.findUnique({ where: { phone } }) : null;
  let preference: "sms" | "whatsapp" | undefined;
  if (checkIn.parentUserId) {
    try {
      const row = await prisma.communicationPreference.findFirst({
        where: { userId: checkIn.parentUserId, purpose: "kids", enabled: true, withdrawnAt: null, channel: { in: ["sms", "whatsapp"] } },
        select: { channel: true },
      });
      if (row?.channel === "sms" || row?.channel === "whatsapp") preference = row.channel;
    } catch (error) {
      const missing = typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2021";
      if (!missing) throw error;
    }
  }
  const controls = await prisma.communicationSetting.findMany({ where: { key: { in: ["smsPaused", "smsKidsDisabled", "smsWhatsappDisabled"] } } });
  const paused = controls.some((row) => row.key === "smsPaused" && row.value === "true") || controls.some((row) => row.key === "smsKidsDisabled" && row.value === "true");
  const whatsAppPaused = controls.some((row) => row.key === "smsWhatsappDisabled" && row.value === "true");
  const whatsAppEnabled = Boolean(whatsAppSenderPhone()) && !whatsAppPaused;
  const choice = chooseKidsChannel({
    hasAppChannel: hasApp,
    smsEnabled: process.env.COMMUNICATIONS_KIDS_ENABLED === "true",
    paused,
    consented: Boolean(consent.kidsConsented),
    optedOut: Boolean(consent.optedOut),
    phone,
    whatsAppEnabled,
    whatsAppReady: Boolean(whatsAppSenderPhone()),
    whatsAppConsented: Boolean(whatsAppState?.optedIn),
    whatsAppOptedOut: Boolean(whatsAppState?.optedOutAt),
    preference,
  });
  let status: string = choice.status;
  let channel = choice.channel;
  let providerMessageSid: string | null = null;
  if (choice.channel === "whatsapp" && phone) {
    const sent = await deliverKidsWhatsApp(checkIn.id, kind, phone, Boolean(whatsAppState?.optedIn), Boolean(whatsAppState?.optedOutAt));
    providerMessageSid = sent.messageSid;
    if (sent.willSend && sent.status !== "failed") {
      status = sent.status === "delivered" ? "WhatsApp delivered" : sent.status === "accepted" ? "WhatsApp accepted" : "WhatsApp pending";
      channel = "whatsapp";
    } else if (sent.status === "failed") {
      status = kind === "urgent" ? "Call parent" : "WhatsApp failed";
      channel = kind === "urgent" ? "call" : "whatsapp";
    } else {
      status = "WhatsApp held";
      channel = "whatsapp";
    }
  } else if (choice.channel === "app" && checkIn.parentUserId) {
    const sentence = kidsNoticeCopy(kind).replace(/^Shanah Kids:\s*/, "");
    const push = await sendPushToUsers([checkIn.parentUserId], { title: "Shanah Kids", body: sentence, url: "/kids-pickup" }, "kids").catch(() => ({ sent: 0 }));
    if (push.sent > 0) {
      status = "App notification sent";
      channel = "app";
    } else {
      status = "Call parent";
      channel = "call";
    }
  } else if (choice.channel === "sms" && phone) {
    const { sendCategorySms } = await import("@/lib/communications/server");
    const sent = await sendCategorySms({
      phone,
      body: kidsNoticeCopy(kind),
      purpose: kidsSmsPurpose(kind),
      idempotencyKey: key,
      category: "kids",
      enabled: process.env.COMMUNICATIONS_KIDS_ENABLED === "true",
    });
    status = sent.submitted ? "SMS submitted" : sent.status === "failed" ? "SMS failed" : "Call parent";
    channel = sent.submitted ? "sms" : "call";
  }
  try {
    await prisma.kidsParentNotice.create({
      data: { idempotencyKey: key, checkInId: checkIn.id, kind, channel, status, phoneLast4: phone ? phone.slice(-4) : null, providerMessageSid },
    });
  } catch {
    return { status, channel, consolidated: true, parentPhone: phone, deliveryNote: "Already notified for this family." };
  }
  const urgentNote = kind === "urgent" ? " Call the parent. The assistance screen is separate from this message." : "";
  const heldNote = status === "WhatsApp held" ? " WhatsApp stays held until the template is approved, the workflow is enabled, and a controlled test is recorded." : "";
  return { status, channel, consolidated: false, parentPhone: phone, deliveryNote: `${status}.${urgentNote}${heldNote}`.replace(/\s+/g, " ").trim() };
}

async function deliverKidsWhatsApp(checkInId: string, kind: KidsNoticeKind, phone: string, consented: boolean, optedOut: boolean) {
  try {
    const template = await prisma.whatsAppContentTemplate.findUnique({ where: { key: kidsTemplateKey(kind) } });
    const origin = process.env.TWILIO_WEBHOOK_BASE_URL || "https://shanahcity.org";
    const link = kidsPickupAccessUrl(checkInId, process.env.FINANCE_RECEIPT_LINK_SECRET ?? "", origin);
    const body = template?.body ?? "";
    if (/\{\{1\}\}/.test(body) && !link) {
      return { willSend: false, status: "skipped" as const, reason: "pickup_link_unavailable", messageSid: null };
    }
    return sendApprovedWhatsAppTemplate({
      phone,
      body,
      variables: /\{\{1\}\}/.test(body) && link ? { "1": link } : {},
      consented,
      optedOut,
      templateStatus: template?.status ?? "draft",
      providerSid: template?.providerSid ?? null,
      workflowEnabled: template?.workflowEnabled === true,
      testPassed: template?.testStatus === "passed",
    });
  } catch {
    return { willSend: false, status: "skipped" as const, reason: "template_not_approved", messageSid: null };
  }
}

async function liveNoticeStatus(status: string, key: string) {
  if (status !== "SMS submitted") return status;
  const delivery = await prisma.smsDelivery.findUnique({ where: { idempotencyKey: key }, select: { status: true } });
  if (delivery?.status === "delivered") return "SMS delivered";
  if (delivery?.status === "failed" || delivery?.status === "undelivered") return "SMS failed";
  return status;
}
