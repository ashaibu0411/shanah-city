import { prisma } from "@/lib/db";
import {
  DEFAULT_FORM_NOTIFICATION_RULES,
} from "@/lib/form-notification-defaults";
import {
  type FormNotificationRuleRecord,
  type FormNotificationType,
  isFormNotificationType,
} from "@/lib/form-notification-types";

function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function mapRule(row: {
  formType: string;
  label: string;
  recipientGroupIds: unknown;
  extraAdminEmails: unknown;
  includeAllGroupMembers: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  inboxEnabled: boolean;
  submitterAckEnabled: boolean;
  unattendedReminderHours: number | null;
  updatedAt: Date;
  updatedById: string | null;
  updatedByName: string | null;
}): FormNotificationRuleRecord | null {
  if (!isFormNotificationType(row.formType)) return null;
  return {
    formType: row.formType,
    label: row.label,
    recipientGroupIds: parseStringArray(row.recipientGroupIds),
    extraAdminEmails: parseStringArray(row.extraAdminEmails),
    includeAllGroupMembers: row.includeAllGroupMembers,
    emailEnabled: row.emailEnabled,
    pushEnabled: row.pushEnabled,
    inboxEnabled: row.inboxEnabled,
    submitterAckEnabled: row.submitterAckEnabled,
    unattendedReminderHours: row.unattendedReminderHours,
    updatedAt: row.updatedAt.toISOString(),
    updatedById: row.updatedById,
    updatedByName: row.updatedByName,
  };
}

export async function ensureDefaultFormNotificationRules() {
  for (const defaults of DEFAULT_FORM_NOTIFICATION_RULES) {
    await prisma.formNotificationRule.upsert({
      where: { formType: defaults.formType },
      create: {
        formType: defaults.formType,
        label: defaults.label,
        recipientGroupIds: defaults.recipientGroupIds,
        extraAdminEmails: defaults.extraAdminEmails,
        includeAllGroupMembers: defaults.includeAllGroupMembers,
        emailEnabled: defaults.emailEnabled,
        pushEnabled: defaults.pushEnabled,
        inboxEnabled: defaults.inboxEnabled,
        submitterAckEnabled: defaults.submitterAckEnabled,
        unattendedReminderHours: defaults.unattendedReminderHours,
        updatedAt: new Date(),
      },
      update: {},
    });
  }
}

export async function listFormNotificationRules(): Promise<FormNotificationRuleRecord[]> {
  await ensureDefaultFormNotificationRules();
  const rows = await prisma.formNotificationRule.findMany({
    orderBy: { label: "asc" },
  });
  return rows.map(mapRule).filter((row): row is FormNotificationRuleRecord => Boolean(row));
}

export async function getFormNotificationRule(
  formType: FormNotificationType,
): Promise<FormNotificationRuleRecord> {
  await ensureDefaultFormNotificationRules();
  const row = await prisma.formNotificationRule.findUnique({
    where: { formType },
  });
  const defaults = DEFAULT_FORM_NOTIFICATION_RULES.find((rule) => rule.formType === formType);
  if (!row) return defaults ?? DEFAULT_FORM_NOTIFICATION_RULES[0];
  return mapRule(row) ?? defaults ?? DEFAULT_FORM_NOTIFICATION_RULES[0];
}

export async function updateFormNotificationRule(
  formType: FormNotificationType,
  input: Partial<FormNotificationRuleRecord>,
  actor: { id: string; name: string },
) {
  if (!isFormNotificationType(formType)) {
    throw new Error("Unknown form type.");
  }
  await ensureDefaultFormNotificationRules();
  const row = await prisma.formNotificationRule.update({
    where: { formType },
    data: {
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.recipientGroupIds !== undefined
        ? { recipientGroupIds: input.recipientGroupIds }
        : {}),
      ...(input.extraAdminEmails !== undefined
        ? { extraAdminEmails: input.extraAdminEmails }
        : {}),
      ...(input.includeAllGroupMembers !== undefined
        ? { includeAllGroupMembers: input.includeAllGroupMembers }
        : {}),
      ...(input.emailEnabled !== undefined ? { emailEnabled: input.emailEnabled } : {}),
      ...(input.pushEnabled !== undefined ? { pushEnabled: input.pushEnabled } : {}),
      ...(input.inboxEnabled !== undefined ? { inboxEnabled: input.inboxEnabled } : {}),
      ...(input.submitterAckEnabled !== undefined
        ? { submitterAckEnabled: input.submitterAckEnabled }
        : {}),
      ...(input.unattendedReminderHours !== undefined
        ? { unattendedReminderHours: input.unattendedReminderHours }
        : {}),
      updatedById: actor.id,
      updatedByName: actor.name,
      updatedAt: new Date(),
    },
  });
  const mapped = mapRule(row);
  if (!mapped) throw new Error("Could not save rule.");
  return mapped;
}