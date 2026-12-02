import { prisma } from "@/lib/db";
import {
  sendMiracleWallAcknowledgmentEmail,
  sendMiracleWallAdminEmail,
} from "@/lib/email-server";
import { dispatchFormSubmissionNotifications } from "@/lib/form-notification-dispatch-server";
import { MIRACLE_WALL_VISIBILITY_LABELS } from "@/lib/miracle-wall-types";

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

export async function deliverMiracleWallSubmissionNotifications(requestId: string) {
  const record = await prisma.miracleWallRequest.findUnique({ where: { id: requestId } });
  if (!record) return null;

  const adminPath = `/admin/miracle-wall?request=${encodeURIComponent(requestId)}`;
  const adminUrl = `${appBaseUrl()}${adminPath}`;
  const visibilityLabel =
    MIRACLE_WALL_VISIBILITY_LABELS[
      record.visibility as keyof typeof MIRACLE_WALL_VISIBILITY_LABELS
    ] ?? record.visibility;
  const submitterLine = record.submitterName?.trim() || "Not provided";

  const delivery = await dispatchFormSubmissionNotifications({
    formType: "miracle_wall_request",
    submissionId: requestId,
    deepLinkPath: adminPath,
    pushTitle: record.testimony ? "New Miracle Wall testimony" : "New Miracle Wall request",
    pushBody: record.testimony
      ? "A testimony needs Prayer Warrior review."
      : "A prayer request needs Prayer Warrior review.",
    sendAdminEmail: (adminTo) =>
      sendMiracleWallAdminEmail({
        adminTo,
        requestId,
        visibilityLabel,
        submitterName: submitterLine,
        submitterEmail: record.submitterEmail ?? undefined,
        bodyPreview: record.body.slice(0, 500),
        adminUrl,
      }),
    sendSubmitterAck: record.submitterEmail
      ? () =>
          sendMiracleWallAcknowledgmentEmail({
            to: record.submitterEmail!,
            name: record.submitterName?.split(/\s+/)[0] || "friend",
          })
      : undefined,
  });

  return {
    adminEmailStatus: delivery.adminEmailStatus,
    ackEmailStatus: delivery.ackEmailStatus,
  };
}