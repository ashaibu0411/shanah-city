/**
 * End-to-end finance workflow against an isolated database.
 * Refuses to run unless FINANCE_ISOLATED_DATABASE_URL and FINANCE_ISOLATED_BRANCH are set.
 * Does not read .env over those values. Prints totals only, never donor names.
 */
import assert from "node:assert/strict";

const isolatedUrl = process.env.FINANCE_ISOLATED_DATABASE_URL?.trim();
const branchId = process.env.FINANCE_ISOLATED_BRANCH?.trim();
if (!isolatedUrl || !branchId?.startsWith("br-")) {
  console.error("Refusing to run. Set FINANCE_ISOLATED_DATABASE_URL and FINANCE_ISOLATED_BRANCH=br-...");
  process.exit(1);
}
process.env.DATABASE_URL = isolatedUrl;
process.env.DIRECT_URL = isolatedUrl;
delete process.env.DIRECT_DATABASE_URL;
delete process.env.VERCEL_ENV;
delete process.env.MARRIAGE_E2E_ISOLATED;

const prefix = "finrev241";
const serviceDate = "2099-06-07";

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { denverWeek } = await import("../src/lib/finance-team/periods");
  const { normalizeProcessorAmounts } = await import("../src/lib/finance-team/history");
  const {
    approveServiceCount,
    contributionReport,
    draftStatement,
    recordContribution,
    saveServiceCount,
  } = await import("../src/lib/finance-team/workspace-server");
  const week = denverWeek(serviceDate);
  assert.equal(week.endSunday, serviceDate);

  const now = new Date();
  const director = actor("director", ["director"]);
  const counter = actor("counter", ["counter"]);
  const viewer = actor("viewer", ["viewer"]);

  await prisma.user.createMany({
    data: [director, counter, viewer, actor("member", [])].map((person) => ({
      id: person.user.id,
      name: person.user.name,
      displayName: person.user.displayName,
      email: person.user.email,
      campusId: "colorado",
      role: "member",
      passwordHash: "isolated-review-not-a-login",
      createdAt: now,
      updatedAt: now,
    })),
  });
  await prisma.delegatedPermission.createMany({
    data: [
      { userId: director.user.id, permission: "finance.director", grantedBy: director.user.id },
      { userId: counter.user.id, permission: "finance.counter", grantedBy: director.user.id },
      { userId: viewer.user.id, permission: "finance.viewer", grantedBy: director.user.id },
    ],
  });

  const historical = await prisma.financeWeeklySheet.findMany({
    where: { status: "submitted" },
    orderBy: { weekEnding: "desc" },
    take: 4,
    select: { weekEnding: true, totalAmount: true },
  });
  console.log("historical weeks", historical.length);
  for (const sheet of historical) {
    const range = denverWeek(sheet.weekEnding);
    const report = await contributionReport(director, range.startMonday, range.endSunday);
    console.log(JSON.stringify({
      weekEnding: sheet.weekEnding,
      sheetDollars: sheet.totalAmount,
      reportGrossCents: report.grossCents,
      reportNetCents: report.netCents,
      reportRefundCents: report.refundCents,
    }));
  }

  const reversals = await prisma.givingRecord.findMany({
    where: { source: { in: ["stripe", "anedot"] }, effectiveAmount: { not: null } },
    select: { amount: true, effectiveAmount: true, source: true },
    take: 20,
  });
  const partials = reversals.filter((row) => row.effectiveAmount != null && row.effectiveAmount < row.amount);
  console.log("processor rows sampled", reversals.length, "partial or full reversals", partials.length);
  for (const row of partials.slice(0, 5)) {
    const amounts = normalizeProcessorAmounts({ amount: row.amount, effectiveAmount: row.effectiveAmount });
    assert.equal(amounts.grossCents, Math.round(row.amount * 100));
    assert.equal(amounts.refundCents, Math.round(row.amount * 100) - Math.round((row.effectiveAmount ?? row.amount) * 100));
    assert.ok(amounts.netCents >= 0 || amounts.refundCents > 0);
    console.log(JSON.stringify({ source: row.source, grossCents: amounts.grossCents, refundCents: amounts.refundCents, netCents: amounts.netCents }));
  }

  await prisma.financeWeeklySheet.create({
    data: {
      id: `${prefix}-sheet`,
      weekEnding: week.endSunday,
      lines: [
        { fund: "offering", method: "cash", amount: 1000 },
        { fund: "tithe", method: "check", amount: 100 },
      ],
      totalAmount: 1100,
      status: "submitted",
      createdBy: director.user.id,
      createdByName: director.user.name,
      createdAt: now,
      updatedAt: now,
    },
  });
  await prisma.givingRecord.create({
    data: {
      id: `${prefix}-stripe`,
      donorName: "Synthetic processor",
      amount: 100,
      effectiveAmount: 50,
      fund: "tithe",
      method: "card",
      givenOn: serviceDate,
      source: "stripe",
      recordedBy: director.user.id,
      recordedByName: director.user.name,
      createdAt: now,
      updatedAt: now,
    },
  });

  const count = await saveServiceCount(counter, {
    serviceDate,
    serviceKey: "sunday_celebration",
    lines: [{ fundKey: "offering", method: "cash", amountCents: 80000 }],
    denominations: { "10000": 8 },
    submit: true,
  });
  const savedDraft = await saveServiceCount(counter, {
    serviceDate: "2099-06-14",
    serviceKey: "sunday_celebration",
    lines: [{ fundKey: "tithe", method: "cash", amountCents: 2500 }],
    submit: false,
  });
  assert.equal(savedDraft.status, "draft");
  const reloaded = await prisma.financeServiceCount.findUnique({ where: { id: savedDraft.id } });
  assert.equal((reloaded?.lines as { amountCents: number }[])[0]?.amountCents, 2500);

  const gift = await recordContribution(director, {
    idempotencyKey: `${prefix}-gift`,
    donorKind: "member",
    userId: `${prefix}-member`,
    donorName: "Wrong typed name",
    donorEmail: "wrong@example.com",
    amountCents: 50000,
    method: "cash",
    givenOn: serviceDate,
    allocations: [{ fundKey: "offering", amountCents: 50000 }],
    acknowledgmentPreference: "none",
  }, { requestedStatus: "verified", serviceCountId: count.id });
  assert.equal(gift?.donorName, "Synthetic Member");
  assert.equal(gift?.donorEmail, `${prefix}-member@example.com`);
  assert.equal(gift?.serviceCountId, count.id);

  await assert.rejects(() => recordContribution(viewer, {
    idempotencyKey: `${prefix}-denied`,
    donorKind: "anonymous",
    donorName: "Anonymous",
    amountCents: 100,
    method: "cash",
    givenOn: serviceDate,
    allocations: [{ fundKey: "offering", amountCents: 100 }],
  }, {}), /Finance permission/);

  await approveServiceCount(director, count.id);
  const report = await contributionReport(director, week.startMonday, week.endSunday);
  assert.equal(report.grossCents, 120000);
  assert.equal(report.refundCents, 5000);
  assert.ok(report.namedCents >= 50000);
  assert.ok(report.grossCents < 190000);

  const statement = await draftStatement(director, {
    donorName: "Ignored",
    userId: `${prefix}-member`,
    email: `${prefix}-member@example.com`,
    start: week.startMonday,
    end: week.endSunday,
  });
  assert.equal(statement.issue.status, "draft");
  assert.equal(statement.statement.totalCents, 50000);

  console.log(JSON.stringify({
    isolatedBranch: branchId,
    countedCashCents: 80000,
    namedCashInsideCountCents: 50000,
    weekGrossCents: report.grossCents,
    namedCents: report.namedCents,
    refundCents: report.refundCents,
    statementCents: statement.statement.totalCents,
    statementStatus: statement.issue.status,
  }));
}

