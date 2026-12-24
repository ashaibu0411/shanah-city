import { prisma } from "../src/lib/db";
import { ADMIN_GROUP_ID, CHURCH_MINISTRY_GROUPS } from "../src/lib/church-groups";
import { createRequire } from "node:module";
const { assertLocalVisionQA } = createRequire(process.cwd() + "/package.json")("./scripts/vision-meeting-browser-qa-guard.cjs");

export default async function setup() {
  assertLocalVisionQA();
  // Only disposable CI Postgres. Test sessions never exist in shanahcity.org.
  const users = [
    { id: "vision-qa-owner", name: "Synthetic Senior Pastor", role: "leader" },
    { id: "vision-qa-associate", name: "Synthetic Associate", role: "leader" },
    { id: "vision-qa-member", name: "Synthetic Ordinary Member", role: "member" },
  ];
  try {
    if (await prisma.user.count()) throw new Error("Vision QA expected a fresh empty database.");
    for (const user of users) {
      await prisma.user.create({ data: {
        ...user, email: user.id + "@example.invalid", campusId: "colorado",
        passwordHash: "not-a-valid-password-hash", createdAt: new Date(), updatedAt: new Date(),
        pushEnabled: false, notifyDevotions: false, notifyMessages: false, notifyGroupChat: false,
        notifyAnnouncements: false, notifyWorship: false, notifyKids: false,
      } });
      await prisma.session.create({ data: { token: user.id + "-local-only-session", userId: user.id, expiresAt: new Date(Date.now() + 3_600_000) } });
    }
    // Initialize the canonical system rows before concurrent first-page auth requests.
    // Match the normal empty-database bootstrap in the synthetic DB only.
    const leaderIds = users.filter(user => user.role === "leader").map(user => user.id);
    await prisma.group.createMany({ data: CHURCH_MINISTRY_GROUPS.map(seed => ({
      ...seed, campusId: null, createdBy: users[0].id, creatorName: "Shanah City",
      memberIds: seed.id === ADMIN_GROUP_ID ? leaderIds : [],
      adminIds: seed.id === ADMIN_GROUP_ID ? leaderIds : [], assistantAdminIds: [],
      createdAt: new Date(), updatedAt: new Date(),
    })) });
    for (const [role, userId] of [["senior_pastor", users[0].id], ["associate_pastor", users[1].id]]) {
      await prisma.pastoralRoleSlot.upsert({ where: { role }, create: { role, userId }, update: { userId } });
    }
    await prisma.visionPlan.create({ data: {
      id: "vision-qa-plan", year: 2027, ministryKey: "young-adults", title: "Synthetic Young Adults Vision",
      summary: "Synthetic review only", content: "Synthetic welcome team", status: "approved", createdById: users[0].id,
      approvedAt: new Date(), approvedById: users[0].id,
      assignments: { create: [{ userId: users[1].id }, { userId: users[2].id }] },
    } });
  } finally {
    await prisma.$disconnect();
  }
}
