/**
 * Covenant Partners workflow on an isolated database branch.
 * Refuses to run unless FINANCE_ISOLATED_DATABASE_URL and FINANCE_ISOLATED_BRANCH=br-... are set.
 * Prints totals only. Deletes its own rows afterward.
 */
import assert from "node:assert/strict";
import type { FinanceActor } from "../src/lib/finance-team/access-server";
import type { FinanceRole } from "../src/lib/finance-team/roles";

const isolatedUrl = process.env.FINANCE_ISOLATED_DATABASE_URL?.trim();
const branchId = process.env.FINANCE_ISOLATED_BRANCH?.trim();
if (!isolatedUrl || !branchId?.startsWith("br-")) {
  console.error("Refusing to run. Set FINANCE_ISOLATED_DATABASE_URL and FINANCE_ISOLATED_BRANCH=br-...");
  process.exit(1);
}
if (branchId === "br-shy-math-aujxfhs0") {
  console.error("Refusing to run on the production branch.");
  process.exit(1);
}
process.env.DATABASE_URL = isolatedUrl;
process.env.DIRECT_URL = isolatedUrl;
delete process.env.DIRECT_DATABASE_URL;
delete process.env.VERCEL_ENV;
delete process.env.MARRIAGE_E2E_ISOLATED;

