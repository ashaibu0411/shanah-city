import webpush from "web-push";
import { prisma } from "@/lib/db";
import {
  devotionIdFromReadyUrl,
  devotionReadyDedupeKey,
  legacyDevotionDeliveryKey,
} from "@/lib/push-delivery-utils";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { getUsers } from "@/lib/auth-server";
import type { NotificationPrefs, NotificationTopic } from "@/lib/auth-types";
import { getConfiguredWorshipGroupId } from "@/lib/worship-access-server";
import { getGroups } from "@/lib/group-server";
import {
  rehearsalDateTimeLabel,
  serviceDateTimeLabel,
} from "@/lib/worship-types";
import * as pushDb from "@/lib/stores/push-db";
import * as pushJson from "@/lib/stores/push-json";
import { isTrackedJoinMeeting, isAutomatedReminderMeeting, MANUAL_PUSH_MEETING_GROUP_IDS } from "@/lib/meeting-catalog";
import { useDatabase } from "@/lib/use-database";
import {
  isNativePushConfigured,
  sendNativePush,
  shouldDropNativeToken,
} from "@/lib/native-push-server";
import { withPushBranding } from "@/lib/push-branding";
import { mediaClipPageHref } from "@/lib/media-clips-utils";
import { SCHEDULE_SLOT_META, type ScheduleSlotType } from "@/lib/prayer-schedule-types";
import {
  emptyPushDeliveryResult,
  fastingDeviceReceiptKey,
  getScheduledPushEligibility,
  preferenceMatchesAnyTopic,
  preferenceMatchesPushEnabled,
  preferenceMatchesTopic,
  resolveNotificationPrefs,
  type PushDeliveryResult,
} from "@/lib/push-delivery-utils";
import { getAppNotifications } from "@/lib/notification-server";
import { selectCurrentDeviceRegistrations } from "@/lib/push-device-selection";
import { worshipMemberServicePath } from "@/lib/worship-plan-links";

export type { PushDeliveryResult } from "@/lib/push-delivery-utils";
export {
  fastingDeviceDeliveryComplete,
  shouldMarkScheduledPushComplete,
} from "@/lib/push-delivery-utils";

const store = () => (useDatabase() ? pushDb : pushJson);

export type { StoredNativePushToken, StoredPushSubscription } from "@/lib/stores/push-json";

export const getPushSubscriptions = () => store().getPushSubscriptions();
export const savePushSubscription = (
  userId: string,
  subscription: webpush.PushSubscription,
) => store().savePushSubscription(userId, subscription);
export const removePushSubscription = (userId: string, endpoint?: string) =>
  store().removePushSubscription(userId, endpoint);
export const getNativePushTokens = () => store().getNativePushTokens();
export const saveNativePushToken = (
  userId: string,
  token: string,
  platform: "ios" | "android",
) => store().saveNativePushToken(userId, token, platform);
export const removeNativePushToken = (userId: string, token?: string) =>
  store().removeNativePushToken(userId, token);

export function getVapidPublicKey() {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
}

function isWebPushConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim() &&
      process.env.VAPID_SUBJECT?.trim(),
  );
}

export function isPushConfigured() {
  return isWebPushConfigured() || isNativePushConfigured();
}

function shouldDropWebPushSubscription(error: unknown) {
  const statusCode = (error as { statusCode?: number })?.statusCode;
  return statusCode === 404 || statusCode === 410;
}

function configureWebPush() {
  if (!isWebPushConfigured()) return false;
  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT!,
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    return true;
  } catch {
    return false;
  }
}

