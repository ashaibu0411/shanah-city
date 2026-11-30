import { prisma } from "@/lib/db";
import {
  sendGuestConnectAcknowledgmentEmail,
  sendGuestConnectAdminEmail,
} from "@/lib/email-server";
import { dispatchFormSubmissionNotifications } from "@/lib/form-notification-dispatch-server";
import { serviceTimeLabel } from "@/lib/frontliners-types";

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

export async function deliverGuestSubmissionNotifications(guestId: string) {
  const record = await prisma.guestSubmission.findUnique({ where: { id: guestId } });
  if (!record || !record.email) {
    return null;
  }

  const guestQuery = `/follow-up/guests?guest=${encodeURIComponent(guestId)}`;
  const guestUrl = `${appBaseUrl()}${guestQuery}`;
  const deepLinkPath = guestQuery;
  const submittedLabel = record.submittedAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const serviceLabel = record.serviceTime ? serviceTimeLabel(record.serviceTime) : "";

  const delivery = await dispatchFormSubmissionNotifications({
    formType: "guest_connect",
    submissionId: guestId,
    deepLinkPath,
    pushTitle: "New guest connect submission",
    pushBody: `${record.name} shared contact details. Sign in to view details.`,
    sendAdminEmail: (adminTo) =>
      sendGuestConnectAdminEmail({
        adminTo,
        guestId,
        name: record.name,
        email: record.email!,
        phone: record.phone ?? undefined,
        visitDate: record.visitDate ?? undefined,
        serviceTimeLabel: serviceLabel || undefined,
        isFirstVisit: record.isFirstVisit,
        submittedAtLabel: submittedLabel,
        guestUrl,
      }),
    sendSubmitterAck: () =>
      sendGuestConnectAcknowledgmentEmail({
        to: record.email!,
        name: record.name.split(/\s+/)[0] || record.name,
      }),
  });

  const updated = await prisma.guestSubmission.update({
    where: { id: guestId },
    data: {
      adminEmailId: delivery.adminEmailId,
      adminEmailStatus: delivery.adminEmailStatus,
      ackEmailId: delivery.ackEmailId,
      ackEmailStatus: delivery.ackEmailStatus,
    },
  });

  return {
    adminEmailStatus: delivery.adminEmailStatus,
    ackEmailStatus: delivery.ackEmailStatus,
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

  const shouldRetry =
    options?.forceAdmin ||
    options?.forceAck ||
    !record.adminEmailStatus ||
    record.adminEmailStatus === "send_failed" ||
    record.adminEmailStatus === "not_configured" ||
    !record.ackEmailStatus ||
    record.ackEmailStatus === "send_failed" ||
    record.ackEmailStatus === "not_configured";

  if (!shouldRetry) {
    return {
      adminEmailStatus: record.adminEmailStatus,
      ackEmailStatus: record.ackEmailStatus,
      retried: false,
    };
  }

  const forceChannels = new Set<string>();
  if (options?.forceAdmin) forceChannels.add("admin_email");
  if (options?.forceAck) forceChannels.add("submitter_ack");
  const guestQuery = `/follow-up/guests?guest=${encodeURIComponent(guestId)}`;
  const guestUrl = `${appBaseUrl()}${guestQuery}`;
  const deepLinkPath = guestQuery;
  const submittedLabel = record.submittedAt.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const serviceLabel = record.serviceTime ? serviceTimeLabel(record.serviceTime) : "";

  const delivery = await dispatchFormSubmissionNotifications(
    {
      formType: "guest_connect",
      submissionId: guestId,
      deepLinkPath,
      pushTitle: "New guest connect submission",
      pushBody: `${record.name} shared contact details. Sign in to view details.`,
      sendAdminEmail: (adminTo) =>
        sendGuestConnectAdminEmail({
          adminTo,
          guestId,
          name: record.name,
          email: record.email!,
          phone: record.phone ?? undefined,
          visitDate: record.visitDate ?? undefined,
          serviceTimeLabel: serviceLabel || undefined,
          isFirstVisit: record.isFirstVisit,
          submittedAtLabel: submittedLabel,
          guestUrl,
        }),
      sendSubmitterAck:
        options?.forceAck !== false && record.email
          ? () =>
              sendGuestConnectAcknowledgmentEmail({
                to: record.email!,
                name: record.name.split(/\s+/)[0] || record.name,
              })
          : undefined,
    },
    { forceChannels },
  );

  await prisma.guestSubmission.update({
    where: { id: guestId },
    data: {
      adminEmailId: delivery.adminEmailId,
      adminEmailStatus: delivery.adminEmailStatus,
      ackEmailId: delivery.ackEmailId,
      ackEmailStatus: delivery.ackEmailStatus,
    },
  });

  return {
    adminEmailStatus: delivery.adminEmailStatus,
    ackEmailStatus: delivery.ackEmailStatus,
    retried: true,
  };
}