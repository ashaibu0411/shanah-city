import { prisma } from "@/lib/db";
import { useDatabase } from "@/lib/use-database";

export async function recordContentAudit(entry: {
  kind: string;
  targetId: string;
  action: string;
  actorId: string;
  detail?: string;
}) {
  if (!useDatabase()) return;
  await prisma.contentAudit
    .create({
      data: {
        kind: entry.kind,
        targetId: entry.targetId,
        action: entry.action,
        actorId: entry.actorId,
        detail: entry.detail?.slice(0, 240),
      },
    })
    .catch(() => undefined);
}

export async function listContentAudit(kind: string, targetId: string) {
  if (!useDatabase()) return [];
  const rows = await prisma.contentAudit.findMany({
    where: { kind, targetId },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { action: true, detail: true, createdAt: true },
  });
  return rows.map((row) => ({
    action: row.action,
    detail: row.detail,
    createdAt: row.createdAt.toISOString(),
  }));
}
