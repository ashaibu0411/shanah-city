/**
 * Staging-only cleanup for Shanah Worship Studio Sprint D.
 * HARD GUARD: refuses any DATABASE_URL that is not Neon soft-flower (shanah-city-staging).
 *
 * - Forces the Sunday QA plan onto a real Sunday date (never Monday 2026-12-21)
 * - Clears senior_pastor PastoralRoleSlot when the slot points at a missing/QA user
 * - Revokes sessions for qa-worship* users
 */
import { existsSync } from "node:fs";
import dotenv from "dotenv";
import { prisma } from "../src/lib/db";
import { assertStagingDatabaseUrl } from "./lib/assert-staging-database";

if (existsSync(".env.staging-database.local")) {
  dotenv.config({ path: ".env.staging-database.local", override: true });
} else if (existsSync(".env.local")) {
  dotenv.config({ path: ".env.local", override: true });
}

const SUNDAY_PLAN_ID = "qa-worship-plan-2026-12-21-1000";
const CORRECT_SUNDAY_DATE = "2026-12-20";

async function main() {
  assertStagingDatabaseUrl();

  const plan = await prisma.worshipServicePlan.updateMany({
    where: { id: SUNDAY_PLAN_ID },
    data: { serviceDate: CORRECT_SUNDAY_DATE, serviceType: "sunday" },
  });

  const slot = await prisma.pastoralRoleSlot.findUnique({ where: { role: "senior_pastor" } });
  let clearedPastor = false;
  if (slot?.userId) {
    const user = await prisma.user.findUnique({ where: { id: slot.userId }, select: { id: true } });
    if (!user || slot.userId.startsWith("qa-")) {
      await prisma.pastoralRoleSlot.update({
        where: { role: "senior_pastor" },
        data: { userId: null },
      });
      clearedPastor = true;
    }
  }

  const revoked = await prisma.session.deleteMany({
    where: { userId: { startsWith: "qa-worship" } },
  });

  const verifyPlan = await prisma.worshipServicePlan.findUnique({
    where: { id: SUNDAY_PLAN_ID },
    select: { id: true, serviceDate: true, serviceType: true },
  });
  const verifySlot = await prisma.pastoralRoleSlot.findUnique({
    where: { role: "senior_pastor" },
    select: { role: true, userId: true },
  });
  const remainingSessions = await prisma.session.count({
    where: { userId: { startsWith: "qa-worship" } },
  });

  console.log(
    JSON.stringify(
      {
        ok: true,
        planUpdates: plan.count,
        clearedPastor,
        revokedSessions: revoked.count,
        verify: { plan: verifyPlan, slot: verifySlot, remainingQaWorshipSessions: remainingSessions },
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
