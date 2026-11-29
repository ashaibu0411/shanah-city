import { prisma } from "@/lib/db";
import { getEffectiveLiveStreamSchedules } from "@/lib/live-schedule-server";
import { isPushConfigured, sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { useDatabase } from "@/lib/use-database";

const MINUTE_MS = 60_000;

export async function processLiveStreamReminders(now = new Date()) {
  if (!useDatabase() || !isPushConfigured()) return { sent: 0 };
  const time = now.getTime();
  const cutoff = new Date(time - 15 * MINUTE_MS);
  const due = (await getEffectiveLiveStreamSchedules()).filter(({ startsAt }) => {
    const start = Date.parse(startsAt);
    return start >= cutoff.getTime() && start <= time + 5 * MINUTE_MS;
  });

  // Resolve current schedules at dispatch so rescheduled events follow their new
  // time and canceled or overridden events do not send.
  let sent = 0;
  for (const schedule of due) {
    const pending = await prisma.liveStreamReminder.findMany({
      where: { scheduleId: schedule.id, claimedAt: null },
      select: { userId: true },
    });
    for (const { userId } of pending) {
      const where = { userId, scheduleId: schedule.id };
      const claim = await prisma.liveStreamReminder.updateMany({
        where: { ...where, claimedAt: null },
        data: { claimedAt: now },
      });
      if (!claim.count) continue;

      const result = await sendPushToUsersWithPushEnabled([userId], {
        title: schedule.title,
        body: Date.parse(schedule.startsAt) > time
          ? "Your livestream starts soon. Tap to watch."
          : "Your livestream is scheduled to be on now. Tap to watch.",
        url: "/live?tab=live",
      });
      sent += result.sent;
      if (result.sent === 0 && (!result.configured || result.failedUsers > 0)) {
        await prisma.liveStreamReminder.updateMany({
          where: { ...where, claimedAt: now },
          data: { claimedAt: null },
        });
      }
    }
  }
  return { sent };
}
