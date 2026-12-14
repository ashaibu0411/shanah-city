import { randomUUID } from "node:crypto";
import { coupleDeviceGate, getCoupleNotifyPrefs } from "@/lib/couple-notify-prefs";
import { prisma } from "@/lib/db";
import type { PushDeliveryResult } from "@/lib/push-delivery-utils";
import { sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { useDatabase } from "@/lib/use-database";

type PartnerPayload = { title: string; body: string; url: string };

function isUniqueConflict(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}

async function claimPartnerNotification(userId: string, dedupeKey: string, payload: PartnerPayload) {
  if (!useDatabase()) return true;
  try {
    await prisma.pushInboxItem.create({
      data: {
        userId,
        dedupeKey,
        title: payload.title,
        body: payload.body,
        href: payload.url,
      },
    });
    return true;
  } catch (error) {
    if (isUniqueConflict(error)) return false;
    console.error("[couples-notify] claim failed", error instanceof Error ? error.message : "failed");
    return true;
  }
}

async function releasePartnerNotification(userId: string, dedupeKey: string) {
  if (!useDatabase()) return;
  await prisma.pushInboxItem.deleteMany({ where: { userId, dedupeKey } }).catch((error) => {
    console.error("[couples-notify] release failed", error instanceof Error ? error.message : "failed");
  });
}

function safeHref(url: string) {
  const trimmed = url.trim();
  if (trimmed.startsWith("/")) return trimmed.split("#")[0].slice(0, 240);
  try {
    const parsed = new URL(trimmed);
    return `${parsed.pathname}${parsed.search}`.slice(0, 240);
  } catch {
    return "/couples";
  }
}

function classifyProvider(result: PushDeliveryResult | null, thrown: boolean) {
  if (thrown || !result) return "failed";
  if (!result.configured) return "not-configured";
  if (result.sent > 0) return "accepted";
  if (result.errors.some((error) => /410|404|expired|NotRegistered|unregistered/i.test(error)) && result.sent === 0) {
    return "expired";
  }
  if (result.skippedPrefUsers > 0 && result.eligibleUsers === 0) return "skipped-pref";
  if (result.skippedNoDeviceUsers > 0 && result.sent === 0) return "skipped-no-device";
  if (result.eligibleUsers > 0 && result.sent === 0) return "rejected";
  return "failed";
}

async function recipientSnapshot(userId: string) {
  if (!useDatabase()) {
    return { pushEnabled: false, hasWebSubscription: false, hasNativeToken: false };
  }
  const [user, web, native] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { pushEnabled: true } }),
    prisma.pushSubscription.count({ where: { userId } }),
    prisma.nativePushToken.count({ where: { userId } }),
  ]);
  return {
    pushEnabled: user?.pushEnabled !== false,
    hasWebSubscription: web > 0,
    hasNativeToken: native > 0,
  };
}

async function writeDiagnostic(input: {
  coupleLinkId?: string;
  recipientUserId: string;
  kind: string;
  dedupeKey: string;
  href: string;
  pushEnabled: boolean;
  hasWebSubscription: boolean;
  hasNativeToken: boolean;
  attempted: boolean;
  providerStatus: string;
}) {
  if (!useDatabase() || !input.coupleLinkId) return;
  await prisma.coupleNotifyDiagnostic
    .create({
      data: {
        id: randomUUID(),
        coupleLinkId: input.coupleLinkId,
        recipientUserId: input.recipientUserId,
        kind: input.kind.slice(0, 40),
        dedupeKey: input.dedupeKey.slice(0, 180),
        pushEnabled: input.pushEnabled,
        hasWebSubscription: input.hasWebSubscription,
        hasNativeToken: input.hasNativeToken,
        attempted: input.attempted,
        providerStatus: input.providerStatus.slice(0, 40),
        href: input.href,
      },
    })
    .catch((error) => {
      console.error("[couples-notify] diagnostic", error instanceof Error ? error.message : "failed");
    });
}

