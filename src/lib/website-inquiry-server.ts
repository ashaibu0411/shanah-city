import { prisma } from "@/lib/db";
import { ADMIN_GROUP_ID } from "@/lib/church-groups";
import {
  sendWebsiteInquiryAcknowledgmentEmail,
  sendWebsiteInquiryAdminEmail,
  sendWebsiteInquiryReplyEmail,
} from "@/lib/email-server";
import { getGroups } from "@/lib/group-server";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { site } from "@/lib/site";
import {
  parseWebsiteInquiryCategory,
  parseWebsiteInquiryStatus,
  WEBSITE_INQUIRY_CATEGORY_LABELS,
  type WebsiteInquiryCategory,
  type WebsiteInquiryRecord,
  type WebsiteInquiryStatus,
} from "@/lib/website-inquiry-types";

function appBaseUrl() {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://shanah-city.vercel.app";
}

function inquiryId() {
  return `web-inq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toRecord(row: {
  id: string;
  fullName: string;
  organization: string | null;
  email: string;
  phone: string | null;
  subject: string;
  category: string;
  message: string;
  status: string;
  submittedAt: Date;
  readAt: Date | null;
  resolvedAt: Date | null;
  adminNotes: string | null;
  repliedAt: Date | null;
  repliedById: string | null;
  repliedByName: string | null;
  adminEmailStatus: string | null;
  ackEmailStatus: string | null;
  replyEmailStatus: string | null;
}): WebsiteInquiryRecord {
  const category = parseWebsiteInquiryCategory(row.category) ?? "general";
  const status = parseWebsiteInquiryStatus(row.status) ?? "new";
  return {
    id: row.id,
    fullName: row.fullName,
    organization: row.organization,
    email: row.email,
    phone: row.phone,
    subject: row.subject,
    category,
    message: row.message,
    status,
    submittedAt: row.submittedAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    adminNotes: row.adminNotes,
    repliedAt: row.repliedAt?.toISOString() ?? null,
    repliedById: row.repliedById,
    repliedByName: row.repliedByName,
    adminEmailStatus: row.adminEmailStatus,
    ackEmailStatus: row.ackEmailStatus,
    replyEmailStatus: row.replyEmailStatus,
  };
}

async function adminMemberIds() {
  const groups = await getGroups();
  const adminGroup = groups.find((group) => group.id === ADMIN_GROUP_ID);
  return adminGroup?.memberIds ?? [];
}

async function notifyAdminsInApp(inquiry: { id: string; fullName: string; subject: string; category: WebsiteInquiryCategory }) {
  const memberIds = await adminMemberIds();
  const href = `/admin/website-inquiries?inquiry=${encodeURIComponent(inquiry.id)}`;
  const categoryLabel = WEBSITE_INQUIRY_CATEGORY_LABELS[inquiry.category];
  await Promise.all(
    memberIds.map((userId) =>
      recordPushInboxItem(userId, {
        title: "New website inquiry",
        body: `${inquiry.fullName} (${categoryLabel}): ${inquiry.subject}`,
        url: href,
      }),
    ),
  );
}

function emailStatusFromResult(result: { sent: boolean; reason?: string }) {
  if (result.sent) return "sent";
  return result.reason === "not_configured" ? "not_configured" : "send_failed";
}

export async function submitWebsiteInquiry(input: {
  fullName: string;
  organization?: string;
  email: string;
  phone?: string;
  subject: string;
  category: WebsiteInquiryCategory;
  message: string;
  sourceIp?: string;
  userAgent?: string;
}) {
  const id = inquiryId();
  const adminUrl = `${appBaseUrl()}/admin/website-inquiries?inquiry=${encodeURIComponent(id)}`;
  const categoryLabel = WEBSITE_INQUIRY_CATEGORY_LABELS[input.category];

  const record = await prisma.websiteInquiry.create({
    data: {
      id,
      fullName: input.fullName,
      organization: input.organization || null,
      email: input.email,
      phone: input.phone || null,
      subject: input.subject,
      category: input.category,
      message: input.message,
      status: "new",
      sourceIp: input.sourceIp || null,
      userAgent: input.userAgent || null,
    },
  });

  const [adminEmail, ackEmail] = await Promise.all([
    sendWebsiteInquiryAdminEmail({
      adminTo: site.email,
      inquiryId: id,
      fullName: input.fullName,
      organization: input.organization,
      email: input.email,
      phone: input.phone,
      subject: input.subject,
      categoryLabel,
      message: input.message,
      adminUrl,
    }),
    sendWebsiteInquiryAcknowledgmentEmail({
      to: input.email,
      name: input.fullName.split(/\s+/)[0] || input.fullName,
      subject: input.subject,
    }),
  ]);

  await prisma.websiteInquiry.update({
    where: { id },
    data: {
      adminEmailId: adminEmail.sent ? adminEmail.id : null,
      adminEmailStatus: emailStatusFromResult(adminEmail),
      ackEmailId: ackEmail.sent ? ackEmail.id : null,
      ackEmailStatus: emailStatusFromResult(ackEmail),
    },
  });

  await notifyAdminsInApp({
    id,
    fullName: input.fullName,
    subject: input.subject,
    category: input.category,
  });

  return toRecord({ ...record, adminEmailStatus: emailStatusFromResult(adminEmail), ackEmailStatus: emailStatusFromResult(ackEmail), replyEmailStatus: null });
}

export async function listWebsiteInquiries(options?: {
  search?: string;
  status?: WebsiteInquiryStatus;
  limit?: number;
}) {
  const search = options?.search?.trim().toLowerCase();
  const status = options?.status;
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 500);

  const rows = await prisma.websiteInquiry.findMany({
    where: {
      ...(status ? { status } : {}),
    },
    orderBy: { submittedAt: "desc" },
    take: limit,
  });

  const filtered = search
    ? rows.filter((row) => {
        const haystack = [
          row.fullName,
          row.organization,
          row.email,
          row.phone,
          row.subject,
          row.message,
          row.category,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(search);
      })
    : rows;

  const unreadCount = rows.filter((row) => row.status === "new" || !row.readAt).length;

  return {
    inquiries: filtered.map(toRecord),
    unreadCount,
  };
}

export async function getWebsiteInquiry(id: string) {
  const row = await prisma.websiteInquiry.findUnique({ where: { id } });
  return row ? toRecord(row) : null;
}

export async function updateWebsiteInquiry(
  id: string,
  update: {
    status?: WebsiteInquiryStatus;
    adminNotes?: string;
    markRead?: boolean;
  },
) {
  const existing = await prisma.websiteInquiry.findUnique({ where: { id } });
  if (!existing) return null;

  const data: {
    status?: string;
    adminNotes?: string | null;
    readAt?: Date;
    resolvedAt?: Date | null;
  } = {};

  if (update.adminNotes !== undefined) {
    data.adminNotes = update.adminNotes.trim().slice(0, 5000) || null;
  }
  if (update.markRead) {
    data.readAt = new Date();
  }
  if (update.status) {
    data.status = update.status;
    if (update.status === "resolved") {
      data.resolvedAt = new Date();
    } else if (existing.status === "resolved") {
      data.resolvedAt = null;
    }
    if (update.status !== "new" && !existing.readAt) {
      data.readAt = new Date();
    }
  }

  const row = await prisma.websiteInquiry.update({ where: { id }, data });
  return toRecord(row);
}

export async function replyToWebsiteInquiry(input: {
  id: string;
  body: string;
  actor: { id: string; name: string };
}) {
  const existing = await prisma.websiteInquiry.findUnique({ where: { id: input.id } });
  if (!existing) return null;

  const replyBody = input.body.trim().slice(0, 8000);
  if (!replyBody) {
    throw new Error("Reply message is required.");
  }

  const emailResult = await sendWebsiteInquiryReplyEmail({
    to: existing.email,
    name: existing.fullName.split(/\s+/)[0] || existing.fullName,
    subject: existing.subject,
    body: replyBody,
  });

  const row = await prisma.websiteInquiry.update({
    where: { id: input.id },
    data: {
      status: "replied",
      readAt: existing.readAt ?? new Date(),
      repliedAt: new Date(),
      repliedById: input.actor.id,
      repliedByName: input.actor.name,
      replyEmailId: emailResult.sent ? emailResult.id : null,
      replyEmailStatus: emailStatusFromResult(emailResult),
    },
  });

  return { inquiry: toRecord(row), email: emailResult };
}

export async function retryWebsiteInquiryEmails(id: string) {
  const existing = await prisma.websiteInquiry.findUnique({ where: { id } });
  if (!existing) return null;

  const adminUrl = `${appBaseUrl()}/admin/website-inquiries?inquiry=${encodeURIComponent(id)}`;
  const categoryLabel = WEBSITE_INQUIRY_CATEGORY_LABELS[parseWebsiteInquiryCategory(existing.category) ?? "general"];

  const tasks: Promise<unknown>[] = [];
  const data: {
    adminEmailId?: string | null;
    adminEmailStatus?: string;
    ackEmailId?: string | null;
    ackEmailStatus?: string;
  } = {};

  if (!existing.adminEmailStatus || existing.adminEmailStatus !== "sent") {
    tasks.push(
      sendWebsiteInquiryAdminEmail({
        adminTo: site.email,
        inquiryId: id,
        fullName: existing.fullName,
        organization: existing.organization ?? undefined,
        email: existing.email,
        phone: existing.phone ?? undefined,
        subject: existing.subject,
        categoryLabel,
        message: existing.message,
        adminUrl,
      }).then((result) => {
        data.adminEmailId = result.sent ? result.id : null;
        data.adminEmailStatus = emailStatusFromResult(result);
      }),
    );
  }

  if (!existing.ackEmailStatus || existing.ackEmailStatus !== "sent") {
    tasks.push(
      sendWebsiteInquiryAcknowledgmentEmail({
        to: existing.email,
        name: existing.fullName.split(/\s+/)[0] || existing.fullName,
        subject: existing.subject,
      }).then((result) => {
        data.ackEmailId = result.sent ? result.id : null;
        data.ackEmailStatus = emailStatusFromResult(result);
      }),
    );
  }

  await Promise.all(tasks);
  if (Object.keys(data).length === 0) {
    return { inquiry: toRecord(existing), retried: false };
  }

  const row = await prisma.websiteInquiry.update({ where: { id }, data });
  return { inquiry: toRecord(row), retried: true };
}