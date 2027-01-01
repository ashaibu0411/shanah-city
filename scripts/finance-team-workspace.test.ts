import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { acknowledgmentBody, chooseAcknowledgment, financeAckDedupeKey, shouldAttemptAcknowledgment, smsThankYouBody } from "../src/lib/finance-team/acknowledgments";
import { composeOutboundSms } from "../src/lib/communications/sms-compose";
import { planCorrection } from "../src/lib/finance-team/corrections";
import { allocationError, classifySubmission, initialEntryStatus, memberReceiptIdentity, reportedIntentError, validateContributionDraft } from "../src/lib/finance-team/entry";
import { isTitheFund } from "../src/lib/covenant-partners/logic";
import { attachGiftsToLegacyBatches, donorIdentityKey, historicalManualGifts, legacySheetsAsBatches, normalizeProcessorAmounts } from "../src/lib/finance-team/history";
import { buildReportPdf, buildReportSpreadsheet } from "../src/lib/finance-team/exports";
import { canonicalFundKey, countableFunds, findCatalogFund, fundKeyFromLabel, fundLabel, isRestrictedFund, reorderCustomKeys, validateCustomFund } from "../src/lib/finance-team/funds";
import { centsFromInput, centsFromLegacyFloat, formatCents, sumCents } from "../src/lib/finance-team/money";
import { denverWeek, formatFinanceDate, formatFinanceDay, formatFinanceTimestamp, formatWeekLabel, periodRange } from "../src/lib/finance-team/periods";
import { financePreviewWritesBlocked } from "../src/lib/finance-team/preview";
import { cashDenominationCheck, reconcileBatch } from "../src/lib/finance-team/reconciliation";
import { buildContributionReport } from "../src/lib/finance-team/reports";
import { financeLoadIsCurrent, readServiceCounts, serviceCountStatusLabel, serviceCountView } from "../src/lib/finance-team/service-counts";
import { allowsFinanceAction, canIndependentlyApprove } from "../src/lib/finance-team/roles";
import { buildDonorStatement } from "../src/lib/finance-team/statements";
import { buildAppNavItems } from "../src/lib/use-app-nav-items";
import { mobilePrimaryNavTabs } from "../src/lib/mobile-primary-nav-tabs";

const member = { id: "member-1", name: "Ada Mensah", email: "ada@example.com", campusId: "colorado", role: "member" } as never;
const perms = {
  canWriteDevotions: false,
  canAccessWorshipPlanner: false,
  canAccessFrontLiners: false,
  canAccessKidsMinistry: false,
  canManageAdmin: false,
  canReviewMinistryReports: false,
  canAccessFinance: false,
  canAccessFinanceTeam: true,
  canAccessCouplesHub: false,
  canAccessMarriageCounselorAssignments: false,
  canAccessTemperamentShepherdingHub: false,
  canAccessAskShepherd: false,
  canModerateMiracleWall: false,
  canManageAttendance: false,
};

test("cents parsing does not use binary floating totals", () => {
  assert.equal(centsFromInput("10.10"), 1010);
  assert.equal(centsFromInput("800"), 80000);
  assert.equal(centsFromInput("10.105"), null);
  assert.equal(formatCents(80000), "$800.00");
  assert.equal(centsFromLegacyFloat(10.1), 1010);
});

test("historical fund keys resolve to the finance catalog", () => {
  assert.equal(canonicalFundKey("tithes"), "tithe");
  assert.equal(canonicalFundKey("pastor_appreciation"), "pastor_appreciation");
  assert.notEqual(canonicalFundKey("pastor_appreciation"), "other");
  assert.equal(fundLabel("pastor_appreciation"), "Pastor Appreciation");
  assert.equal(isRestrictedFund("pastor_appreciation"), true);
  assert.equal(fundLabel("tithe"), "Tithes");
  assert.equal(fundLabel("special"), "Special Seed");
  assert.equal(fundLabel("missions"), "Missions & Outreach");
  assert.equal(validateCustomFund({ key: "tithe", label: "Duplicate" }), "That fund already exists.");
  assert.equal(validateCustomFund({ key: "youth_outreach", label: "Youth Outreach" }), null);
  const catalog = countableFunds([
    { key: "youth", label: "Youth", restricted: false, aliases: ["youth"], system: false, active: true, sortOrder: 2 },
    { key: "old", label: "Old drive", restricted: false, aliases: ["old"], system: false, active: false, sortOrder: 1 },
  ]);
  assert.equal(catalog.some((fund) => fund.key === "building"), true);
  assert.equal(catalog.at(-1)?.key, "youth");
  assert.equal(catalog.some((fund) => fund.key === "old"), false);
  assert.equal(findCatalogFund("Building Fund")?.key, "building");
  assert.equal(fundKeyFromLabel("Youth outreach"), "youth_outreach");
  assert.deepEqual(reorderCustomKeys(["youth", "building_drive"], "building_drive", -1), ["building_drive", "youth"]);
});