export async function notifyLinkedPartner(input: {
  partnerId: string;
  payload: PartnerPayload;
  dedupeKey: string;
  coupleLinkId?: string;
  kind?: string;
}) {
  const partnerId = input.partnerId.trim();
  const href = safeHref(input.payload.url);
  const kind = input.kind ?? "partner";
  if (!partnerId) return { status: "skipped" as const, result: null };

  const prefs = await getCoupleNotifyPrefs(partnerId);
  const gate = coupleDeviceGate(prefs, kind);
  const snapshot = await recipientSnapshot(partnerId);
  if (gate === "skipped-category") {
    await writeDiagnostic({
      coupleLinkId: input.coupleLinkId,
      recipientUserId: partnerId,
      kind,
      dedupeKey: input.dedupeKey,
      href,
      ...snapshot,
      attempted: false,
      providerStatus: "skipped-category",
    });
    return { status: "skipped-category" as const, result: null };
  }

  const claimed = await claimPartnerNotification(partnerId, input.dedupeKey, input.payload);
  if (!claimed) {
    await writeDiagnostic({
      coupleLinkId: input.coupleLinkId,
      recipientUserId: partnerId,
      kind,
      dedupeKey: input.dedupeKey,
      href,
      ...snapshot,
      attempted: false,
      providerStatus: "duplicate",
    });
    return { status: "duplicate" as const, result: null };
  }

  if (gate === "skipped-pref" || gate === "quiet-hours") {
    await writeDiagnostic({
      coupleLinkId: input.coupleLinkId,
      recipientUserId: partnerId,
      kind,
      dedupeKey: input.dedupeKey,
      href,
      ...snapshot,
      attempted: false,
      providerStatus: gate,
    });
    console.info("[couples-notify]", {
      kind,
      dedupeKey: input.dedupeKey,
      providerStatus: gate,
      pushEnabled: snapshot.pushEnabled,
      hasWebSubscription: snapshot.hasWebSubscription,
      hasNativeToken: snapshot.hasNativeToken,
      attempted: false,
    });
    return { status: gate, result: null };
  }

  try {
    const result = await sendPushToUsersWithPushEnabled([partnerId], input.payload, {
      inboxDedupeKey: input.dedupeKey,
    });
    const providerStatus = classifyProvider(result, false);
    const failedDelivery =
      result.configured && result.eligibleUsers > 0 && result.sent === 0 && result.deliveredUsers === 0;
    if (failedDelivery) {
      await releasePartnerNotification(partnerId, input.dedupeKey);
    }
    await writeDiagnostic({
      coupleLinkId: input.coupleLinkId,
      recipientUserId: partnerId,
      kind,
      dedupeKey: input.dedupeKey,
      href,
      ...snapshot,
      attempted: result.configured && result.eligibleUsers > 0,
      providerStatus,
    });
    console.info("[couples-notify]", {
      kind,
      dedupeKey: input.dedupeKey,
      providerStatus,
      pushEnabled: snapshot.pushEnabled,
      hasWebSubscription: snapshot.hasWebSubscription,
      hasNativeToken: snapshot.hasNativeToken,
      attempted: result.configured && result.eligibleUsers > 0,
    });
    if (failedDelivery) return { status: "failed" as const, result };
    return { status: "sent" as const, result };
  } catch (error) {
    await releasePartnerNotification(partnerId, input.dedupeKey);
    await writeDiagnostic({
      coupleLinkId: input.coupleLinkId,
      recipientUserId: partnerId,
      kind,
      dedupeKey: input.dedupeKey,
      href,
      ...snapshot,
      attempted: true,
      providerStatus: "failed",
    });
    console.error("[couples-notify] send failed", error instanceof Error ? error.message : "failed");
    return { status: "failed" as const, result: null };
  }
}

export async function recordCoupleNotificationOpened(input: { userId: string; coupleLinkId: string; path: string }) {
  const href = safeHref(input.path);
  if (!href.startsWith("/couples")) return;
  const snapshot = await recipientSnapshot(input.userId);
  await writeDiagnostic({
    coupleLinkId: input.coupleLinkId,
    recipientUserId: input.userId,
    kind: "opened",
    dedupeKey: `couple-opened:${input.userId}:${Date.now()}`,
    href,
    ...snapshot,
    attempted: false,
    providerStatus: "opened",
  });
}
