import { existsSync } from "node:fs";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";
import { assertStagingDatabaseUrl } from "./lib/assert-staging-database";

if (existsSync(".env.staging-database.local")) {
  dotenv.config({ path: ".env.staging-database.local", override: true });
}

const PASS = process.env.STAGING_QA_ACCEPTANCE_PASSWORD?.trim() || "StagingQaAcceptance2026!";

const USERS = [
  { id: "qa-staging-admin", email: "qa-staging-admin@shanah-city-qa.invalid", name: "QA Staging Admin", key: "assignAdmin" },
  { id: "qa-staging-follow-leader", email: "qa-staging-follow-leader@shanah-city-qa.invalid", name: "QA Follow Leader", key: "followUpLeader" },
  { id: "qa-staging-follow-worker", email: "qa-staging-follow-worker@shanah-city-qa.invalid", name: "QA Follow Worker", key: "followUpWorker" },
] as const;

function parseIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter(Boolean);
}

async function main() {
  assertStagingDatabaseUrl();
  const hash = await bcrypt.hash(PASS, 10);
  const now = new Date();

  for (const u of USERS) {
    await prisma.user.upsert({
      where: { email: u.email },
      create: {
        id: u.id,
        name: u.name,
        email: u.email,
        campusId: "colorado",
        role: "member",
        participationType: "member",
        passwordHash: hash,
        createdAt: now,
        updatedAt: now,
      },
      update: { passwordHash: hash, updatedAt: now, name: u.name },
    });
  }

  const adminGroup = await prisma.group.findUnique({ where: { id: "group-admin" } });
  const followGroup = await prisma.group.findUnique({ where: { id: "group-follow-up" } });
  if (!adminGroup || !followGroup) throw new Error("Admin or Follow-Up group missing");

  const adminIds = new Set(parseIds(adminGroup.adminIds));
  adminIds.add("qa-staging-admin");
  const adminMembers = new Set(parseIds(adminGroup.memberIds));
  adminMembers.add("qa-staging-admin");

  const fuAdmins = new Set(parseIds(followGroup.adminIds));
  fuAdmins.add("qa-staging-follow-leader");
  const fuMembers = new Set(parseIds(followGroup.memberIds));
  fuMembers.add("qa-staging-follow-leader");
  fuMembers.add("qa-staging-follow-worker");

  await prisma.group.update({
    where: { id: "group-admin" },
    data: { adminIds: [...adminIds], memberIds: [...adminMembers], updatedAt: now },
  });
  await prisma.group.update({
    where: { id: "group-follow-up" },
    data: { adminIds: [...fuAdmins], memberIds: [...fuMembers], updatedAt: now },
  });

  console.log("PASS: staging QA users and group rosters updated");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});