test("named cash inside a larger count is not added twice", () => {
  const result = reconcileBatch(
    [
      { fundKey: "offering", method: "cash", amountCents: 80000 },
      { fundKey: "tithe", method: "stripe", amountCents: 20000 },
    ],
    [{ id: "gift-1", method: "cash", fundKey: "offering", amountCents: 50000, status: "verified" }],
  );
  assert.equal(result.incomeCents, 80000);
  assert.equal(result.namedCents, 50000);
  assert.equal(result.anonymousCents, 30000);
  assert.equal(result.processorExcludedCents, 20000);
  assert.equal(result.canFinalize, true);
  assert.notEqual(result.incomeCents, 130000);
});

test("a custom category inside an approved count is not added twice", () => {
  const report = buildContributionReport({
    start: "2026-12-01",
    end: "2026-12-07",
    gifts: [{
      id: "gift-youth",
      givenOn: "2026-12-06",
      method: "cash",
      fundKey: "youth",
      amountCents: 2500,
      donorKind: "member",
      serviceCountId: "count-1",
      status: "verified",
    }],
    batches: [{
      id: "count-1",
      serviceDate: "2026-12-06",
      serviceKey: "sunday_celebration",
      status: "approved",
      lines: [
        { fundKey: "building", method: "cash", amountCents: 10000 },
        { fundKey: "youth", method: "cash", amountCents: 4000 },
      ],
    }],
    processors: [],
  });
  assert.equal(report.byFund.building, 10000);
  assert.equal(report.byFund.youth, 4000);
  assert.equal(report.grossCents, 14000);
});

test("a count cannot be finalized over a discrepancy or pending gift", () => {
  const over = reconcileBatch(
    [{ fundKey: "offering", method: "cash", amountCents: 80000 }],
    [{ id: "gift-1", method: "cash", fundKey: "offering", amountCents: 90000, status: "verified" }],
  );
  assert.equal(over.canFinalize, false);
  assert.equal(over.discrepancyCents, 10000);
  const pending = reconcileBatch(
    [{ fundKey: "offering", method: "zelle", amountCents: 4000 }],
    [{ id: "gift-2", method: "zelle", fundKey: "tithe", amountCents: 4000, status: "pending" }],
  );
  assert.equal(pending.canFinalize, false);
  assert.equal(pending.pendingCents, 4000);
});

test("weekly monthly and annual reports use the ledger rather than saved totals", () => {
  const gifts = [
    { id: "cash", givenOn: "2026-12-06", method: "cash", fundKey: "offering", amountCents: 50000, donorKind: "member" as const, serviceCountId: "sunday", status: "verified" as const },
    { id: "app", givenOn: "2026-12-06", method: "cashapp", fundKey: "tithe", amountCents: 7500, donorKind: "non_app" as const, serviceCountId: "sunday", status: "verified" as const },
    { id: "anon", givenOn: "2026-03-01", method: "cash", fundKey: "offering", amountCents: 2000, donorKind: "anonymous" as const, status: "verified" as const },
  ];
  const batches = [{
    id: "sunday",
    serviceDate: "2026-12-06",
    serviceKey: "sunday_celebration",
    status: "approved" as const,
    lines: [
      { fundKey: "offering", method: "cash", amountCents: 80000 },
      { fundKey: "tithe", method: "cashapp", amountCents: 7500 },
    ],
  }];
  const processors = [{ givenOn: "2026-12-06", fundKey: "tithe", method: "stripe" as const, grossCents: 10000, feeCents: 300, refundCents: 0 }];
  const week = buildContributionReport({ start: "2026-12-01", end: "2026-12-07", gifts, batches, processors, restrictedFunds: ["tithe"] });
  assert.equal(week.grossCents, 80000 + 7500 + 10000);
  assert.equal(week.feeCents, 300);
  assert.equal(week.netCents, week.grossCents);
  assert.equal(week.anonymousCents, 30000);
  const year = buildContributionReport({ start: "2026-01-01", end: "2026-12-31", gifts, batches, processors });
  assert.equal(year.grossCents, week.grossCents + 2000);
  const month = periodRange("month", "2026-12-06");
  assert.deepEqual(month, { start: "2026-12-01", end: "2026-12-31" });
  const annual = periodRange("year", "2026-12-06");
  assert.deepEqual(annual, { start: "2026-01-01", end: "2026-12-31" });
});

