import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { acknowledgmentBody, chooseAcknowledgment, smsThankYouBody } from "../src/lib/finance-team/acknowledgments";
import { planCorrection } from "../src/lib/finance-team/corrections";
import { classifySubmission, initialEntryStatus, validateContributionDraft } from "../src/lib/finance-team/entry";
import { buildReportPdf, buildReportSpreadsheet } from "../src/lib/finance-team/exports";
import { canonicalFundKey, fundLabel, validateCustomFund } from "../src/lib/finance-team/funds";
import { centsFromInput, centsFromLegacyFloat, formatCents } from "../src/lib/finance-team/money";
import { denverWeek, periodRange } from "../src/lib/finance-team/periods";
import { financePreviewWritesBlocked } from "../src/lib/finance-team/preview";
import { reconcileBatch } from "../src/lib/finance-team/reconciliation";
import { buildContributionReport } from "../src/lib/finance-team/reports";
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
  assert.equal(fundLabel("tithe"), "Tithes");
  assert.equal(fundLabel("special"), "Special Seed");
  assert.equal(fundLabel("missions"), "Missions & Outreach");
  assert.equal(validateCustomFund({ key: "tithe", label: "Duplicate" }), "That fund already exists.");
  assert.equal(validateCustomFund({ key: "youth_outreach", label: "Youth Outreach" }), null);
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
  assert.equal(week.netCents, week.grossCents - 300);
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
  assert.equal(allowsFinanceAction({ roles: [], isAdmin: true, action: "manage_team" }), true);
  assert.equal(canIndependentlyApprove("reviewer", "counter"), true);
  assert.equal(canIndependentlyApprove("counter", "counter"), false);
});

test("acknowledgments pick one channel and never include an amount in text or SMS", () => {
  assert.equal(chooseAcknowledgment({ donorKind: "member", preference: "auto", hasEmail: true, smsAllowed: true }).channel, "in_app");
  assert.equal(chooseAcknowledgment({ donorKind: "non_app", preference: "auto", hasEmail: true, smsAllowed: true }).channel, "email");
  assert.equal(chooseAcknowledgment({ donorKind: "non_app", preference: "sms", hasEmail: false, smsAllowed: false }).reason, "sms_not_allowed");
  assert.equal(chooseAcknowledgment({ donorKind: "anonymous", preference: "auto", hasEmail: false, smsAllowed: false }).channel, "none");
  assert.equal(acknowledgmentBody().includes("$"), false);
  assert.equal(smsThankYouBody().includes("STOP"), true);
  assert.equal(smsThankYouBody().includes("$"), false);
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
  assert.match(statement.language, /Review this draft/);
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

test("the migration only adds finance storage", () => {
  const sql = readFileSync(new URL("../prisma/migrations/20261205160000_finance_team_workspace_v1/migration.sql", import.meta.url), "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS "amountCents"/);
  assert.doesNotMatch(sql, /DROP TABLE "GivingRecord"/);
  assert.doesNotMatch(sql, /DROP TABLE "FinanceWeeklySheet"/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "FinanceContribution"/);
});
