import { prisma } from "@/lib/db";
import { ADMIN_GROUP_ID } from "@/lib/church-groups";
import {
  sendGuestConnectAcknowledgmentEmail,
  sendGuestConnectAdminEmail,
  type ResendTrackedResult,
} from "@/lib/email-server";
import { getGroups } from "@/lib/group-server";
import { isGroupAdmin } from "@/lib/group-admin-utils";
import { isFollowUpGroup } from "@/lib/follow-up-types";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { site } from "@/lib/site";
import { serviceTimeLabel } from "@/lib/frontliners-types";

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

function emailStatusFromResult(result: { sent: boolean; reason?: string }) {
  if (result.sent) return "sent";
  return result.reason === "not_configured" ? "not_configured" : "send_failed";
}

async function guestConnectNotifyUserIds() {
  const groups = await getGroups();
  const ids = new Set<string>();
  const adminGroup = groups.find((group) => group.id === ADMIN_GROUP_ID);
  adminGroup?.memberIds?.forEach((id) => ids.add(id));

  for (const group of groups) {
    if (!isFollowUpGroup(group)) continue;
    group.memberIds?.forEach((id) => {
      if (isGroupAdmin(group, id)) ids.add(id);
    });
    group.adminIds?.forEach((id) => ids.add(id));
  }

  return [...ids];
}

async function notifyGuestConnectInApp(guest: { id: string; name: string }) {
  const href = `/follow-up/guests?guest=${encodeURIComponent(guest.id)}`;
  const userIds = await guestConnectNotifyUserIds();
  await Promise.all(
    userIds.map((userId) =>
      recordPushInboxItem(userId, {
        title: "New guest connect submission",
        body: `${guest.name} shared contact details on the public connect form.`,
        url: href,
      }),
    ),
  );
}

export async function deliverGuestSubmissionNotifications(guestId: string) {
  const record = await prisma.guestSubmission.findUnique({ where: { id: guestId } });
  if (!record || !record.email) {
    return null;
  }

  const guestUrl = `${appBaseUrl()}/follow-up/guests?guest=${encodeURIComponent(guestId)}`;
  const submittedLabel = record.submittedAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const serviceLabel = record.serviceTime ? serviceTimeLabel(record.serviceTime) : "";

  const [adminEmail, ackEmail] = await Promise.all([
    sendGuestConnectAdminEmail({
      adminTo: site.email,
      guestId,
      name: record.name,
      email: record.email,
      phone: record.phone ?? undefined,
      visitDate: record.visitDate ?? undefined,
      serviceTimeLabel: serviceLabel || undefined,
      isFirstVisit: record.isFirstVisit,
      submittedAtLabel: submittedLabel,
      guestUrl,
    }),
    sendGuestConnectAcknowledgmentEmail({
      to: record.email,
      name: record.name.split(/\s+/)[0] || record.name,
    }),
  ]);

  const updated = await prisma.guestSubmission.update({
    where: { id: guestId },
    data: {
      adminEmailId: adminEmail.sent ? adminEmail.id : null,
      adminEmailStatus: emailStatusFromResult(adminEmail),
      ackEmailId: ackEmail.sent ? ackEmail.id : null,
      ackEmailStatus: emailStatusFromResult(ackEmail),
    },
  });

  await notifyGuestConnectInApp({ id: guestId, name: record.name });

  return {
    adminEmailStatus: emailStatusFromResult(adminEmail),
    ackEmailStatus: emailStatusFromResult(ackEmail),
    submittedAt: updated.submittedAt.toISOString(),
  };
}

export async function retryGuestSubmissionNotifications(
  guestId: string,
  options?: { forceAdmin?: boolean; forceAck?: boolean },
) {
  const record = await prisma.guestSubmission.findUnique({ where: { id: guestId } });
  if (!record || !record.email) {
    return null;
  }

  const shouldSendAdmin =
    options?.forceAdmin ||
    !record.adminEmailStatus ||
    record.adminEmailStatus === "send_failed" ||
    record.adminEmailStatus === "not_configured";
  const shouldSendAck =
    options?.forceAck ||
    !record.ackEmailStatus ||
    record.ackEmailStatus === "send_failed" ||
    record.ackEmailStatus === "not_configured";

  if (!shouldSendAdmin && !shouldSendAck) {
    return {
      adminEmailStatus: record.adminEmailStatus,
      ackEmailStatus: record.ackEmailStatus,
      retried: false,
    };
  }

  const guestUrl = `${appBaseUrl()}/follow-up/guests?guest=${encodeURIComponent(guestId)}`;
  const submittedLabel = record.submittedAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const serviceLabel = record.serviceTime ? serviceTimeLabel(record.serviceTime) : "";

  let adminEmail: ResendTrackedResult | null = null;
  let ackEmail: ResendTrackedResult | null = null;

  if (shouldSendAdmin) {
    adminEmail = await sendGuestConnectAdminEmail({
      adminTo: site.email,
      guestId,
      name: record.name,
      email: record.email,
      phone: record.phone ?? undefined,
      visitDate: record.visitDate ?? undefined,
      serviceTimeLabel: serviceLabel || undefined,
      isFirstVisit: record.isFirstVisit,
      submittedAtLabel: submittedLabel,
      guestUrl,
    });
  }
  if (shouldSendAck) {
    ackEmail = await sendGuestConnectAcknowledgmentEmail({
      to: record.email,
      name: record.name.split(/\s+/)[0] || record.name,
    });
  }

  const data: {
    adminEmailId?: string | null;
    adminEmailStatus?: string;
    ackEmailId?: string | null;
    ackEmailStatus?: string;
  } = {};

  if (shouldSendAdmin && adminEmail) {
    data.adminEmailId = adminEmail.sent ? adminEmail.id : null;
    data.adminEmailStatus = emailStatusFromResult(adminEmail);
  }
  if (shouldSendAck && ackEmail) {
    data.ackEmailId = ackEmail.sent ? ackEmail.id : null;
    data.ackEmailStatus = emailStatusFromResult(ackEmail);
  }

  await prisma.guestSubmission.update({ where: { id: guestId }, data });

  return {
    adminEmailStatus: shouldSendAdmin ? data.adminEmailStatus : record.adminEmailStatus,
    ackEmailStatus: shouldSendAck ? data.ackEmailStatus : record.ackEmailStatus,
    retried: true,
  };
}