test("duplicate keys replay and duplicate references are blocked", () => {
  const existing = [{ id: "gift-1", idempotencyKey: "key-1", method: "zelle", reference: "ZELLE-1001", amountCents: 4000, givenOn: "2026-12-06" }];
  assert.equal(classifySubmission(existing, existing[0]).kind, "replay");
  assert.equal(classifySubmission(existing, { ...existing[0], idempotencyKey: "key-2" }).kind, "duplicate_reference");
  assert.equal(classifySubmission(existing, { ...existing[0], idempotencyKey: "key-2", reference: "ZELLE-1002" }).kind, "new");
});

test("entry clerks cannot verify immediately and roles stay inside finance", () => {
  assert.equal(initialEntryStatus(false, "verified"), "pending");
  assert.equal(initialEntryStatus(true, "verified"), "verified");
  assert.equal(allowsFinanceAction({ roles: ["entry"], isAdmin: false, action: "approve" }), false);
  assert.equal(allowsFinanceAction({ roles: ["viewer"], isAdmin: false, action: "export" }), false);
  assert.equal(allowsFinanceAction({ roles: ["counter"], isAdmin: false, action: "record" }), false);
  assert.equal(allowsFinanceAction({ roles: [], isAdmin: true, action: "record" }), false);
  assert.equal(allowsFinanceAction({ roles: [], isAdmin: true, action: "manage_team" }), false);
  assert.equal(allowsFinanceAction({ roles: [], isAdmin: true, action: "manage_funds" }), false);
  assert.equal(allowsFinanceAction({ roles: ["counter"], isAdmin: false, action: "manage_funds" }), false);
  assert.equal(allowsFinanceAction({ roles: ["counter"], isAdmin: false, action: "count" }), true);
  assert.equal(allowsFinanceAction({ roles: ["counter"], isAdmin: false, action: "read" }), false);
  assert.equal(canIndependentlyApprove("reviewer", "counter"), true);
  assert.equal(canIndependentlyApprove("counter", "counter"), false);
});

