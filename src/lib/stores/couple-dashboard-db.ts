import { prisma } from "@/lib/db";
import type { DashboardLayoutRow } from "@/lib/stores/couple-dashboard-json";

type Model = {
  findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
  create: (args: unknown) => Promise<Record<string, unknown>>;
  update: (args: unknown) => Promise<Record<string, unknown>>;
};

function model() {
  return (prisma as unknown as { coupleDashboardLayout: Model }).coupleDashboardLayout;
}

function row(record: Record<string, unknown>): DashboardLayoutRow {
  return {
    id: String(record.id),
    userId: String(record.userId),
    orderJson: String(record.orderJson),
    hiddenJson: String(record.hiddenJson),
    updatedAt: record.updatedAt instanceof Date ? record.updatedAt.toISOString() : String(record.updatedAt),
  };
}

export async function getDashboardLayout(userId: string) {
  const found = await model().findFirst({ where: { userId } });
  return found ? row(found) : null;
}

export async function saveDashboardLayout(next: DashboardLayoutRow) {
  const existing = await model().findFirst({ where: { userId: next.userId } });
  const data = {
    orderJson: next.orderJson,
    hiddenJson: next.hiddenJson,
    updatedAt: new Date(next.updatedAt),
  };
  const saved = existing
    ? await model().update({ where: { id: String(existing.id) }, data })
    : await model().create({ data: { id: next.id, userId: next.userId, ...data } });
  return row(saved);
}
