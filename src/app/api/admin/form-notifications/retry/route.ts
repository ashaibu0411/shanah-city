import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { getUserFromSession, SESSION_COOKIE } from "@/lib/auth-server";
import { dispatchFormSubmissionNotifications } from "@/lib/form-notification-dispatch-server";
import { isFormNotificationType } from "@/lib/form-notification-types";
import { retryGuestSubmissionNotifications } from "@/lib/guest-submission-notify-server";
import { prisma } from "@/lib/db";
import {
  sendWebsiteInquiryAcknowledgmentEmail,
  sendWebsiteInquiryAdminEmail,
} from "@/lib/email-server";
import {
  parseWebsiteInquiryCategory,
  WEBSITE_INQUIRY_CATEGORY_LABELS,
} from "@/lib/website-inquiry-types";
import { websiteInquiryFormType } from "@/lib/form-notification-defaults";

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

export async function POST(request: Request) {
  const user = await getUserFromSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!user || !(await canManageAsAdmin(user))) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const formType = String(body?.formType ?? "").trim();
  const submissionId = String(body?.submissionId ?? "").trim();
  const force = body?.force === true;

  if (formType === "guest_connect" && submissionId) {
    const result = await retryGuestSubmissionNotifications(submissionId, {
      forceAdmin: force,
      forceAck: force,
    });
    return NextResponse.json({ ok: true, result });
  }

  if (!isFormNotificationType(formType) || !submissionId) {
    return NextResponse.json({ error: "formType and submissionId required." }, { status: 400 });
  }

  if (formType.startsWith("website_inquiry_")) {
    const inquiry = await prisma.websiteInquiry.findUnique({ where: { id: submissionId } });
    if (!inquiry) {
      return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
    }
    const category = parseWebsiteInquiryCategory(inquiry.category) ?? "general";
    const categoryLabel = WEBSITE_INQUIRY_CATEGORY_LABELS[category];
    const resolvedFormType = websiteInquiryFormType(category);
    const adminUrl = `${appBaseUrl()}/admin/website-inquiries?inquiry=${encodeURIComponent(inquiry.id)}`;
    const delivery = await dispatchFormSubmissionNotifications(
      {
        formType: resolvedFormType,
        submissionId: inquiry.id,
        deepLinkPath: `/admin/website-inquiries?inquiry=${encodeURIComponent(inquiry.id)}`,
        pushTitle: "New website inquiry",
        pushBody: `${categoryLabel}: sign in to read the full message.`,
        sendAdminEmail: (adminTo) =>
          sendWebsiteInquiryAdminEmail({
            adminTo,
            inquiryId: inquiry.id,
            fullName: inquiry.fullName,
            organization: inquiry.organization ?? undefined,
            email: inquiry.email,
            phone: inquiry.phone ?? undefined,
            subject: inquiry.subject,
            categoryLabel,
            message: inquiry.message,
            adminUrl,
          }),
        sendSubmitterAck: () =>
          sendWebsiteInquiryAcknowledgmentEmail({
            to: inquiry.email,
            name: inquiry.fullName.split(/\s+/)[0] || inquiry.fullName,
            subject: inquiry.subject,
          }),
      },
      force
        ? {
            force: true,
          }
        : undefined,
    );
    await prisma.websiteInquiry.update({
      where: { id: inquiry.id },
      data: {
        adminEmailId: delivery.adminEmailId,
        adminEmailStatus: delivery.adminEmailStatus,
        ackEmailId: delivery.ackEmailId,
        ackEmailStatus: delivery.ackEmailStatus,
      },
    });
    return NextResponse.json({ ok: true, delivery });
  }

  return NextResponse.json({ error: "Retry not supported for this form type yet." }, { status: 400 });
}