import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron-auth";
import { prisma } from "@/lib/db";
import { fastingGuideNotifySlotDue } from "@/lib/fasting-guide-2026";
import { fastingGuidePushPayload } from "@/lib/fasting-guide-notify-payload";
import { isFastingGuideReminderEnabled } from "@/lib/fasting-guide-reminder-config-server";
import { sendPushToAllMembers, shouldMarkScheduledPushComplete } from "@/lib/push-server";

async function run() {
  const slot = fastingGuideNotifySlotDue();
  if (!slot) {
    return NextResponse.json({ skipped: true, reason: "outside_daily_denver_window" });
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
    const result = await sendPushToAllMembers(payload, "devotions");
    if (!shouldMarkScheduledPushComplete(result)) {
      await prisma.fastingGuideNotification.delete({
        where: { day_kind: { day: slot.day, kind: slot.kind } },
      });
      return NextResponse.json({
        ...slot,
        sent: result.sent,
        configured: result.configured,
        retry: true,
        reason: "delivery_not_complete",
      });
    }
    await prisma.fastingGuideNotification.update({
      where: { day_kind: { day: slot.day, kind: slot.kind } },
      data: { deliveredAt: new Date(), sentCount: result.sent },
    });
    return NextResponse.json({
      ...slot,
      sent: result.sent,
      skipped: result.skipped,
      configured: result.configured,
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
  return run();
}