export async function sendTestPushToUser(
  userId: string,
  prefs?: Partial<NotificationPrefs> | null,
) {
  const summary = await getAppNotifications(userId);
  const payload = withPushBranding({
    title: "Shanah City test alert",
    body: "Push notifications are working on this device.",
    url: "/profile",
    appBadgeCount: summary.total,
  });
  const scheduleEligibility = getScheduledPushEligibility(resolveNotificationPrefs(prefs));
  const webConfigured = configureWebPush();
  const nativeConfigured = isNativePushConfigured();
  if (!webConfigured && !nativeConfigured) {
    return {
      sent: 0,
      skipped: 0,
      configured: false,
      errors: ["Push is not configured."],
      scheduleEligibility,
    };
  }

  const subscriptions = webConfigured
    ? (await store().getPushSubscriptions()).filter((item) => item.userId === userId)
    : [];
  const nativeTokens = nativeConfigured
    ? (await store().getNativePushTokens()).filter((item) => item.userId === userId)
    : [];

  if (subscriptions.length === 0 && nativeTokens.length === 0) {
    return {
      sent: 0,
      skipped: 1,
      configured: true,
      errors: ["No registered devices found for this account."],
      scheduleEligibility,
    };
  }

  let sent = 0;
  let webSent = 0;
  let nativeSent = 0;
  const errors: string[] = [];

  for (const record of subscriptions) {
    try {
      await webpush.sendNotification(record.subscription, JSON.stringify(payload));
      sent += 1;
      webSent += 1;
    } catch (error) {
      if (shouldDropWebPushSubscription(error)) {
        await store().removePushSubscription(userId, record.endpoint);
      }
      errors.push(
        `web:${error instanceof Error ? error.message : "send failed"}`,
      );
    }
  }

  for (const record of nativeTokens) {
    try {
      await sendNativePush(record, {
        title: payload.title,
        body: payload.body,
        url: payload.url,
        icon: payload.icon,
        badgeCount: summary.total,
      });
      sent += 1;
      nativeSent += 1;
    } catch (error) {
      if (shouldDropNativeToken(error)) {
        await store().removeNativePushToken(userId, record.token);
      }
      errors.push(
        `${record.platform}:${error instanceof Error ? error.message : "send failed"}`,
      );
    }
  }

  return {
    sent,
    skipped: errors.length,
    webSent,
    nativeSent,
    errors,
    configured: true,
    scheduleEligibility,
  };
}

async function rememberFastingDevice(
  userId: string,
  scope: string,
  target: string,
  payload: { title: string; body: string; url: string },
) {
  if (!useDatabase()) return;
  const dedupeKey = fastingDeviceReceiptKey(scope, target);
  await prisma.pushInboxItem
    .create({
      data: {
        userId,
        dedupeKey,
        title: payload.title,
        body: payload.body,
        href: payload.url,
        readAt: new Date(),
      },
    })
    .catch((error: unknown) => {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return;
      console.error("[fasting-device] receipt failed", error);
    });
}

async function fastingDeviceWasDelivered(userId: string, scope: string, target: string) {
  if (!useDatabase()) return false;
  const existing = await prisma.pushInboxItem.findUnique({
    where: { userId_dedupeKey: { userId, dedupeKey: fastingDeviceReceiptKey(scope, target) } },
    select: { id: true },
  });
  return Boolean(existing);
}

