import { prisma } from "@/lib/db";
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

export async function notifyLinkedPartner(input: {
  partnerId: string;
  payload: PartnerPayload;
  dedupeKey: string;
}) {
  const partnerId = input.partnerId.trim();
  if (!partnerId) return { status: "skipped" as const, result: null };

  const claimed = await claimPartnerNotification(partnerId, input.dedupeKey, input.payload);
  if (!claimed) return { status: "duplicate" as const, result: null };

  try {
    const result = await sendPushToUsersWithPushEnabled([partnerId], input.payload, {
      inboxDedupeKey: input.dedupeKey,
    });
    const failedDelivery =
      result.configured && result.eligibleUsers > 0 && result.sent === 0 && result.deliveredUsers === 0;
    if (failedDelivery) {
      await releasePartnerNotification(partnerId, input.dedupeKey);
      console.error("[couples-notify] delivery failed", {
        dedupeKey: input.dedupeKey,
        failedUsers: result.failedUsers,
      });
      return { status: "failed" as const, result };
    }
    console.info("[couples-notify]", {
      dedupeKey: input.dedupeKey,
      configured: result.configured,
      sent: result.sent,
      skippedPrefUsers: result.skippedPrefUsers,
      skippedNoDeviceUsers: result.skippedNoDeviceUsers,
    });
    return { status: "sent" as const, result };
  } catch (error) {
    await releasePartnerNotification(partnerId, input.dedupeKey);
    console.error("[couples-notify] send failed", error instanceof Error ? error.message : "failed");
    return { status: "failed" as const, result: null };
  }
}
