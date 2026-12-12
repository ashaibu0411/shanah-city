import { prisma } from "@/lib/db";
import { sendApprovedWhatsAppTemplate } from "@/lib/communications/whatsapp-template-send";

/** Visitor welcome is implemented and stays off the registration and follow-up schedulers. */
export const VISITOR_WELCOME_SCHEDULER_ENABLED = false;

/** Leadership reminders are implemented and have no cron. */
export const LEADERSHIP_REMINDER_SCHEDULER_ENABLED = false;

export function leadershipReminderDue(input: {
  schedulerEnabled: boolean;
  acknowledged: boolean;
  completed: boolean;
  quietHours: boolean;
  delayElapsed: boolean;
  cooldownElapsed: boolean;
}) {
  if (!input.schedulerEnabled) return { due: false, reason: "scheduler_disabled" };
  if (input.acknowledged || input.completed) return { due: false, reason: input.completed ? "completed" : "acknowledged" };
  if (!input.delayElapsed || !input.cooldownElapsed || input.quietHours) return { due: false, reason: "waiting" };
  return { due: true, reason: "due" };
}

async function loadTemplate(key: string) {
  return prisma.whatsAppContentTemplate.findUnique({ where: { key } });
}

export async function deliverVisitorWelcome(input: {
  phone: string;
  consented: boolean;
  optedOut: boolean;
  duplicate?: boolean;
  schedulerEnabled?: boolean;
}) {
  if ((input.schedulerEnabled ?? VISITOR_WELCOME_SCHEDULER_ENABLED) !== true) {
    return { willSend: false, status: "skipped" as const, reason: "scheduler_disabled", messageSid: null };
  }
  const template = await loadTemplate("visitor_welcome");
  return sendApprovedWhatsAppTemplate({
    phone: input.phone,
    body: template?.body ?? "",
    variables: {},
    consented: input.consented,
    optedOut: input.optedOut,
    templateStatus: template?.status ?? "draft",
    providerSid: template?.providerSid ?? null,
    workflowEnabled: template?.workflowEnabled === true,
    testPassed: template?.testStatus === "passed",
    duplicate: input.duplicate,
  });
}

export async function deliverLeadershipReminder(input: {
  phone: string;
  templateKey: "leadership_notice" | "leadership_assignment";
  consented: boolean;
  optedOut: boolean;
  acknowledged: boolean;
  completed: boolean;
  quietHours: boolean;
  delayElapsed: boolean;
  cooldownElapsed: boolean;
  duplicate?: boolean;
  schedulerEnabled?: boolean;
}) {
  const schedule = leadershipReminderDue({
    schedulerEnabled: input.schedulerEnabled ?? LEADERSHIP_REMINDER_SCHEDULER_ENABLED,
    acknowledged: input.acknowledged,
    completed: input.completed,
    quietHours: input.quietHours,
    delayElapsed: input.delayElapsed,
    cooldownElapsed: input.cooldownElapsed,
  });
  if (!schedule.due) return { willSend: false, status: "skipped" as const, reason: schedule.reason, messageSid: null };
  const template = await loadTemplate(input.templateKey);
  return sendApprovedWhatsAppTemplate({
    phone: input.phone,
    body: template?.body ?? "",
    variables: {},
    consented: input.consented,
    optedOut: input.optedOut,
    templateStatus: template?.status ?? "draft",
    providerSid: template?.providerSid ?? null,
    workflowEnabled: template?.workflowEnabled === true,
    testPassed: template?.testStatus === "passed",
    duplicate: input.duplicate,
  });
}