async function dispatchPushToUsers(
  userIds: string[],
  payload: { title: string; body: string; url: string },
  passesPreference: (prefs: NotificationPrefs) => boolean,
  devotionDedupe = false,
  independentInbox = false,
  deviceScope?: string,
  options?: { recentDeviceWindowDays?: number; inboxDedupeKey?: string },
): Promise<PushDeliveryResult> {
  const webConfigured = configureWebPush();
  const nativeConfigured = isNativePushConfigured();
  if (!webConfigured && !nativeConfigured) {
    return emptyPushDeliveryResult(false);
  }

  const users = await getUsers();
  const subscriptions = webConfigured ? await store().getPushSubscriptions() : [];
  const nativeTokens = nativeConfigured ? await store().getNativePushTokens() : [];
  const result = emptyPushDeliveryResult(true);

  const uniqueUserIds = [...new Set(userIds)];
  const badgeCounts = new Map<string, number>();
  await Promise.all(
    uniqueUserIds.map(async (userId) => {
      try {
        const summary = await getAppNotifications(userId);
        badgeCounts.set(userId, summary.total);
      } catch {
        badgeCounts.set(userId, 0);
      }
    }),
  );

  for (const userId of uniqueUserIds) {
    const user = users.find((item) => item.id === userId);
    const prefs = resolveNotificationPrefs(user?.notificationPrefs);
    const badgeCount = Math.max(badgeCounts.get(userId) ?? 0, 1);
    const brandedPayload = withPushBranding({
      ...payload,
      appBadgeCount: badgeCount,
    });

    if (!passesPreference(prefs)) {
      result.skippedPrefUsers += 1;
      result.skipped += 1;
      continue;
    }

    const userSubs = subscriptions.filter((item) => item.userId === userId);
    const userTokens = nativeTokens.filter((item) => item.userId === userId);
    const recentWindow = options?.recentDeviceWindowDays;
    const deliverySubs = recentWindow ? selectCurrentDeviceRegistrations(userSubs, recentWindow, new Date()) : userSubs;
    const deliveryTokens = recentWindow ? selectCurrentDeviceRegistrations(userTokens, recentWindow, new Date()) : userTokens;
    if (userSubs.length === 0 && userTokens.length === 0) {
      result.skippedNoDeviceUsers += 1;
      result.skipped += 1;
      continue;
    }

    result.eligibleUsers += 1;
    const requireNative = independentInbox && userTokens.length > 0;
    if (requireNative) result.nativeEligibleUsers += 1;
    if (independentInbox) {
      try {
        await recordPushInboxItem(userId, payload, options?.inboxDedupeKey);
        result.inboxRecorded += 1;
      } catch (error) {
        console.error("[push-inbox] record failed", error);
      }
    }
    const devotionId = devotionDedupe ? devotionIdFromReadyUrl(payload.url) : null;
    const dedupeKey = devotionId
      ? devotionReadyDedupeKey(devotionId)
      : legacyDevotionDeliveryKey(payload.url);
    let claimed = false;
    if (devotionDedupe && useDatabase()) {
      const priorClaim = await prisma.pushInboxItem.findFirst({
        where: {
          userId,
          dedupeKey: { in: [dedupeKey, legacyDevotionDeliveryKey(payload.url)] },
        },
        select: { id: true },
      });
      if (priorClaim) {
        result.deliveredUsers += 1;
        continue;
      }
      // One claim per member, devotion, and type. A later cron run cannot send again.
      const claim = await prisma.pushInboxItem.createMany({
        data: [{ userId, dedupeKey, title: payload.title, body: payload.body, href: payload.url, readAt: new Date() }],
        skipDuplicates: true,
      });
      claimed = claim.count === 1;
      if (!claimed) {
        result.deliveredUsers += 1;
        continue;
      }
    }
    let userDelivered = false;
    let userFailed = false;
    let sawPriorDelivery = false;

    for (const record of (devotionDedupe && deliveryTokens.length ? [] : deliverySubs)) {
      if (deviceScope && (await fastingDeviceWasDelivered(userId, deviceScope, record.endpoint))) {
        sawPriorDelivery = true;
        continue;
      }
      try {
        await webpush.sendNotification(
          record.subscription,
          JSON.stringify(brandedPayload),
        );
        result.sent += 1;
        result.webSent += 1;
        if (!requireNative) userDelivered = true;
        if (deviceScope) await rememberFastingDevice(userId, deviceScope, record.endpoint, payload);
      } catch (error) {
        userFailed = true;
        if (shouldDropWebPushSubscription(error)) {
          await store().removePushSubscription(userId, record.endpoint);
        }
        result.skipped += 1;
        result.errors.push(
          `web:${error instanceof Error ? error.message : "send failed"}`,
        );
      }
    }

    for (const record of deliveryTokens) {
      if (deviceScope && (await fastingDeviceWasDelivered(userId, deviceScope, record.token))) {
        sawPriorDelivery = true;
        result.priorNativeDeliveries += 1;
        continue;
      }
      try {
        await sendNativePush(record, {
          title: brandedPayload.title,
          body: brandedPayload.body,
          url: brandedPayload.url,
          icon: brandedPayload.icon,
          badgeCount,
        });
        result.sent += 1;
        result.nativeSent += 1;
        userDelivered = true;
        if (deviceScope) await rememberFastingDevice(userId, deviceScope, record.token, payload);
      } catch (error) {
        userFailed = true;
        if (shouldDropNativeToken(error)) {
          await store().removeNativePushToken(userId, record.token);
        }
        result.skipped += 1;
        result.errors.push(
          `${record.platform}:${error instanceof Error ? error.message : "send failed"}`,
        );
      }
    }

    if (devotionDedupe && !userDelivered && userTokens.length) {
      for (const record of userSubs) {
        try {
          await webpush.sendNotification(record.subscription, JSON.stringify(brandedPayload));
          result.sent += 1;
          result.webSent += 1;
          userDelivered = true;
        } catch (error) {
          userFailed = true;
          if (shouldDropWebPushSubscription(error)) await store().removePushSubscription(userId, record.endpoint);
          result.skipped += 1;
        }
      }
    }
    if (claimed && !userDelivered) {
      await prisma.pushInboxItem.deleteMany({ where: { userId, dedupeKey } });
    }
    if (userDelivered || sawPriorDelivery) {
      // The devotion feed item is the in-app notice. A second inbox row shows up as a bell.
      if (!independentInbox && !devotionDedupe) {
        try { await recordPushInboxItem(userId, payload, options?.inboxDedupeKey); } catch (error) { console.error("[push-inbox] record failed", error); }
      }
      result.deliveredUsers += 1;
      if (deviceScope && userFailed) result.failedUsers += 1;
    } else if (userFailed) {
      result.failedUsers += 1;
    }
  }

  result.errors = result.errors.slice(0, 3);
  return result;
}

