import { PrismaClient } from "@prisma/client";
import { findDuplicateClusters, mapUsersToDuplicateCandidates } from "@/lib/person-duplicate-detect";

const prisma = new PrismaClient();

async function main() {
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
  });
  const candidates = mapUsersToDuplicateCandidates(users);
  const clusters = findDuplicateClusters(candidates);
  console.log(
    JSON.stringify(
      {
        scannedAt: new Date().toISOString(),
        memberCount: users.length,
        clusterCount: clusters.length,
        clusters,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());