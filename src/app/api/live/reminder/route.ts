import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { prisma } from "@/lib/db";
import { getUpcomingLiveStreamSchedules } from "@/lib/live-schedule-server";
import { getNativePushTokens, getPushSubscriptions, isPushConfigured } from "@/lib/push-server";
import { useDatabase } from "@/lib/use-database";

async function handle(request: Request) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const scheduleId = new URL(request.url).searchParams.get("scheduleId");
  if (!scheduleId || scheduleId.length > 120) {
    return NextResponse.json({ error: "Invalid livestream." }, { status: 400 });
  }
  if (!useDatabase()) {
    return NextResponse.json({ error: "Livestream reminders are unavailable." }, { status: 503 });
  }

  const key = { userId: user.id, scheduleId };
  if (request.method === "DELETE") {
    const canceled = await prisma.liveStreamReminder.deleteMany({ where: { ...key, claimedAt: null } });
    if (!canceled.count && await prisma.liveStreamReminder.findUnique({ where: { userId_scheduleId: key } })) {
      return NextResponse.json({ error: "This reminder is already being delivered." }, { status: 409 });
    }
    return NextResponse.json({ saved: false });
  }

  if (request.method === "PUT") {
    const schedule = (await getUpcomingLiveStreamSchedules()).find((item) => item.id === scheduleId);
    if (!schedule) {
      return NextResponse.json({ error: "This livestream is no longer upcoming." }, { status: 409 });
    }
    await prisma.liveStreamReminder.createMany({
      data: [{ ...key, startsAt: new Date(schedule.startsAt) }],
      skipDuplicates: true,
    });
    return NextResponse.json({ saved: true });
  }

  const [reminder, web, native] = await Promise.all([
    prisma.liveStreamReminder.findUnique({ where: { userId_scheduleId: key } }),
    getPushSubscriptions(),
    getNativePushTokens(),
  ]);
  const hasDevice = web.some((item) => item.userId === user.id) || native.some((item) => item.userId === user.id);
  const pushReady = isPushConfigured() && user.notificationPrefs?.pushEnabled !== false && hasDevice;
  return NextResponse.json({ saved: Boolean(reminder), pushReady });
}

export { handle as GET, handle as PUT, handle as DELETE };
