export const FORM_NOTIFICATION_TYPES = [
  "guest_connect",
  "website_inquiry_general",
  "website_inquiry_administration",
  "website_inquiry_finance",
  "website_inquiry_prayer",
  "website_inquiry_partnership",
  "website_inquiry_other",
  "kids_arrival",
  "miracle_wall_request",
] as const;

export type FormNotificationType = (typeof FORM_NOTIFICATION_TYPES)[number];

export type FormNotificationRuleRecord = {
  formType: FormNotificationType;
  label: string;
  recipientGroupIds: string[];
  extraAdminEmails: string[];
  includeAllGroupMembers: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  inboxEnabled: boolean;
  submitterAckEnabled: boolean;
  unattendedReminderHours: number | null;
  updatedAt: string;
  updatedById: string | null;
  updatedByName: string | null;
};

export type FormNotificationDeliveryRecord = {
  id: string;
  formType: string;
  submissionId: string;
  channel: string;
  recipientKey: string;
  status: string;
  providerId: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export function isFormNotificationType(value: string): value is FormNotificationType {
  return (FORM_NOTIFICATION_TYPES as readonly string[]).includes(value);
}