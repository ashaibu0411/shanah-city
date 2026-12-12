import assert from "node:assert/strict";

const databaseUrl = process.env.MERGE_TEST_DATABASE_URL?.trim();
if (!databaseUrl) {
  console.log("person merge isolated skipped");
  process.exit(0);
}
if (databaseUrl.includes("ep-young-glade-auv3jgsb")) {
  throw new Error("Refusing to run the merge test against the production database.");
}

process.env.DATABASE_URL = databaseUrl;

async function main() {
  const { prisma } = await import("../src/lib/db.ts");
  const { mergeMemberAccounts } = await import("../src/lib/person-merge-server.ts");
  const stamp = Date.now();
  const survivorId = `merge-test-survivor-${stamp}`;
  const absorbId = `merge-test-absorb-${stamp}`;
  const survivorEmail = `merge-survivor-${stamp}@example.invalid`;
  const absorbEmail = `merge-absorb-${stamp}@example.invalid`;
  const sessionToken = `merge-test-session-${stamp}`;
  const groupId = `merge-test-group-${stamp}`;
  const now = new Date();

  async function cleanup() {
    await prisma.givingRecord.deleteMany({ where: { id: { in: [`give-s-${stamp}`, `give-a-${stamp}`] } } });
    await prisma.feedReadState.deleteMany({ where: { id: { in: [`feed-s-${stamp}`, `feed-a-${stamp}`] } } });
    await prisma.pushInboxItem.deleteMany({ where: { id: { in: [`inbox-s-${stamp}`, `inbox-a-${stamp}`] } } });
    await prisma.session.deleteMany({ where: { token: sessionToken } });
    await prisma.userMergeAudit.deleteMany({
      where: { OR: [{ id: `prior-audit-${stamp}` }, { mergedUserId: absorbId }, { survivorUserId: survivorId }] },
    });
    await prisma.group.deleteMany({ where: { id: groupId } });
    await prisma.pastoralRoleSlot.deleteMany({ where: { role: `merge_test_role_${stamp}` } });
    await prisma.memberBirthday.deleteMany({ where: { userId: { in: [survivorId, absorbId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [survivorId, absorbId] } } });
  }

  try {
    await prisma.user.create({
      data: {
        id: survivorId,
        name: "Merge Survivor",
        email: survivorEmail,
        phone: "3035550100",
        campusId: "colorado",
        role: "leader",
        passwordHash: "test-hash",
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.user.create({
      data: {
        id: absorbId,
        name: "Merge Absorb",
        email: absorbEmail,
        phone: "+1 303 555 0100",
        campusId: "colorado",
        role: "leader",
        passwordHash: "test-hash",
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.memberBirthday.create({
      data: { userId: survivorId, month: 4, day: 11, privacyException: true },
    });
    await prisma.memberBirthday.create({
      data: { userId: absorbId, month: 1, day: 2, privacyException: false },
    });
    await prisma.pastoralRoleSlot.create({
      data: { role: `merge_test_role_${stamp}`, userId: absorbId },
    });
    await prisma.feedReadState.create({
      data: { id: `feed-s-${stamp}`, userId: survivorId, feedKey: "home", lastReadAt: now },
    });
    await prisma.feedReadState.create({
      data: { id: `feed-a-${stamp}`, userId: absorbId, feedKey: "home", lastReadAt: now },
    });
    await prisma.pushInboxItem.create({
      data: {
        id: `inbox-s-${stamp}`,
        userId: survivorId,
        title: "Survivor",
        body: "Keep",
        href: "/home",
        dedupeKey: `dedupe-${stamp}`,
      },
    });
    await prisma.pushInboxItem.create({
      data: {
        id: `inbox-a-${stamp}`,
        userId: absorbId,
        title: "Absorb",
        body: "Drop",
        href: "/home",
        dedupeKey: `dedupe-${stamp}`,
      },
    });
    await prisma.givingRecord.create({
      data: {
        id: `give-s-${stamp}`,
        userId: survivorId,
        donorName: "Merge Survivor",
        donorEmail: survivorEmail,
        amount: 10,
        fund: "offering",
        method: "manual",
        givenOn: "2026-12-01",
        source: "manual",
        recordedBy: survivorId,
        recordedByName: "Merge Survivor",
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.givingRecord.create({
      data: {
        id: `give-a-${stamp}`,
        userId: absorbId,
        donorName: "Merge Absorb",
        donorEmail: absorbEmail,
        amount: 25,
        fund: "tithe",
        method: "stripe",
        givenOn: "2026-08-21",
        source: "stripe",
        stripeSessionId: `cs_test_merge_${stamp}`,
        recordedBy: absorbId,
        recordedByName: "Merge Absorb",
        createdAt: now,
        updatedAt: now,
      },
    });
    await prisma.session.create({
      data: { token: sessionToken, userId: absorbId, expiresAt: new Date(now.getTime() + 86_400_000) },
    });
    await prisma.userMergeAudit.create({
      data: {
        id: `prior-audit-${stamp}`,
        survivorUserId: survivorId,
        mergedUserId: `older-${stamp}`,
        actorUserId: absorbId,
        mergedEmail: "older@example.invalid",
        mergedName: "Older",
        summary: { note: "prior" },
      },
    });
    await prisma.group.create({
      data: {
        id: groupId,
        name: "Merge test group",
        description: "Isolated merge test",
        category: "ministry",
        createdBy: survivorId,
        creatorName: "Merge Survivor",
        visibility: "private",
        memberIds: [absorbId],
        adminIds: [absorbId],
        assistantAdminIds: [],
        createdAt: now,
        updatedAt: now,
      },
    });

    const preview = await mergeMemberAccounts({
      survivorUserId: survivorId,
      absorbUserId: absorbId,
      actorUserId: absorbId,
      sessionToken,
      dryRun: true,
    });
    assert.equal(preview.survivingLogin, survivorEmail);
    assert.equal(preview.removedLogin, absorbEmail);
    assert.equal(preview.signedInAbsorbed, true);
    assert.ok(preview.lines.some((line) => line.label === "Giving" && line.detail.includes("1 contribution")));

    const merged = await mergeMemberAccounts({
      survivorUserId: survivorId,
      absorbUserId: absorbId,
      actorUserId: absorbId,
      sessionToken,
      dryRun: false,
    });
    assert.equal(merged.dryRun, false);
    assert.equal(await prisma.user.count({ where: { id: absorbId } }), 0);
    const survivor = await prisma.user.findUniqueOrThrow({ where: { id: survivorId } });
    assert.equal(survivor.email, survivorEmail);
    assert.equal(survivor.phone, "+1 303 555 0100");
    const gifts = await prisma.givingRecord.findMany({
      where: { id: { in: [`give-s-${stamp}`, `give-a-${stamp}`] } },
    });
    assert.equal(gifts.length, 2);
    assert.ok(gifts.every((gift) => gift.userId === survivorId));
    assert.equal(gifts.filter((gift) => gift.stripeSessionId === `cs_test_merge_${stamp}`).length, 1);
    const birthday = await prisma.memberBirthday.findUniqueOrThrow({ where: { userId: survivorId } });
    assert.equal(birthday.month, 4);
    assert.equal(birthday.day, 11);
    assert.equal(birthday.privacyException, true);
    const role = await prisma.pastoralRoleSlot.findUniqueOrThrow({ where: { role: `merge_test_role_${stamp}` } });
    assert.equal(role.userId, survivorId);
    assert.equal(await prisma.feedReadState.count({ where: { userId: survivorId, feedKey: "home" } }), 1);
    assert.equal(await prisma.pushInboxItem.count({ where: { userId: survivorId, dedupeKey: `dedupe-${stamp}` } }), 1);
    const session = await prisma.session.findUniqueOrThrow({ where: { token: sessionToken } });
    assert.equal(session.userId, survivorId);
    const prior = await prisma.userMergeAudit.findUniqueOrThrow({ where: { id: `prior-audit-${stamp}` } });
    assert.equal(prior.actorUserId, survivorId);
    const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
    const members = Array.isArray(group.memberIds) ? group.memberIds : [];
    assert.ok(members.includes(survivorId));
    assert.equal(members.includes(absorbId), false);
    console.log("person merge isolated ok");
  } finally {
    await cleanup().catch((error) => {
      console.error(error instanceof Error ? error.message : "cleanup failed");
    });
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