function actor(role: string, roles: ("director" | "counter" | "viewer")[]) {
  const id = `${prefix}-${role}`;
  return {
    user: {
      id,
      name: role === "member" ? "Synthetic Member" : `Synthetic ${role}`,
      displayName: role === "member" ? "Synthetic Member" : null,
      email: `${id}@example.com`,
      campusId: "colorado",
      role: "member",
    },
    isAdmin: false,
    roles,
  };
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(async () => {
  const { prisma } = await import("../src/lib/db");
  const links = await prisma.financeContributionAllocation.findMany({
    where: { contribution: { idempotencyKey: { startsWith: prefix } } },
    select: { givingRecordId: true },
  }).catch(() => []);
  const linkedIds = links.map((link) => link.givingRecordId).filter((value): value is string => Boolean(value));
  await prisma.financeStatementIssue.deleteMany({ where: { donorKey: { contains: prefix } } }).catch(() => undefined);
  await prisma.financeAcknowledgment.deleteMany({ where: { contribution: { idempotencyKey: { startsWith: prefix } } } }).catch(() => undefined);
  await prisma.givingRecord.deleteMany({ where: { OR: [{ id: { startsWith: prefix } }, { id: { in: linkedIds } }] } }).catch(() => undefined);
  await prisma.financeContributionAllocation.deleteMany({ where: { contribution: { idempotencyKey: { startsWith: prefix } } } }).catch(() => undefined);
  await prisma.financeAdjustment.deleteMany({ where: { contribution: { idempotencyKey: { startsWith: prefix } } } }).catch(() => undefined);
  await prisma.financeAuditEvent.deleteMany({ where: { actorId: { startsWith: prefix } } }).catch(() => undefined);
  await prisma.financeContribution.deleteMany({ where: { idempotencyKey: { startsWith: prefix } } }).catch(() => undefined);
  await prisma.financeServiceCount.deleteMany({ where: { countedByUserId: { startsWith: prefix } } }).catch(() => undefined);
  await prisma.financeWeeklySheet.deleteMany({ where: { OR: [{ id: { startsWith: prefix } }, { createdBy: { startsWith: prefix } }] } }).catch(() => undefined);
  await prisma.delegatedPermission.deleteMany({ where: { userId: { startsWith: prefix } } }).catch(() => undefined);
  await prisma.user.deleteMany({ where: { id: { startsWith: prefix } } }).catch(() => undefined);
  await prisma.$disconnect();
});
