import { prisma } from "@/lib/db";
import { recordPushInboxItem } from "@/lib/push-inbox-server";
import { formatCents, presentRecordedTotal } from "@/lib/finance-team/money";
import { addDays, denverIsoDate, denverWeek, formatFinanceRange } from "@/lib/finance-team/periods";
import { reconciliationAlertRecipients } from "@/lib/finance-team/processor-auto-server";
import { buildContributionReport } from "@/lib/finance-team/reports";
import { excludedTestGiftIds } from "@/lib/finance-team/processor-test-exclusion";

export const SUMMARY_WEEKDAY_KEY = "processor_summary_weekday";
export const SUMMARY_HOUR_KEY = "processor_summary_hour";
export const SUMMARY_LAST_KEY = "processor_summary_last_week";
export const SUMMARY_BODY_KEY = "processor_summary_latest";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function previousCompletedDenverWeek(reference = new Date()) {
  const current = denverWeek(denverIsoDate(reference));
  return denverWeek(addDays(current.startMonday, -1));
}

export function denverClock(reference = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    weekday: "short",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(reference);
  const name = parts.find((part) => part.type === "weekday")?.value ?? "Mon";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const weekday = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[name] ?? 1;
  return { weekday, hour };
}

export function summaryScheduleLabel(weekday: number, hour: number) {
  const day = WEEKDAYS[weekday] ?? "Monday";
  const suffix = hour < 12 ? "AM" : "PM";
  const clock = hour % 12 === 0 ? 12 : hour % 12;
  return `${day} at ${clock}:00 ${suffix} America/Denver`;
}

async function settingValue(key: string) {
  const row = await prisma.financeSetting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? null;
}

export async function reconciliationSummarySchedule() {
  const [weekdayRaw, hourRaw, latestRaw] = await Promise.all([
    settingValue(SUMMARY_WEEKDAY_KEY),
    settingValue(SUMMARY_HOUR_KEY),
    settingValue(SUMMARY_BODY_KEY),
  ]);
  const weekday = Number(weekdayRaw ?? "1");
  const hour = Number(hourRaw ?? "8");
  let latest: WeeklyReconciliationSummary | null = null;
  if (latestRaw) {
    try {
      latest = JSON.parse(latestRaw) as WeeklyReconciliationSummary;
    } catch {
      latest = null;
    }
  }
  return {
    weekday: Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : 1,
    hour: Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 8,
    latest,
  };
}

export async function saveReconciliationSummarySchedule(actorId: string, weekday: number, hour: number) {
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw new Error("Choose a day of the week.");
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error("Choose an hour.");
  await prisma.$transaction([
    prisma.financeSetting.upsert({
      where: { key: SUMMARY_WEEKDAY_KEY },
      create: { key: SUMMARY_WEEKDAY_KEY, value: String(weekday), updatedBy: actorId },
      update: { value: String(weekday), updatedBy: actorId },
    }),
    prisma.financeSetting.upsert({
      where: { key: SUMMARY_HOUR_KEY },
      create: { key: SUMMARY_HOUR_KEY, value: String(hour), updatedBy: actorId },
      update: { value: String(hour), updatedBy: actorId },
    }),
  ]);
  return reconciliationSummarySchedule();
}

export type WeeklyReconciliationSummary = {
  start: string;
  end: string;
  onlineContributions: number;
  automaticallyReconciled: number;
  manuallyReconciled: number;
  pending: number;
  exceptions: number;
  grossContributions: string;
  actualProcessorFees: string;
  donorFeeCoverage: string;
  churchAbsorbedFees: string;
  excessDonorFeeCoverage: string;
  refunds: string;
  netProcessorProceeds: string;
  matchedPayouts: string;
  bankDeposits: string;
  sentAt: string;
};