const prefix = "covrev241";
const run = Date.now().toString(36);

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { contributionReport } = await import("../src/lib/finance-team/workspace-server");
  const {
    addCovenantCommitment,
    allocateCovenantGift,
    covenantOverview,
    covenantSettings,
    enrollCovenantPartner,
    processCovenantReminders,
    sendCovenantTest,
    getCovenantPartner,
    memberCovenant,
  } = await import("../src/lib/covenant-partners/server");
  const { FinanceAuthError } = await import("../src/lib/finance-team/access-server");

  const now = new Date();
  const director = actor("director");
  const viewer = actor("viewer");
  const member = actor("member");
  await prisma.user.createMany({
    data: [director, viewer, member].map((person) => ({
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
      { userId: viewer.user.id, permission: "finance.viewer", grantedBy: director.user.id },
    ],
  });

  let duplicateRejected = false;
  try {
    await enrollCovenantPartner(viewer, { inviteName: "Should Fail", startDate: "2099-08-01", userId: member.user.id });
  } catch (error) {
    duplicateRejected = error instanceof FinanceAuthError;
  }
  assert.equal(duplicateRejected, true);

  const enrolled = await enrollCovenantPartner(director, {
    userId: member.user.id,
    inviteName: "Typed Name",
    inviteEmail: "wrong@example.com",
    startDate: "2099-08-01",
    preferredDay: 5,
    amountCents: 25000,
    communityOptIn: false,
    smsConsent: false,
  });
  let second = false;
  try {
    await enrollCovenantPartner(director, { userId: member.user.id, inviteName: "Again", startDate: "2099-08-01" });
  } catch {
    second = true;
  }
  assert.equal(second, true);

  const firstGift = await prisma.givingRecord.create({
    data: gift(member, "a", 100, "2099-08-05"),
  });
  const secondGift = await prisma.givingRecord.create({
    data: gift(member, "b", 150, "2099-08-18"),
  });
  await allocateCovenantGift(director, { partnershipId: enrolled.id, givingRecordId: firstGift.id, periodKey: "2099-08" });
  await allocateCovenantGift(director, { partnershipId: enrolled.id, givingRecordId: secondGift.id, periodKey: "2099-08" });
  const view = await getCovenantPartner(director, enrolled.id, "2099-08");
  assert.equal(view.month.receivedCents, 25000);
  assert.equal(view.month.remainingCents, 0);
  assert.equal(view.month.fulfillment, "fulfilled");
  const own = await memberCovenant(member.user.id);
  assert.equal(own?.fullName, "Synthetic Member");
  const other = await memberCovenant(director.user.id);
  assert.equal(other, null);

  const report = await contributionReport(director, "2099-08-01", "2099-08-31");
  assert.equal(report.grossCents, 25000);
  const overview = await covenantOverview(director, "2099-08");
  const ours = overview.actualCents;
  assert.ok(ours >= 25000);
  assert.equal(report.grossCents, 25000);

  await prisma.givingRecord.update({ where: { id: secondGift.id }, data: { effectiveAmount: 0 } });
  await allocateCovenantGift(director, { partnershipId: enrolled.id, givingRecordId: secondGift.id });
  const afterRefund = await getCovenantPartner(director, enrolled.id, "2099-08");
  assert.equal(afterRefund.month.receivedCents, 10000);
  assert.equal(afterRefund.month.fulfillment, "partial");
  const flagged = await prisma.covenantPartnership.findUnique({ where: { id: enrolled.id } });
  assert.equal(flagged?.reversalReview, true);
  const reminders = await prisma.covenantMessage.count({ where: { partnershipId: enrolled.id, kind: { in: ["gentle", "personalized", "month_end"] }, status: "sent" } });
  assert.equal(reminders, 0);

  await addCovenantCommitment(director, enrolled.id, 30000, "2099-09-01", "Future change");
  const august = await covenantOverview(director, "2099-08");
  const septemberPartner = await prisma.covenantPartnership.findUnique({ where: { id: enrolled.id }, include: { commitments: true, allocations: true } });
  assert.ok(septemberPartner);
  const { commitmentOn } = await import("../src/lib/covenant-partners/logic");
  assert.equal(commitmentOn(septemberPartner.commitments, "2099-08-31"), 25000);
  assert.equal(commitmentOn(septemberPartner.commitments, "2099-09-30"), 30000);
  void august;

  const settings = await covenantSettings();
  assert.equal(settings.automation, false);
  const reminderRun = await processCovenantReminders(new Date("2099-08-10T16:00:00Z"));
  assert.equal(reminderRun.automation, false);
  const sentAfterCron = await prisma.covenantMessage.count({ where: { partnershipId: enrolled.id, status: "sent" } });
  assert.equal(sentAfterCron, 0);
  const testMessage = await sendCovenantTest(director, "gentle");
  assert.equal(testMessage.ok, true);
  assert.equal(/\$\s*\d/.test(testMessage.body), false);
  const inbox = await prisma.pushInboxItem.findFirst({ where: { userId: director.user.id, title: "Covenant message preview" } });
  assert.ok(inbox);
  const afterReport = await contributionReport(director, "2099-08-01", "2099-08-31");
  assert.equal(afterReport.grossCents, 10000);

  console.log(JSON.stringify({
    branchId,
    receivedBeforeRefundCents: 25000,
    churchGrossBeforeRefundCents: report.grossCents,
    receivedAfterRefundCents: afterRefund.month.receivedCents,
    churchGrossAfterRefundCents: afterReport.grossCents,
    remindersSent: reminders,
    cronSent: reminderRun.sent,
    testRecipient: director.user.id,
    automation: settings.automation,
  }));
}

function actor(role: FinanceRole | "member"): FinanceActor {
  return {
    isAdmin: false,
    roles: role === "member" ? [] : [role],
    user: {
      id: `${prefix}-${role}`,
      name: role === "member" ? "Synthetic Member" : `Synthetic ${role}`,
      displayName: role === "member" ? "Synthetic Member" : `Synthetic ${role}`,
      email: `${prefix}-${role}@example.com`,
    } as FinanceActor["user"],
  };
}

function gift(member: FinanceActor, suffix: string, dollars: number, givenOn: string) {
  const now = new Date();
  return {
    id: `${prefix}-gift-${suffix}-${run}`,
    userId: member.user.id,
    donorName: "Wrong typed name",
    donorEmail: "wrong@example.com",
    amount: dollars,
    amountCents: dollars * 100,
    effectiveAmount: dollars,
    currency: "USD",
    fund: "tithe",
    method: "cash",
    givenOn,
    source: "manual",
    recordedBy: `${prefix}-director`,
    recordedByName: "Synthetic director",
    createdAt: now,
    updatedAt: now,
  };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(async () => {
  if (!process.env.DATABASE_URL) return;
  const { prisma } = await import("../src/lib/db");
  const partners = await prisma.covenantPartnership.findMany({ where: { id: { startsWith: "cov-" } , userId: { startsWith: prefix } }, select: { id: true } });
  const ids = partners.map((partner) => partner.id);
  if (ids.length) {
    await prisma.financeAuditEvent.deleteMany({ where: { OR: [{ entityId: { in: ids } }, { actorId: { startsWith: prefix } }] } });
    await prisma.covenantMessage.deleteMany({ where: { partnershipId: { in: ids } } });
    await prisma.covenantAllocation.deleteMany({ where: { partnershipId: { in: ids } } });
    await prisma.covenantCommitment.deleteMany({ where: { partnershipId: { in: ids } } });
    await prisma.covenantPartnership.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.givingRecord.deleteMany({ where: { id: { startsWith: `${prefix}-gift-` } } });
  await prisma.pushInboxItem.deleteMany({ where: { userId: { startsWith: prefix } } });
  await prisma.delegatedPermission.deleteMany({ where: { userId: { startsWith: prefix } } });
  await prisma.user.deleteMany({ where: { id: { startsWith: prefix } } });
  const left = await prisma.user.count({ where: { id: { startsWith: prefix } } });
  console.log(JSON.stringify({ cleanedUsers: left }));
  await prisma.$disconnect();
});
