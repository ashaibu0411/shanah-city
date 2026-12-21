// Only the aggregate fields in this contract may reach a member's device.
export const MINIMUM_GROUP_CONTRIBUTORS = 5;
export const GROUP_PROGRESS_PREFIX = "covenant.group-progress.v1.";

export type GroupProgress = {
  asOf: string;
  periodKey: string;
  targetCents: number;
  receivedCents: number;
  remainingCents: number;
  progressPercent: number;
};

type GroupRow = {
  userId: string | null;
  status: string;
  commitmentCents: number;
  receivedCents: number;
};

export function canReadGroupProgress(status: string): boolean {
  return status === "active" || status === "paused";
}

function safeCents(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function buildGroupProgress(rows: GroupRow[], asOf: string): GroupProgress | null {
  const active = rows.filter((row) => row.status === "active" && row.commitmentCents > 0);
  // Count linked accounts, not payments, partnership rows, or unlinked invitations.
  const contributingUsers = new Set(active.filter((row) => row.userId && row.receivedCents > 0).map((row) => row.userId));
  if (contributingUsers.size < MINIMUM_GROUP_CONTRIBUTORS) return null;
  return projectGroupProgress({
    asOf,
    periodKey: asOf.slice(0, 7),
    targetCents: active.reduce((sum, row) => sum + row.commitmentCents, 0),
    receivedCents: rows.reduce((sum, row) => sum + row.receivedCents, 0),
  }, asOf);
}

// Re-project, never spread persisted JSON into an API response.
export function projectGroupProgress(value: unknown, today: string): GroupProgress | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.asOf !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.asOf) || row.asOf > today || row.periodKey !== today.slice(0, 7) || row.asOf.slice(0, 7) !== row.periodKey) return null;
  if (!safeCents(row.targetCents) || row.targetCents === 0 || !safeCents(row.receivedCents)) return null;
  return {
    asOf: row.asOf,
    periodKey: row.periodKey as string,
    targetCents: row.targetCents,
    receivedCents: row.receivedCents,
    remainingCents: Math.max(0, row.targetCents - row.receivedCents),
    progressPercent: Math.round(row.receivedCents / row.targetCents * 100),
  };
}
