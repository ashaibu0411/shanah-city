import { FIRST_OFFICIAL_REPORT_MONTH, isOfficialReportMonth, assertEditableOfficialReportMonth, type MinistryReportSummary, isCovenantOrZncfReportGroup } from "@/lib/ministry-report-types";
import { useDatabase } from "@/lib/use-database";
import * as ministryReportDb from "@/lib/stores/ministry-report-db";
import * as ministryReportJson from "@/lib/stores/ministry-report-json";

const store = () => (useDatabase() ? ministryReportDb : ministryReportJson);

export async function listMinistryReports(
  options?: Parameters<typeof ministryReportJson.listMinistryReports>[0],
) {
  if (options?.reportMonth && !isOfficialReportMonth(options.reportMonth)) return [];
  if (options?.until && options.until < FIRST_OFFICIAL_REPORT_MONTH) return [];
  const since = options?.since && options.since > FIRST_OFFICIAL_REPORT_MONTH ? options.since : FIRST_OFFICIAL_REPORT_MONTH;
  const reports = await store().listMinistryReports({ ...options, since });
  return reports.filter(report => isOfficialReportMonth(report.reportMonth) && !isCovenantOrZncfReportGroup({ id: report.groupId, name: report.groupName }));
}

export const getMinistryReport = (reportMonth: string, groupId: string) =>
  store().getMinistryReport(reportMonth, groupId);

export const saveMinistryReport = (
  input: Parameters<typeof ministryReportJson.saveMinistryReport>[0],
) => {
  assertEditableOfficialReportMonth(input.reportMonth);
  return store().saveMinistryReport(input);
};

export const reviewMinistryReport = (
  input: Parameters<typeof ministryReportJson.reviewMinistryReport>[0],
) => {
  assertEditableOfficialReportMonth(input.reportMonth);
  return store().reviewMinistryReport(input);
};

export async function summarizeMinistryReports(reportMonth: string): Promise<MinistryReportSummary> {
  if (!isOfficialReportMonth(reportMonth)) return { reportMonth, total: 0, submitted: 0, reviewed: 0, missing: 0, groups: [] };
  return store().summarizeMinistryReports(reportMonth);
}
