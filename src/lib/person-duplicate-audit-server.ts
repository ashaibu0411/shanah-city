import { prisma } from "@/lib/db";
import {
  findDuplicateClusters,
  mapUsersToDuplicateCandidates,
} from "@/lib/person-duplicate-detect";

function pairKey(a: string, b: string) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export async function getPersonDuplicateClusters() {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      campusId: true,
      role: true,
      createdAt: true,
    },
    orderBy: { name: "asc" },
  });

  const dismissed = await prisma.userDuplicateDismissal.findMany({
    select: { userIdA: true, userIdB: true },
  });

  const dismissedPairs = new Set(dismissed.map((row) => pairKey(row.userIdA, row.userIdB)));

  const candidates = mapUsersToDuplicateCandidates(users);
  return findDuplicateClusters(candidates, dismissedPairs);
}

export async function dismissDuplicatePair(userIdA: string, userIdB: string, actorUserId: string) {
  const a = userIdA < userIdB ? userIdA : userIdB;
  const b = userIdA < userIdB ? userIdB : userIdA;
  await prisma.userDuplicateDismissal.upsert({
    where: { userIdA_userIdB: { userIdA: a, userIdB: b } },
    create: { userIdA: a, userIdB: b, dismissedBy: actorUserId },
    update: { dismissedBy: actorUserId, dismissedAt: new Date() },
  });
}

export async function listUserMergeAudits(limit = 50) {
  return prisma.userMergeAudit.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}