import { prisma } from "@/lib/db";
import type { ResendTrackedResult } from "@/lib/email-server";
import { getFormNotificationRule } from "@/lib/form-notification-rules-server";
import { resolveFormNotificationRecipientUserIds } from "@/lib/form-notification-recipients-server";
import type { FormNotificationType } from "@/lib/form-notification-types";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { sendPushToUsersWithPushEnabled } from "@/lib/push-server";
import { site } from "@/lib/site";

function deliveryId() {
  return `fnd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

export type FormNotificationDispatchInput = {
  formType: FormNotificationType;
  submissionId: string;
  deepLinkPath: string;
  pushTitle: string;
  pushBody: string;
  sendAdminEmail: (adminTo: string) => Promise<ResendTrackedResult>;
  sendSubmitterAck?: () => Promise<ResendTrackedResult>;
};

function shouldForceChannel(
  channel: string,
  options?: FormNotificationDispatchOptions,
) {
  if (options?.force === true) return true;
  if (!options?.forceChannels?.size) return false;
  return options.forceChannels.has(channel);
}

export type FormNotificationDispatchOptions = {
  /** Re-sends every channel (discouraged; prefer forceChannels). */
  force?: boolean;
  /** Re-send only these channels, e.g. admin_email after a fix. */
  forceChannels?: Set<string>;
};

async function claimDelivery(input: {
  formType: string;
  submissionId: string;
  channel: string;
  recipientKey: string;
  force: boolean;
}) {
  const idempotencyKey = `${input.formType}:${input.submissionId}:${input.channel}:${input.recipientKey}`;
  const existing = await prisma.formNotificationDelivery.findUnique({
    where: { idempotencyKey },
  });

  if (existing?.status === "sent" && !input.force) {
    return { idempotencyKey, skip: true as const };
  }
  if (existing?.status === "pending" && !input.force) {
    return { idempotencyKey, skip: true as const };
  }

  if (input.force) {
    await prisma.formNotificationDelivery.deleteMany({ where: { idempotencyKey } });
  } else if (existing && existing.status === "failed") {
    await prisma.formNotificationDelivery.update({
      where: { idempotencyKey },
      data: { status: "pending", errorMessage: null },
    });
    return { idempotencyKey, skip: false as const };
  }

  try {
    await prisma.formNotificationDelivery.create({
      data: {
        id: deliveryId(),
        formType: input.formType,
        submissionId: input.submissionId,
        channel: input.channel,
        recipientKey: input.recipientKey,
        idempotencyKey,
        status: "pending",
      },
    });
    return { idempotencyKey, skip: false as const };
  } catch {
    const raced = await prisma.formNotificationDelivery.findUnique({
      where: { idempotencyKey },
    });
    if (!raced || (raced.status === "sent" && !input.force)) {
      return { idempotencyKey, skip: true as const };
    }
    if (raced.status === "pending") {
      return { idempotencyKey, skip: true as const };
    }
    if (input.force || raced.status === "failed") {
      await prisma.formNotificationDelivery.update({
        where: { idempotencyKey },
        data: { status: "pending", errorMessage: null },
      });
      return { idempotencyKey, skip: false as const };
    }
    return { idempotencyKey, skip: true as const };
  }
}

async function finishDelivery(
  idempotencyKey: string,
  status: "sent" | "failed" | "skipped",
  providerId?: string | null,
  errorMessage?: string | null,
) {
  await prisma.formNotificationDelivery.updateMany({
    where: { idempotencyKey },
    data: { status, providerId: providerId ?? null, errorMessage: errorMessage ?? null },
  });
}

function emailStatusFromResult(result: { sent: boolean; reason?: string }) {
  if (result.sent) return "sent";
  return result.reason === "not_configured" ? "not_configured" : "send_failed";
}

export async function dispatchFormSubmissionNotifications(
  input: FormNotificationDispatchInput,
  options?: FormNotificationDispatchOptions,
) {
  const rule = await getFormNotificationRule(input.formType);
  const recipientUserIds = await resolveFormNotificationRecipientUserIds(rule);
  const deepLink = input.deepLinkPath.startsWith("http")
    ? input.deepLinkPath
    : `${appBaseUrl()}${input.deepLinkPath}`;

  let adminEmailStatus: string | null = null;
  let ackEmailStatus: string | null = null;
  let adminEmailId: string | null = null;
  let ackEmailId: string | null = null;

  const adminEmails = [
    site.email,
    ...rule.extraAdminEmails.filter(
      (email) => email.toLowerCase() !== site.email.toLowerCase(),
    ),
  ];

  if (rule.emailEnabled) {
    for (const adminTo of adminEmails) {
      const claim = await claimDelivery({
        formType: input.formType,
        submissionId: input.submissionId,
        channel: "admin_email",
        recipientKey: adminTo.toLowerCase(),
        force: shouldForceChannel("admin_email", options),
      });
      if (claim.skip) continue;

      const result = await input.sendAdminEmail(adminTo);
      if (adminTo === site.email || !adminEmailStatus) {
        adminEmailStatus = emailStatusFromResult(result);
        adminEmailId = result.sent ? result.id ?? null : null;
      }
      await finishDelivery(
        claim.idempotencyKey,
        result.sent ? "sent" : "failed",
        result.sent ? result.id : null,
        result.sent ? null : ("detail" in result ? result.detail : null) ?? result.reason,
      );
    }
  }

  if (rule.submitterAckEnabled && input.sendSubmitterAck) {
    const claim = await claimDelivery({
      formType: input.formType,
      submissionId: input.submissionId,
      channel: "submitter_ack",
      recipientKey: "submitter",
      force: shouldForceChannel("submitter_ack", options),
    });
    if (!claim.skip) {
      const ack = await input.sendSubmitterAck();
      ackEmailStatus = emailStatusFromResult(ack);
      ackEmailId = ack.sent ? ack.id ?? null : null;
      await finishDelivery(
        claim.idempotencyKey,
        ack.sent ? "sent" : "failed",
        ack.sent ? ack.id : null,
        ack.sent ? null : ("detail" in ack ? ack.detail : null) ?? ack.reason,
      );
    }
  }

  const pushPayload = {
    title: input.pushTitle,
    body: input.pushBody,
    url: input.deepLinkPath.startsWith("http") ? input.deepLinkPath : input.deepLinkPath,
  };

  if (rule.inboxEnabled && recipientUserIds.length) {
    await Promise.all(
      recipientUserIds.map(async (userId) => {
        const claim = await claimDelivery({
          formType: input.formType,
          submissionId: input.submissionId,
          channel: "inbox",
          recipientKey: userId,
          force: shouldForceChannel("inbox", options),
        });
        if (claim.skip) return;
        try {
          await recordPushInboxItem(userId, {
            title: pushPayload.title,
            body: pushPayload.body,
            url: input.deepLinkPath,
          });
          await finishDelivery(claim.idempotencyKey, "sent");
        } catch (error) {
          await finishDelivery(
            claim.idempotencyKey,
            "failed",
            null,
            error instanceof Error ? error.message : "inbox failed",
          );
        }
      }),
    );
  }

  if (rule.pushEnabled && recipientUserIds.length) {
    const claim = await claimDelivery({
      formType: input.formType,
      submissionId: input.submissionId,
      channel: "device_push",
      recipientKey: "staff_batch",
      force: shouldForceChannel("device_push", options),
    });
    if (!claim.skip) {
      try {
        const pushResult = await sendPushToUsersWithPushEnabled(
          recipientUserIds,
          pushPayload,
        );
        await finishDelivery(
          claim.idempotencyKey,
          pushResult.deliveredUsers > 0 ? "sent" : "failed",
          null,
          pushResult.deliveredUsers > 0 ? null : pushResult.errors.join("; ") || "no delivery",
        );
      } catch (error) {
        await finishDelivery(
          claim.idempotencyKey,
          "failed",
          null,
          error instanceof Error ? error.message : "push failed",
        );
      }
    }
  }

  return {
    adminEmailStatus,
    ackEmailStatus,
    adminEmailId,
    ackEmailId,
    recipientCount: recipientUserIds.length,
  };
}

export async function listFormNotificationDeliveries(
  formType: string,
  submissionId: string,
) {
  const rows = await prisma.formNotificationDelivery.findMany({
    where: { formType, submissionId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    formType: row.formType,
    submissionId: row.submissionId,
    channel: row.channel,
    recipientKey: row.recipientKey,
    status: row.status,
    providerId: row.providerId,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function retryFormSubmissionNotifications(
  input: FormNotificationDispatchInput,
) {
  return dispatchFormSubmissionNotifications(input, { force: false });
}