export async function sendPushToUsers(
  userIds: string[],
  payload: { title: string; body: string; url: string },
  preferenceKey: NotificationTopic,
  options?: { inboxDedupeKey?: string },
) {
  return dispatchPushToUsers(userIds, payload, (prefs) =>
    preferenceMatchesTopic(prefs, preferenceKey),
  false, false, undefined, options);
}

export async function sendPushToUsersWithAnyPreference(
  userIds: string[],
  payload: { title: string; body: string; url: string },
  preferenceKeys: NotificationTopic[],
  deviceScope?: string,
) {
  return dispatchPushToUsers(userIds, payload, (prefs) =>
    preferenceMatchesAnyTopic(prefs, preferenceKeys), false, false, deviceScope,
  );
}

export async function sendPushToUsersWithPushEnabled(
  userIds: string[],
  payload: { title: string; body: string; url: string },
  options?: { recentDeviceWindowDays?: number; inboxDedupeKey?: string },
) {
  return dispatchPushToUsers(userIds, payload, (prefs) => preferenceMatchesPushEnabled(prefs), false, false, undefined, options);
}

export async function notifyNewDevotion(input: {
  title: string;
  devotionId?: string;
}) {
  const users = await getUsers();
  const userIds = users.map((user) => user.id);

  const url = input.devotionId
    ? `/devotions/${encodeURIComponent(input.devotionId)}`
    : "/devotions";

  return dispatchPushToUsers(
    userIds,
    {
      title: "New devotion ready",
      body: input.title,
      url,
    },
    (prefs) => preferenceMatchesAnyTopic(prefs, ["devotions", "announcements", "worship"]),
    Boolean(input.devotionId),
  );
}

/** Same recipient rule as daily devotion and Shift Your Morning, with inbox tracked apart from the phone push. */
export async function notifyFastingPrayer(
  payload: { title: string; body: string; url: string },
  userIds?: string[],
  deviceScope?: string,
) {
  const ids = userIds ?? (await getUsers()).map((user) => user.id);
  return dispatchPushToUsers(
    ids,
    payload,
    (prefs) => preferenceMatchesAnyTopic(prefs, ["devotions", "announcements", "worship"]),
    false,
    true,
    deviceScope,
  );
}

export async function notifyNewMessage(input: {
  recipientId: string;
  senderName: string;
  preview: string;
  threadId: string;
}) {
  return sendPushToUsers(
    [input.recipientId],
    {
      title: `Message from ${input.senderName}`,
      body: input.preview,
      url: `/messages?thread=${encodeURIComponent(input.threadId)}`,
    },
    "messages",
  );
}

