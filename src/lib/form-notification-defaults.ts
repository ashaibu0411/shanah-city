import {
  ADMIN_GROUP_ID,
  FOLLOW_UP_GROUP_ID,
  PASTORS_GROUP_ID,
} from "@/lib/church-groups";
import type { FormNotificationRuleRecord, FormNotificationType } from "@/lib/form-notification-types";
import type { WebsiteInquiryCategory } from "@/lib/website-inquiry-types";

const FINANCE_GROUP_ID = "group-finance";
const PRAYER_GROUP_ID = "group-prayer";
const KIDS_GROUP_ID = "group-kids";

function rule(
  formType: FormNotificationType,
  label: string,
  recipientGroupIds: string[],
  options?: Partial<
    Pick<
      FormNotificationRuleRecord,
      | "submitterAckEnabled"
      | "extraAdminEmails"
      | "includeAllGroupMembers"
    >
  >,
): FormNotificationRuleRecord {
  return {
    formType,
    label,
    recipientGroupIds,
    extraAdminEmails: options?.extraAdminEmails ?? ["admin@shanahcity.org"],
    includeAllGroupMembers: options?.includeAllGroupMembers ?? true,
    emailEnabled: true,
    pushEnabled: true,
    inboxEnabled: true,
    submitterAckEnabled: options?.submitterAckEnabled ?? false,
    unattendedReminderHours: 24,
    updatedAt: new Date(0).toISOString(),
    updatedById: null,
    updatedByName: null,
  };
}

export const DEFAULT_FORM_NOTIFICATION_RULES: FormNotificationRuleRecord[] = [
  rule("guest_connect", "Connect / Plan Your Visit", [ADMIN_GROUP_ID, FOLLOW_UP_GROUP_ID], {
    submitterAckEnabled: true,
  }),
  rule("website_inquiry_general", "Website — General", [ADMIN_GROUP_ID, FOLLOW_UP_GROUP_ID], {
    submitterAckEnabled: true,
  }),
  rule("website_inquiry_administration", "Website — Administration", [
    ADMIN_GROUP_ID,
    FOLLOW_UP_GROUP_ID,
  ], { submitterAckEnabled: true }),
  rule("website_inquiry_finance", "Website — Finance", [ADMIN_GROUP_ID, FINANCE_GROUP_ID], {
    submitterAckEnabled: true,
  }),
  rule("website_inquiry_prayer", "Website — Prayer", [ADMIN_GROUP_ID, PRAYER_GROUP_ID], {
    submitterAckEnabled: true,
  }),
  rule("website_inquiry_partnership", "Website — Partnership", [
    ADMIN_GROUP_ID,
    PASTORS_GROUP_ID,
  ], { submitterAckEnabled: true }),
  rule("website_inquiry_other", "Website — Other", [ADMIN_GROUP_ID, FOLLOW_UP_GROUP_ID], {
    submitterAckEnabled: true,
  }),
  rule("kids_arrival", "Kids express arrival", [ADMIN_GROUP_ID, KIDS_GROUP_ID], {
    submitterAckEnabled: false,
    includeAllGroupMembers: false,
  }),
  rule("miracle_wall_request", "Miracle Wall prayer request", [ADMIN_GROUP_ID, PRAYER_GROUP_ID], {
    submitterAckEnabled: true,
  }),
];

export function websiteInquiryFormType(category: WebsiteInquiryCategory): FormNotificationType {
  switch (category) {
    case "administration":
      return "website_inquiry_administration";
    case "finance":
      return "website_inquiry_finance";
    case "prayer":
      return "website_inquiry_prayer";
    case "partnership":
      return "website_inquiry_partnership";
    case "other":
      return "website_inquiry_other";
    default:
      return "website_inquiry_general";
  }
}