export async function buildWeeklyReconciliationSummary(reference = new Date()): Promise<WeeklyReconciliationSummary> {
  const week = previousCompletedDenverWeek(reference);
  const { processorEntriesForRange } = await import("@/lib/finance-team/workspace-server");
  const entries = await processorEntriesForRange(week.startMonday, week.endSunday);
  const report = buildContributionReport({
    start: week.startMonday,
    end: week.endSunday,
    gifts: [],
    batches: [],
    processors: entries,
  });
  const gifts = await prisma.givingRecord.findMany({
    where: { givenOn: { gte: week.startMonday, lte: week.endSunday }, source: { in: ["stripe", "anedot"] } },
    select: { id: true },
  });
  const excluded = await excludedTestGiftIds();
  const ids = gifts.map((gift) => gift.id).filter((id) => !excluded.has(id));
  const [jobs, settlements] = await Promise.all([
    ids.length ? prisma.processorReconciliationJob.findMany({ where: { givingRecordId: { in: ids } }, select: { givingRecordId: true, status: true } }) : Promise.resolve([]),
    ids.length ? prisma.givingProcessorSettlement.findMany({ where: { givingRecordId: { in: ids } }, select: { givingRecordId: true } }) : Promise.resolve([]),
  ]);
  const automatic = new Set(jobs.filter((job) => job.status === "automatically_reconciled" || job.status === "refunded" || job.status === "reversed").map((job) => job.givingRecordId));
  const settled = new Set(settlements.map((row) => row.givingRecordId));
  return {
    start: week.startMonday,
    end: week.endSunday,
    onlineContributions: ids.length,
    automaticallyReconciled: automatic.size,
    manuallyReconciled: [...settled].filter((id) => !automatic.has(id)).length,
    pending: jobs.filter((job) => job.status === "awaiting_processor" || job.status === "processing" || job.status === "retry_scheduled" || job.status === "partially_verified").length,
    exceptions: jobs.filter((job) => job.status === "requires_review").length,
    grossContributions: formatCents(report.onlineGrossCents),
    actualProcessorFees: presentRecordedTotal(report.onlineCount ? report.feeCents : null, report.processorFeesUnrecorded),
    donorFeeCoverage: presentRecordedTotal(report.onlineCount ? report.donorFeeAppliedCents : null, report.donorFeeAppliedUnrecorded),
    churchAbsorbedFees: presentRecordedTotal(report.churchPaidFeeCents, report.churchFeesUnrecorded),
    excessDonorFeeCoverage: presentRecordedTotal(report.onlineCount ? report.excessDonorFeeCoverageCents : null, report.excessDonorFeeCoverageUnrecorded),
    refunds: formatCents(report.refundCents),
    netProcessorProceeds: presentRecordedTotal(report.netProcessorProceedsCents, report.netProcessorProceedsUnrecorded),
    matchedPayouts: report.payoutsMatched == null ? "Not recorded" : String(report.payoutsMatched),
    bankDeposits: "Not recorded",
    sentAt: reference.toISOString(),
  };
}

export function weeklySummaryText(summary: WeeklyReconciliationSummary) {
  return [
    `Processor reconciliation for ${formatFinanceRange(summary.start, summary.end)}.`,
    `${summary.onlineContributions} online contributions. ${summary.automaticallyReconciled} automatic, ${summary.manuallyReconciled} manual, ${summary.pending} pending, ${summary.exceptions} need review.`,
    `Contributions ${summary.grossContributions}. Actual fees ${summary.actualProcessorFees}. Donor coverage applied ${summary.donorFeeCoverage}. Church-absorbed ${summary.churchAbsorbedFees}. Excess coverage ${summary.excessDonorFeeCoverage}.`,
    `Refunds ${summary.refunds}. Net processor proceeds ${summary.netProcessorProceeds}. Matched payouts ${summary.matchedPayouts}. Bank deposits ${summary.bankDeposits}.`,
  ].join(" ");
}

export async function sendProcessorReconciliationSummary(now = new Date(), options?: { force?: boolean }) {
  const schedule = await reconciliationSummarySchedule();
  const clock = denverClock(now);
  if (!options?.force && (clock.weekday !== schedule.weekday || clock.hour !== schedule.hour)) {
    return { sent: false as const, reason: "not_scheduled" };
  }
  const week = previousCompletedDenverWeek(now);
  const last = await settingValue(SUMMARY_LAST_KEY);
  if (!options?.force && last === week.startMonday) return { sent: false as const, reason: "already_sent" };
  const summary = await buildWeeklyReconciliationSummary(now);
  const body = weeklySummaryText(summary);
  const recipients = await reconciliationAlertRecipients();
  for (const userId of recipients) {
    await recordPushInboxItem(userId, {
      title: "Weekly processor reconciliation",
      body,
      url: "/finance/reconciliation#weekly-summary",
    }, `finance-reconcile-week:${week.startMonday}`).catch(() => undefined);
  }
  await prisma.$transaction([
    prisma.financeSetting.upsert({
      where: { key: SUMMARY_LAST_KEY },
      create: { key: SUMMARY_LAST_KEY, value: week.startMonday, updatedBy: "system:processor-reconciliation" },
      update: { value: week.startMonday, updatedBy: "system:processor-reconciliation" },
    }),
    prisma.financeSetting.upsert({
      where: { key: SUMMARY_BODY_KEY },
      create: { key: SUMMARY_BODY_KEY, value: JSON.stringify(summary), updatedBy: "system:processor-reconciliation" },
      update: { value: JSON.stringify(summary), updatedBy: "system:processor-reconciliation" },
    }),
  ]);
  return { sent: true as const, recipients: recipients.length, start: week.startMonday, end: week.endSunday };
}