export async function notifyGroupChatMessage(input: {
  groupId: string;
  groupName: string;
  senderId: string;
  senderName: string;
  preview: string;
}) {
  const { resolveGroupChatNotificationRecipientIds } = await import(
    "@/lib/group-chat-notifications-server"
  );
  const userIds = await resolveGroupChatNotificationRecipientIds(input.groupId, input.senderId);
  if (userIds.length === 0) {
    return emptyPushDeliveryResult(isPushConfigured());
  }

  const payload = {
    title: input.groupName,
    body: `${input.senderName}: ${input.preview}`,
    url: `/groups/${encodeURIComponent(input.groupId)}?chat=1`,
  };

  if (input.groupId === getConfiguredWorshipGroupId()) {
    return sendPushToUsersWithPushEnabled(userIds, payload);
  }

  return sendPushToUsers(userIds, payload, "groupChat");
}

export async function sendPushToGroupMembers(
  groupId: string,
  payload: { title: string; body: string; url: string },
  preferenceKey: NotificationTopic,
  excludeUserId?: string,
) {
  const groups = await getGroups();
  const group = groups.find((entry) => entry.id === groupId);
  if (!group) {
    return emptyPushDeliveryResult(isPushConfigured());
  }

  let userIds: string[];
  if (preferenceKey === "groupChat") {
    const { resolveGroupChatNotificationRecipientIds } = await import(
      "@/lib/group-chat-notifications-server"
    );
    userIds = await resolveGroupChatNotificationRecipientIds(groupId, excludeUserId ?? "");
  } else {
    userIds = group.memberIds.filter((memberId) => memberId !== excludeUserId);
  }

  return sendPushToUsers(userIds, payload, preferenceKey);
}

export async function sendPushToAllMembers(
  payload: { title: string; body: string; url: string },
  preferenceKey: NotificationTopic,
  excludeUserId?: string,
) {
  const users = await getUsers();
  const userIds = users
    .filter((user) => user.id !== excludeUserId)
    .map((user) => user.id);

  return sendPushToUsers(userIds, payload, preferenceKey);
}

export async function notifyPollCreated(input: {
  authorId?: string;
  authorName: string;
  question: string;
  targetGroupId?: string;
  targetGroupName?: string;
}) {
  const title = input.targetGroupName
    ? `${input.targetGroupName} poll`
    : "Church poll";
  const payload = {
    title,
    body: `${input.authorName}: ${input.question.slice(0, 120)}`,
    url: input.targetGroupId
      ? `/groups/${encodeURIComponent(input.targetGroupId)}?chat=1`
      : "/community",
  };

  if (input.targetGroupId) {
    return sendPushToGroupMembers(
      input.targetGroupId,
      payload,
      "groupChat",
      input.authorId,
    );
  }

  return sendPushToAllMembers(payload, "announcements", input.authorId);
}

export async function notifyCommunityPost(input: {
  authorId?: string;
  authorName: string;
  content: string;
  type: "prayer" | "praise" | "general" | "announcement";
  targetGroupId?: string;
  targetGroupName?: string;
}) {
  const titles = {
    prayer: "New prayer on the wall",
    praise: "New praise shared",
    general: "New community update",
    announcement: input.targetGroupName
      ? `${input.targetGroupName} announcement`
      : "Church announcement",
  };

  const groupPrayerUrl = input.targetGroupId
    ? `/groups/${encodeURIComponent(input.targetGroupId)}?prayer=1`
    : "/community";

  const payload = {
    title: titles[input.type],
    body: `${input.authorName}: ${input.content.slice(0, 120)}`,
    url: input.targetGroupId ? groupPrayerUrl : "/community",
  };

  if (input.targetGroupId && (input.type === "announcement" || input.type === "prayer" || input.type === "praise")) {
    return sendPushToGroupMembers(
      input.targetGroupId,
      payload,
      input.type === "announcement" ? "groupChat" : "announcements",
      input.authorId,
    );
  }

  return sendPushToAllMembers(payload, "announcements", input.authorId);
}

export async function notifyCommunityStory(input: {
  authorId: string;
  authorName: string;
  caption?: string;
  recipientIds: string[];
}) {
  const unique = [...new Set(input.recipientIds.filter((id) => id !== input.authorId))];
  if (unique.length === 0) {
    return emptyPushDeliveryResult(isPushConfigured());
  }

  const preview = input.caption?.trim() || "Tap to see their moment.";
  const payload = {
    title: `${input.authorName} shared a moment`,
    body: preview.slice(0, 120),
    url: "/community",
  };

  return sendPushToUsers(unique, payload, "announcements");
}