test("acknowledgments pick one channel and never include an amount in text or SMS", () => {
  assert.equal(chooseAcknowledgment({ donorKind: "member", preference: "auto", hasEmail: true, smsAllowed: true }).channel, "in_app");
  assert.equal(chooseAcknowledgment({ donorKind: "non_app", preference: "auto", hasEmail: true, smsAllowed: true }).channel, "email");
  assert.equal(chooseAcknowledgment({ donorKind: "non_app", preference: "sms", hasEmail: false, smsAllowed: false }).reason, "sms_not_allowed");
  assert.equal(chooseAcknowledgment({ donorKind: "anonymous", preference: "auto", hasEmail: false, smsAllowed: false }).channel, "none");
  assert.equal(acknowledgmentBody().includes("$"), false);
  const outbound = composeOutboundSms(smsThankYouBody()).body;
  assert.equal((outbound.match(/Reply STOP to opt out\./g) ?? []).length, 1);
  assert.equal(outbound.includes("$"), false);
  assert.match(readFileSync("src/lib/finance-team/workspace-server.ts", "utf8"), /sendCategorySms\(\{[\s\S]*?body:\s*smsThankYouBody\(receipt\)/);
  assert.match(readFileSync("src/lib/communications/server.ts", "utf8"), /const composed = composeOutboundSms\(input\.body\)/);
});

test("corrections reverse instead of deleting and statements stay drafts", () => {
  const reversal = planCorrection({ originalCents: 15000, priorDeltaCents: 0, kind: "reversal" });
  assert.equal("error" in reversal, false);
  if (!("error" in reversal)) assert.equal(reversal.effectiveCents, 0);
  const statement = buildDonorStatement({
    donorName: "Ada Mensah",
    start: "2026-01-01",
    end: "2026-12-31",
    lines: [{ givenOn: "2026-12-06", fundKey: "tithe", method: "cash", amountCents: 15000 }],
  });
  assert.equal(statement.totalCents, 15000);
  assert.equal(statement.status, "draft");
  assert.match(statement.language, /A draft is not issued and is not sent until Finance approves it/);
});

test("split gifts must balance and anonymous gifts cannot carry contact details", () => {
  const error = validateContributionDraft({
    idempotencyKey: "split-1",
    donorKind: "member",
    userId: "member-1",
    donorName: "Ada Mensah",
    amountCents: 15000,
    method: "cash",
    givenOn: "2026-12-06",
    allocations: [
      { fundKey: "tithe", amountCents: 10000 },
      { fundKey: "offering", amountCents: 4000 },
    ],
  });
  assert.match(error ?? "", /add up/);
  const anonymous = validateContributionDraft({
    idempotencyKey: "anon-1",
    donorKind: "anonymous",
    donorName: "Anonymous",
    donorEmail: "secret@example.com",
    amountCents: 2000,
    method: "cash",
    givenOn: "2026-12-06",
    allocations: [{ fundKey: "offering", amountCents: 2000 }],
  });
  assert.match(anonymous ?? "", /contact/);
});

test("one Zelle payment can fund tithe, offering, and building without a second gift", () => {
  const lines = [
    { fundKey: "tithe", amountCents: 25000 },
    { fundKey: "offering", amountCents: 10000 },
    { fundKey: "building", amountCents: 15000 },
  ];
  assert.equal(allocationError(50000, lines), null);
  assert.equal(sumCents(lines.map((line) => line.amountCents)), 50000);
  const saved = validateContributionDraft({
    idempotencyKey: "zelle-500",
    donorKind: "member",
    userId: "member-1",
    donorName: "Ada Mensah",
    amountCents: 50000,
    method: "zelle",
    givenOn: "2026-12-06",
    allocations: lines,
  });
  assert.equal(saved, null);
  assert.match(allocationError(50000, [lines[0], { fundKey: "tithe", amountCents: 25000 }]) ?? "", /only once/);
  assert.match(allocationError(50000, [...lines, { fundKey: "missions", amountCents: 100 }]) ?? "", /exceed/);
  assert.match(allocationError(50000, [lines[0], { fundKey: "offering", amountCents: -1 }]) ?? "", /greater than zero/);
  const custom = validateContributionDraft({
    idempotencyKey: "custom-fund",
    donorKind: "member",
    userId: "member-1",
    donorName: "Ada Mensah",
    amountCents: 4000,
    method: "cash",
    givenOn: "2026-12-06",
    allocations: [{ fundKey: "youth_outreach", amountCents: 4000 }],
  }, [{ key: "youth_outreach", label: "Youth Outreach", restricted: false, aliases: ["youth_outreach"], system: false, active: true }]);
  assert.equal(custom, null);
  const report = buildContributionReport({
    start: "2026-12-01",
    end: "2026-12-07",
    gifts: lines.map((line, index) => ({
      id: `zelle-500:${index}`,
      givenOn: "2026-12-06",
      method: "zelle",
      fundKey: line.fundKey,
      amountCents: line.amountCents,
      donorKind: "member" as const,
      status: "verified" as const,
    })),
    batches: [],
    processors: [],
  });
  assert.equal(report.grossCents, 50000);
  assert.equal(report.byFund.tithe, 25000);
  assert.equal(report.byFund.offering, 10000);
  assert.equal(report.byFund.building, 15000);
  const counted = buildContributionReport({
    start: "2026-12-01",
    end: "2026-12-07",
    gifts: lines.map((line, index) => ({
      id: `zelle-500:${index}`,
      givenOn: "2026-12-06",
      method: "zelle",
      fundKey: line.fundKey,
      amountCents: line.amountCents,
      donorKind: "member" as const,
      status: "verified" as const,
      serviceCountId: "sunday",
    })),
    batches: [{
      id: "sunday",
      serviceDate: "2026-12-06",
      serviceKey: "sunday_celebration",
      status: "approved",
      lines: lines.map((line) => ({ fundKey: line.fundKey, method: "cash", amountCents: line.amountCents })),
    }],
    processors: [],
  });
  assert.equal(counted.grossCents, 50000);
  const statement = buildDonorStatement({
    donorName: "Ada Mensah",
    start: "2026-12-01",
    end: "2026-12-07",
    lines,
  });
  assert.equal(statement.totalCents, 50000);
  assert.equal(statement.lines.length, 3);
  const titheOnly = sumCents(lines.filter((line) => isTitheFund(line.fundKey)).map((line) => line.amountCents));
  assert.equal(titheOnly, 25000);
  const reversal = planCorrection({ originalCents: 50000, priorDeltaCents: 0, kind: "reversal" });
  assert.ok(!("error" in reversal));
  if (!("error" in reversal)) assert.equal(reversal.effectiveCents, 0);
  const form = readFileSync(new URL("../src/components/finance-team/FinanceWorkspace.tsx", import.meta.url), "utf8");
  assert.match(form, /Total Payment Received/);
  assert.match(form, /Add Another Fund/);
  assert.doesNotMatch(form, /Amount for this fund<input/);
});

test("Denver weeks run Monday through Sunday", () => {
  assert.deepEqual(denverWeek("2026-12-06"), { startMonday: "2026-11-30", endSunday: "2026-12-06" });
  assert.deepEqual(denverWeek("2026-12-04"), { startMonday: "2026-11-30", endSunday: "2026-12-06" });
});

test("pdf and excel exports contain the contribution figures", async () => {
  const report = buildContributionReport({
    start: "2026-12-01",
    end: "2026-12-07",
    gifts: [],
    batches: [],
    processors: [{ givenOn: "2026-12-06", fundKey: "tithe", method: "stripe", grossCents: 10000, feeCents: 300, refundCents: 200 }],
  });
  const pdf = Buffer.from(await buildReportPdf(report));
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  const sheet = buildReportSpreadsheet(report);
  assert.match(sheet, /Excel.Sheet/);
  assert.match(sheet, /\$100\.00/);
  assert.match(sheet, /not a complete accounting statement/);
});

test("preview deployments are blocked from finance writes", () => {
  const previous = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  assert.equal(financePreviewWritesBlocked(), true);
  process.env.VERCEL_ENV = "production";
  assert.equal(financePreviewWritesBlocked(), false);
  process.env.VERCEL_ENV = previous;
});

test("finance navigation is separate from admin and the bottom tabs", () => {
  const items = buildAppNavItems(member, perms);
  assert.equal(items.some((item) => item.href === "/finance"), true);
  assert.equal(items.some((item) => item.href === "/admin"), false);
  assert.equal(mobilePrimaryNavTabs.some((tab) => tab.href === "/finance"), false);
});

test("processor refunds use the original amount as gross", () => {
  const partial = normalizeProcessorAmounts({ amount: 100, effectiveAmount: 50, feeCents: 290 });
  assert.equal(partial.grossCents, 10000);
  assert.equal(partial.refundCents, 5000);
  assert.equal(partial.netCents, 4710);
  const full = normalizeProcessorAmounts({ amount: 100, effectiveAmount: 0, feeCents: 0 });
  assert.equal(full.grossCents, 10000);
  assert.equal(full.refundCents, 10000);
  assert.equal(full.netCents, 0);
  const untouched = normalizeProcessorAmounts({ amount: 40, effectiveAmount: null, feeCents: 120 });
  assert.equal(untouched.grossCents, 4000);
  assert.equal(untouched.refundCents, 0);
  assert.equal(untouched.netCents, 3880);
});

test("legacy weekly sheets stay in reports without counting the same cash twice", () => {
  const batches = legacySheetsAsBatches(
    [{ id: "sheet-1", weekEnding: "2026-12-06", status: "submitted", lines: [{ fund: "offering", method: "cash", amount: 800 }] }],
    [],
  );
  assert.equal(batches[0]?.lines[0]?.amountCents, 80000);
  const covered = legacySheetsAsBatches(
    [{ id: "sheet-1", weekEnding: "2026-12-06", status: "submitted", lines: [{ fund: "offering", method: "cash", amount: 800 }] }],
    [{ serviceDate: "2026-12-06", status: "approved", lines: [{ fundKey: "offering", method: "cash", amountCents: 80000 }] }],
  );
  assert.equal(covered.length, 0);
  const gifts = historicalManualGifts(
    [{ id: "old-1", userId: "member-1", donorName: "Ada Mensah", amount: 500, fund: "offering", method: "cash", givenOn: "2026-12-06", source: "manual" }],
    new Set(),
  );
  const attached = attachGiftsToLegacyBatches(gifts, batches);
  assert.equal(attached[0]?.serviceCountId, "sheet:sheet-1");
  const report = buildContributionReport({
    start: "2026-11-30",
    end: "2026-12-06",
    gifts: attached,
    batches,
    processors: [],
  });
  assert.equal(report.grossCents, 80000);
});

test("a Sunday count keeps the rest of the historical week and does not add the same gift twice", () => {
  const service = {
    id: "count-sun",
    serviceDate: "2026-12-06",
    serviceKey: "sunday_celebration",
    status: "approved" as const,
    lines: [{ fundKey: "offering", method: "cash", amountCents: 80000 }],
  };
  const remainder = legacySheetsAsBatches(
    [{
      id: "sheet-1",
      weekEnding: "2026-12-06",
      status: "submitted",
      lines: [
        { fund: "offering", method: "cash", amount: 1000 },
        { fund: "tithe", method: "check", amount: 100 },
      ],
    }],
    [service],
  );
  assert.equal(remainder[0]?.lines.find((line) => line.fundKey === "offering")?.amountCents, 20000);
  assert.equal(remainder[0]?.lines.find((line) => line.method === "check")?.amountCents, 10000);
  const gifts = historicalManualGifts(
    [
      { id: "sun", userId: "member-1", donorName: "Ada Mensah", amount: 500, fund: "offering", method: "cash", givenOn: "2026-12-06", source: "manual" },
      { id: "fri", userId: "member-2", donorName: "Ruth Boateng", amount: 40, fund: "tithe", method: "check", givenOn: "2026-12-04", source: "manual" },
    ],
    new Set(),
  );
  const attached = attachGiftsToLegacyBatches(gifts, [service, ...remainder]);
  assert.equal(attached.find((gift) => gift.id === "history:sun")?.serviceCountId, "count-sun");
  assert.equal(attached.find((gift) => gift.id === "history:fri")?.serviceCountId, "sheet:sheet-1");
  const report = buildContributionReport({
    start: "2026-11-30",
    end: "2026-12-06",
    gifts: attached,
    batches: [service, ...remainder],
    processors: [],
  });
  assert.equal(report.grossCents, 110000);
  const nextWeek = buildContributionReport({
    start: "2026-12-07",
    end: "2026-12-13",
    gifts: attached,
    batches: [service, ...remainder],
    processors: [],
  });
  assert.equal(nextWeek.grossCents, 0);
});

test("the week total uses the full report, not the eight most recent gifts", () => {
  const gifts = Array.from({ length: 12 }, (_, index) => ({
    id: `gift-${index}`,
    givenOn: "2026-12-06",
    method: "cash",
    fundKey: "offering",
    amountCents: 1000,
    donorKind: "member" as const,
    status: "verified" as const,
  }));
  const report = buildContributionReport({ start: "2026-11-30", end: "2026-12-06", gifts, batches: [], processors: [] });
  const recentEight = gifts.slice(0, 8).reduce((total, gift) => total + gift.amountCents, 0);
  assert.equal(report.grossCents, 12000);
  assert.notEqual(report.grossCents, recentEight);
  assert.equal(formatWeekLabel("2026-11-30", "2026-12-06"), "Nov 30–Dec 6, 2026");
  assert.equal(formatWeekLabel("2026-12-07", "2026-12-13"), "Dec 7–13, 2026");
  assert.equal(formatFinanceDate("2026-12-07"), "12/07/2026");
  assert.equal(formatFinanceDay("2026-12-07"), "Dec 7, 2026");
  assert.equal(formatFinanceTimestamp("2026-12-07T23:26:13.000Z"), "Dec 7, 2026 · 4:26 PM");
  assert.notEqual(formatWeekLabel("2026-12-07", "2026-12-13"), formatWeekLabel("2026-11-30", "2026-12-06"));
});

test("a selected member's receipt name comes from the member record", () => {
  const identity = memberReceiptIdentity({ name: "Ada Mensah", displayName: "Ada M.", email: "Ada@Example.com", phone: "3035550100" });
  assert.equal("error" in identity, false);
  if (!("error" in identity)) {
    assert.equal(identity.donorName, "Ada M.");
    assert.equal(identity.donorEmail, "ada@example.com");
  }
});

test("cash denominations must match the cash lines unless a variance is approved", () => {
  const mismatch = cashDenominationCheck({
    lines: [{ fundKey: "offering", method: "cash", amountCents: 80000 }],
    denominations: { "10000": 2, "2000": 2 },
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.cashCents, 80000);
  assert.equal(mismatch.denominationCents, 24000);
  const approved = cashDenominationCheck({
    lines: [{ fundKey: "offering", method: "cash", amountCents: 80000 }],
    denominations: { "10000": 2, "2000": 2 },
    varianceApproved: true,
  });
  assert.equal(approved.ok, true);
});

test("a reported payment must match the member, method, amount, and fund", () => {
  const intent = { userId: "member-1", amount: 40, methodKey: "zelle", fund: "tithe", status: "pending_finance", matchedRecordId: null };
  const draft = {
    idempotencyKey: "intent-1",
    donorKind: "member" as const,
    userId: "member-1",
    donorName: "Ada Mensah",
    amountCents: 4000,
    method: "zelle",
    givenOn: "2026-12-06",
    allocations: [{ fundKey: "tithe", amountCents: 4000 }],
  };
  assert.equal(reportedIntentError({ intent, draft }), null);
  assert.match(reportedIntentError({ intent, draft: { ...draft, method: "cash" } }) ?? "", /method/);
  assert.match(reportedIntentError({ intent: { ...intent, status: "matched", matchedRecordId: "rec-1" }, draft }) ?? "", /already verified/);
});

test("acknowledgments retry a failed delivery and keep one inbox row per gift", () => {
  assert.equal(shouldAttemptAcknowledgment("failed", 0), true);
  assert.equal(shouldAttemptAcknowledgment("queued", 0), true);
  assert.equal(shouldAttemptAcknowledgment("delivered", 0), false);
  assert.equal(shouldAttemptAcknowledgment("delivered", 1), false);
  assert.equal(financeAckDedupeKey("gift-1"), "finance-ack:gift-1");
  assert.equal(donorIdentityKey({ userId: "member-1", email: "ada@example.com" }), "member:member-1");
  assert.equal(donorIdentityKey({ email: "Ada@Example.com" }), "email:ada@example.com");
  assert.equal(donorIdentityKey({}), null);
});

test("an empty service-count payload stays a visible page state", () => {
  assert.deepEqual(readServiceCounts(undefined), []);
  assert.deepEqual(readServiceCounts({ counts: [] }), []);
  assert.equal(serviceCountView({ counts: undefined, loading: true, error: null }).kind, "loading");
  assert.equal(serviceCountView({ counts: [], loading: false, error: null }).kind, "empty");
  assert.equal(serviceCountView({ counts: [], sheets: [{ id: "sheet-1", weekEnding: "2026-08-16", status: "submitted" }], loading: false, error: null }).kind, "empty");
  assert.equal(serviceCountView({ counts: [], loading: false, error: "Unable to load finance." }).kind, "error");
  const listed = serviceCountView({
    counts: [
      { id: "draft-1", serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "draft", countedByName: "Jordan Cole" },
      { id: "done-1", serviceDate: "2026-11-22", serviceKey: "sunday_celebration", status: "approved" },
    ],
    loading: false,
    error: null,
  });
  assert.equal(listed.kind, "list");
  assert.equal(listed.counts[0]?.serviceDate, "2026-12-06");
  assert.equal(serviceCountStatusLabel(listed.counts[0]?.status ?? ""), "Draft");
  assert.equal(serviceCountStatusLabel("approved"), "Approved");
  assert.equal(serviceCountStatusLabel("submitted"), "Submitted");
  assert.equal(financeLoadIsCurrent(2, 4), false);
  assert.equal(financeLoadIsCurrent(4, 4), true);
});

test("the migration only adds finance storage", () => {
  const sql = readFileSync(new URL("../prisma/migrations/20261205160000_finance_team_workspace_v1/migration.sql", import.meta.url), "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "amountCents"/);
  assert.doesNotMatch(sql, /DROP TABLE "GivingRecord"/);
  assert.doesNotMatch(sql, /DROP TABLE "FinanceWeeklySheet"/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "FinanceContribution"/);
});
