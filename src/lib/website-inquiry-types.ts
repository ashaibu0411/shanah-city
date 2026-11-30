export const WEBSITE_INQUIRY_CATEGORIES = [
  "general",
  "administration",
  "finance",
  "prayer",
  "partnership",
  "other",
] as const;

export type WebsiteInquiryCategory = (typeof WEBSITE_INQUIRY_CATEGORIES)[number];

export const WEBSITE_INQUIRY_STATUSES = ["new", "in_progress", "replied", "resolved"] as const;

export type WebsiteInquiryStatus = (typeof WEBSITE_INQUIRY_STATUSES)[number];

export const WEBSITE_INQUIRY_CATEGORY_LABELS: Record<WebsiteInquiryCategory, string> = {
  general: "General",
  administration: "Administration",
  finance: "Finance",
  prayer: "Prayer",
  partnership: "Partnership",
  other: "Other",
};

export const WEBSITE_INQUIRY_STATUS_LABELS: Record<WebsiteInquiryStatus, string> = {
  new: "New",
  in_progress: "In Progress",
  replied: "Replied",
  resolved: "Resolved",
};

export type WebsiteInquiryRecord = {
  id: string;
  fullName: string;
  organization: string | null;
  email: string;
  phone: string | null;
  subject: string;
  category: WebsiteInquiryCategory;
  message: string;
  status: WebsiteInquiryStatus;
  submittedAt: string;
  readAt: string | null;
  resolvedAt: string | null;
  adminNotes: string | null;
  repliedAt: string | null;
  repliedById: string | null;
  repliedByName: string | null;
  adminEmailStatus: string | null;
  ackEmailStatus: string | null;
  replyEmailStatus: string | null;
};

export function parseWebsiteInquiryCategory(value: unknown): WebsiteInquiryCategory | null {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return (WEBSITE_INQUIRY_CATEGORIES as readonly string[]).includes(normalized)
    ? (normalized as WebsiteInquiryCategory)
    : null;
}

export function parseWebsiteInquiryStatus(value: unknown): WebsiteInquiryStatus | null {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return (WEBSITE_INQUIRY_STATUSES as readonly string[]).includes(normalized)
    ? (normalized as WebsiteInquiryStatus)
    : null;
}