export async function notifyNewMediaClip(input: {
  authorId?: string;
  title: string;
  clipId: string;
}) {
  return sendPushToAllMembers(
    {
      title: "New short video",
      body: input.title,
      url: mediaClipPageHref(input.clipId),
    },
    "announcements",
    input.authorId,
  );
}

export async function notifyWorshipPlanPublished(input: {
  teamUserIds: string[];
  title: string;
  serviceDate: string;
  serviceTime: string;
}) {
  return sendPushToUsers(
    input.teamUserIds,
    {
      title: "New worship plan published",
      body: input.title,
      url: worshipMemberServicePath({
        serviceDate: input.serviceDate,
        serviceTime: input.serviceTime,
      }),
    },
    "worship",
  );
}

export async function notifyWorshipRehearsalReminder(plan: {
  team: { userId: string }[];
  serviceDate: string;
  serviceTime: string;
  rehearsalDate?: string | null;
  rehearsalTime?: string | null;
  title?: string | null;
}) {
  const body = plan.rehearsalDate
    ? `Rehearsal ${rehearsalDateTimeLabel(plan.rehearsalDate, plan.rehearsalTime)} for ${serviceDateTimeLabel(plan.serviceDate, plan.serviceTime)}`
    : serviceDateTimeLabel(plan.serviceDate, plan.serviceTime);

  return sendPushToUsers(
    plan.team.map((member) => member.userId),
    {
      title: "Worship rehearsal reminder",
      body,
      url: worshipMemberServicePath({
        serviceDate: plan.serviceDate,
        serviceTime: plan.serviceTime,
      }),
    },
    "worship",
  );
}

export async function notifyWorshipUploadDutyReminder(input: {
  userId: string;
  serviceDate: string;
  serviceTime: string;
  title: string;
}) {
  return sendPushToUsers(
    [input.userId],
    {
      title: "Your turn to upload songs",
      body: `Add songs and YouTube links for ${input.title} before rehearsal.`,
      url: `/worship?date=${encodeURIComponent(input.serviceDate)}&time=${encodeURIComponent(input.serviceTime)}`,
    },
    "worship",
  );
}

export async function notifyMinistryTrainingRequired(input: {
  userId: string;
  groupId: string;
  groupName: string;
  packTitle?: string;
}) {
  const trainingUrl = `/groups/${encodeURIComponent(input.groupId)}?training=1`;
  return sendPushToUsers(
    [input.userId],
    {
      title: "Before You Serve training",
      body: `Your leader assigned training for ${input.groupName}. Tap to start the quiz.`,
      url: trainingUrl,
    },
    "announcements",
  );
}

export async function notifyPrayerSchedulePublished(input: {
  groupId: string;
  slotType: ScheduleSlotType;
  body: string;
}) {
  const meta = SCHEDULE_SLOT_META[input.slotType];
  return sendPushToGroupMembers(
    input.groupId,
    {
      title: meta.publishedTitle,
      body: input.body,
      url: meta.memberUrl,
    },
    meta.pushPreference,
  );
}

export async function notifyPrayerLeaderAssignments(input: {
  userId: string;
  slotType: ScheduleSlotType;
  datesSummary: string;
  nextDateLabel: string;
}) {
  const meta = SCHEDULE_SLOT_META[input.slotType];
  return sendPushToUsers(
    [input.userId],
    {
      title: meta.assignedTitle,
      body: input.nextDateLabel
        ? `You're scheduled on ${input.datesSummary}. Next up: ${input.nextDateLabel}.`
        : `You're scheduled on ${input.datesSummary}.`,
      url: meta.memberUrl,
    },
    meta.pushPreference,
  );
}

export async function notifyWorshipRotationSchedulePublished(input: {
  groupId: string;
  body: string;
}) {
  return sendPushToGroupMembers(
    input.groupId,
    {
      title: "Worship leader schedule published",
      body: input.body,
      url: "/worship?tab=schedule",
    },
    "worship",
  );
}

