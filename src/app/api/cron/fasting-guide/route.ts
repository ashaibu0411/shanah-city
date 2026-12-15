import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUsers } from "@/lib/auth-server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { prisma } from "@/lib/db";
import { fastingGuideDay, fastingGuideNotifySlotDue, fastingGuideSlotYieldsToUpperRoom } from "@/lib/fasting-guide-2026";
import { fastingGuidePushPayload } from "@/lib/fasting-guide-notify-payload";
import { isFastingGuideReminderEnabled } from "@/lib/fasting-guide-reminder-config-server";
import { FASTING_PRAYING_2027_PROGRAM_ID } from "@/lib/prayer-fasting-programs";
import { programNotificationsAllowed } from "@/lib/prayer-fasting-program-server";
import {
  isAndroidNativePushConfigured,
  isIosNativePushConfigured,
} from "@/lib/native-push-server";
import {
  fastingDeviceDeliveryComplete,
  notifyFastingPrayer,
  type PushDeliveryResult,
} from "@/lib/push-server";

export const maxDuration = 60;

function deliveryReport(result: PushDeliveryResult) {
  return {
    sent: result.sent,
    nativeSent: result.nativeSent,
    webSent: result.webSent,
    inboxRecorded: result.inboxRecorded,
    nativeEligibleUsers: result.nativeEligibleUsers,
    deliveredUsers: result.deliveredUsers,
    failedUsers: result.failedUsers,
    eligibleUsers: result.eligibleUsers,
    skippedNoDeviceUsers: result.skippedNoDeviceUsers,
    skipped: result.skipped,
    configured: result.configured,
    errors: result.errors,
    androidConfigured: isAndroidNativePushConfigured(),
    iosConfigured: isIosNativePushConfigured(),
  };
}

async function sendAdministratorDeviceTest(userId: string) {
  const user = (await getUsers()).find((item) => item.id === userId);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json(
      { error: "Device test is limited to one administrator account." },
      { status: 403 },
    );
  }
  if (!(await programNotificationsAllowed(FASTING_PRAYING_2027_PROGRAM_ID))) {
    return NextResponse.json({ skipped: true, reason: "program_archived", test: true });
  }

  const day = fastingGuideDay() ?? 1;
  const payload = fastingGuidePushPayload(day, "prayer_morning");
  const result = await notifyFastingPrayer(
    {
      ...payload,
      title: "Morning Prayer",
      body: `${payload.body} This is a single-device delivery check.`,
    },
    [user.id],
  );

  return NextResponse.json({
    test: true,
    audience: "administrator",
    day,
    url: payload.url,
    ...deliveryReport(result),
  });
}

async function run() {
  if (!(await programNotificationsAllowed(FASTING_PRAYING_2027_PROGRAM_ID))) {
    return NextResponse.json({ skipped: true, reason: "program_archived" });
  }
  const slot = fastingGuideNotifySlotDue();
  if (!slot) {
    return NextResponse.json({ skipped: true, reason: "outside_daily_denver_window" });
  }
  if (fastingGuideSlotYieldsToUpperRoom(slot)) {
    return NextResponse.json({ skipped: true, reason: "upper_room_prayer_chain", ...slot });
  }

  if (!(await isFastingGuideReminderEnabled(slot.kind))) {
    return NextResponse.json({ skipped: true, reason: "reminder_paused", ...slot });
  }

  try {
    await prisma.fastingGuideNotification.create({
      data: { day: slot.day, kind: slot.kind },
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ skipped: true, reason: "already_claimed", ...slot });
    }
    throw error;
  }

  const payload = fastingGuidePushPayload(slot.day, slot.kind);

  try {
    const result = await notifyFastingPrayer(payload, undefined, `${slot.day}:${slot.kind}`);
    const report = deliveryReport(result);
    if (!fastingDeviceDeliveryComplete(result)) {
      await prisma.fastingGuideNotification.delete({
        where: { day_kind: { day: slot.day, kind: slot.kind } },
      });
      return NextResponse.json({
        ...slot,
        ...report,
        retry: true,
        reason: "device_delivery_not_complete",
      });
    }
    await prisma.fastingGuideNotification.update({
      where: { day_kind: { day: slot.day, kind: slot.kind } },
      data: {
        deliveredAt: new Date(),
        sentCount: result.sent,
        nativeSent: result.nativeSent,
        inboxCount: result.inboxRecorded,
      },
    });
    return NextResponse.json({
      ...slot,
      ...report,
    });
  } catch (error) {
    await prisma.fastingGuideNotification
      .delete({ where: { day_kind: { day: slot.day, kind: slot.kind } } })
      .catch(() => undefined);
    throw error;
  }
}

export async function GET(request: Request) {
  const authError = authorizeCronRequest(request);
  if (authError) return authError;
  return run();
}

export async function POST(request: Request) {
  const authError = authorizeCronRequest(request);
  if (authError) return authError;
  const testUserId = new URL(request.url).searchParams.get("deviceTestUserId")?.trim();
  if (testUserId) return sendAdministratorDeviceTest(testUserId);
  return run();
}
