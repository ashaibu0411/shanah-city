/** A code-defined catalog of ministry measures. No database rows or targets are
 * seeded; the pastor chooses targets explicitly. To onboard another ministry,
 * add its approved catalog, not a generic score or another department's data. */
export const PERFORMANCE_YEAR = 2027;
export const MEN_GROUP = "group-men-legacy";
export const MEN_FIELDS = [
  { key: "prayerMeetings", label: "Men's prayer meetings held", description: "Count meetings actually held this month.", max: 31 },
  { key: "prayerAttendance", label: "Prayer meeting attendance", description: "Total attendance across those meetings (repeat attendance counts each time).", max: 100000 },
  { key: "breakfastMeetings", label: "Men's breakfasts held", description: "Count breakfasts actually held this month.", max: 31 },
  { key: "breakfastAttendance", label: "Breakfast attendance", description: "Total attendance across those breakfasts.", max: 100000 },
  { key: "sundayServices", label: "Sunday services counted", description: "Number of Sunday services included in the attendance count.", max: 31 },
  { key: "sundayAttendance", label: "Men's Sunday attendance", description: "Sum of men's attendances across the counted services; not unique men.", max: 100000 },
  { key: "fathersDayEvents", label: "Father's Day celebration weekends held", description: "Record 1 when the annual celebration weekend actually takes place.", max: 1 },
  { key: "fathersDayAttendance", label: "Father’s Day celebration attendance", description: "Total attendance across the celebration weekend; use the same counting method each year.", max: 100000 },
  { key: "engagedMen", label: "Men engaged this month", description: "Distinct men participating in a ministry activity; do not total across months.", max: 100000 },
  { key: "followUps", label: "Member follow-ups completed", description: "Count completed follow-up contacts; do not enter names.", max: 100000 },
] as const;

export const MEN_TARGETS = [
  { key: "prayerMeetings", label: "Prayer meetings", period: "annual", suggestion: 12, max: 366 },
  { key: "breakfastMeetings", label: "Breakfast gatherings", period: "annual", suggestion: 6, max: 366 },
  { key: "fathersDayEvents", label: "Father's Day celebration weekend", period: "annual", suggestion: 1, max: 1 },
  { key: "fathersDayAttendance", label: "Father’s Day celebration attendance", period: "annual", suggestion: null, max: 100000 },
  { key: "sundayAverage", label: "Average men per Sunday service", period: "monthly", suggestion: null, max: 100000 },
  { key: "prayerAverage", label: "Average attendance per prayer meeting", period: "monthly", suggestion: null, max: 100000 },
  { key: "breakfastAverage", label: "Average attendance per breakfast", period: "monthly", suggestion: null, max: 100000 },
  { key: "engagedMen", label: "Distinct men engaged", period: "monthly", suggestion: null, max: 100000 },
  { key: "followUps", label: "Follow-ups completed", period: "monthly", suggestion: null, max: 100000 },
] as const;

export type PerformanceValues = Record<string, number>;
export type PerformanceReport = {
  month: string; values: PerformanceValues; summary: string; blockers: string; nextSteps: string;
  status: "draft" | "submitted" | "reviewed"; revision: number;
};
export type PerformanceTarget = { values: PerformanceValues; revision: number };
export type MinistryPerformance = {
  ministryKey: string; planStatus: string | null; canReport: boolean; isOwner: boolean;
  targets: PerformanceTarget; reports: PerformanceReport[]; currentMonth: string;
};

export function performanceMonth(value: unknown): value is string {
  return typeof value === "string" && /^2027-(0[1-9]|1[0-2])$/.test(value);
}
export function churchCurrentMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit" }).formatToParts(date);
  return parts.find(p => p.type === "year")!.value + "-" + parts.find(p => p.type === "month")!.value;
}
export function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(month + "-01T00:00:00Z"));
}
type Field = { key: string; max: number };
/** Omitted fields mean unknown, never zero. Reject arbitrary keys, floats, negative
 * values and coercion. No private member data is accepted in numeric fields. */
export function parsePerformanceValues(input: unknown, fields: readonly Field[]): PerformanceValues | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const entries = Object.entries(input);
  const output: PerformanceValues = {};
  for (const [key, value] of entries) {
    const f = fields.find(field => field.key === key);
    if (!f || typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > f.max) return null;
    output[key] = value;
  }
  return output;
}
export function validateMenReport(values: PerformanceValues): string | null {
  for (const [count, attendance] of [["prayerMeetings","prayerAttendance"],["breakfastMeetings","breakfastAttendance"],["sundayServices","sundayAttendance"],["fathersDayEvents","fathersDayAttendance"]]) {
    if ((values[count] === undefined) !== (values[attendance] === undefined)) return "Enter each meeting or service count together with its total attendance, or leave both unknown.";
    if (values[count] === 0 && (values[attendance] ?? 0) > 0) return "Attendance cannot be positive when no corresponding meetings or services were held.";
  }
  return null;
}
export function monthlyActual(values: PerformanceValues, key: string): number | null {
  const pairs: Record<string, [string, string]> = { sundayAverage: ["sundayServices", "sundayAttendance"], prayerAverage: ["prayerMeetings", "prayerAttendance"], breakfastAverage: ["breakfastMeetings", "breakfastAttendance"] };
  if (pairs[key]) {
    const [count, attendance] = pairs[key];
    return values[count] > 0 && values[attendance] !== undefined ? values[attendance] / values[count] : null;
  }
  return values[key] ?? null;
}
export function submittedReports(reports: readonly PerformanceReport[]) {
  return reports.filter(r => r.status === "submitted" || r.status === "reviewed");
}
export function annualActual(reports: readonly PerformanceReport[], key: string) {
  const available = submittedReports(reports).filter(report => report.values[key] !== undefined);
  return { actual: available.length ? available.reduce((sum, r) => sum + r.values[key], 0) : null, months: available.length };
}
export function targetComparison(actual: number | null, target: number | undefined) {
  if (target === undefined) return "Target not set";
  if (actual === null) return "Not reported";
  return actual >= target ? "Target reached" : "Below target";
}
export function reportActionAllowed(status: PerformanceReport["status"] | null, action: string, owner: boolean) {
  if (owner) return status === "submitted" && (action === "review" || action === "return");
  return (status === null || status === "draft") && (action === "save-draft" || action === "submit");
}