export async function notifyWorshipRotationLeaderAssignments(input: {
  userId: string;
  datesSummary: string;
  nextDateLabel: string;
}) {
  return sendPushToUsers(
    [input.userId],
    {
      title: "Your worship leader dates",
      body: input.nextDateLabel
        ? `You're scheduled to lead on ${input.datesSummary}. Next up: ${input.nextDateLabel}.`
        : `You're scheduled to lead on ${input.datesSummary}.`,
      url: "/worship?tab=schedule",
    },
    "worship",
  );
}

export async function notifyChurchEvent(input: {
  title: string;
  authorId: string;
  eventId: string;
  groupId?: string | null;
  groupName?: string;
}) {
  const payload = {
    title: input.groupId ? input.groupName ?? "Group event" : "Church event",
    body: input.title,
    url: `/calendar?event=${encodeURIComponent(input.eventId)}`,
  };

  if (input.groupId) {
    return sendPushToGroupMembers(input.groupId, payload, "groupChat", input.authorId);
  }

  return sendPushToAllMembers(payload, "announcements", input.authorId);
}

export async function notifyGroupRosterPublished(input: {
  groupId: string;
  groupName: string;
  serviceLabel: string;
  actorId: string;
}) {
  return sendPushToGroupMembers(
    input.groupId,
    {
      title: input.groupName,
      body: `Service roster published for ${input.serviceLabel}.`,
      url: `/groups/${encodeURIComponent(input.groupId)}?manage=1`,
    },
    "groupChat",
    input.actorId,
  );
}

export async function notifyChurchAnnouncement(input: {
  authorId?: string;
  authorName: string;
  content: string;
  campusId?: string;
}) {
  return notifyCommunityPost({
    authorId: input.authorId,
    authorName: input.authorName,
    content: input.content,
    type: "announcement",
  });
}

export async function notifyScheduledMeeting(input: {
  deviceScope?: string;
  id: string;
  title: string;
  schedule: string;
  platform?: string;
}) {
  const joinLabel = input.platform === "teams" ? "Teams" : "Zoom";
  const url = isTrackedJoinMeeting(input.id)
    ? `/api/meetings/join?meetingId=${encodeURIComponent(input.id)}&source=push`
    : "/meetings";
  const payload = {
    title: input.title.toUpperCase(),
    body: `${input.schedule}. Tap to join on ${joinLabel}.`,
    url,
  };
  const users = await getUsers();
  const userIds = users.map((user) => user.id);

  if (isAutomatedReminderMeeting(input.id)) {
    return sendPushToUsersWithAnyPreference(userIds, payload, [
      "devotions",
      "announcements",
      "worship",
    ], input.deviceScope);
  }

  const groupId = MANUAL_PUSH_MEETING_GROUP_IDS[input.id];
  if (groupId) {
    return sendPushToGroupMembers(groupId, payload, "worship");
  }

  return sendPushToUsers(userIds, payload, "worship");
}

export async function notifyLiveStreamNow(input: {
  authorId?: string;
  title: string;
  body?: string;
}) {
  const title = input.title.trim() || "Shanah City is live";
  const body = input.body?.trim() || "Tap to watch the livestream in the app.";

  return sendPushToAllMembers(
    {
      title: title.toLowerCase().includes("live") ? title : `Live now: ${title}`,
      body,
      url: "/live",
    },
    "announcements",
    input.authorId,
  );
}

function eventRsvpDeadlineLabel(deadline?: string | null) {
  if (!deadline) return null;
  return new Date(deadline).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export async function notifyEventRsvpRequest(input: {
  eventId: string;
  title: string;
  authorId?: string;
  targetGroupId?: string | null;
  isReminder?: boolean;
  deadline?: string | null;
}) {
  const deadlineLabel = eventRsvpDeadlineLabel(input.deadline);
  const title = input.isReminder ? `RSVP reminder: ${input.title}` : `RSVP: ${input.title}`;
  const body = deadlineLabel
    ? `Let us know if you're coming by ${deadlineLabel}.`
    : "Tap to respond in the calendar.";
  const payload = {
    title,
    body,
    url: `/calendar?event=${encodeURIComponent(input.eventId)}`,
  };

  if (input.targetGroupId) {
    return sendPushToGroupMembers(
      input.targetGroupId,
      payload,
      "groupChat",
      input.authorId,
    );
  }

  return sendPushToAllMembers(payload, "announcements", input.authorId);
}
