export type ServiceCountRow = {
  id: string;
  serviceDate: string;
  serviceKey: string;
  status: string;
  countedByName?: string;
};

export type WeeklySheetRow = {
  id: string;
  weekEnding: string;
  status: string;
};

export function readServiceCounts(value: unknown): ServiceCountRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is ServiceCountRow => {
    if (!row || typeof row !== "object") return false;
    const item = row as ServiceCountRow;
    return typeof item.id === "string" && typeof item.serviceDate === "string";
  });
}

export function readWeeklySheets(value: unknown): WeeklySheetRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is WeeklySheetRow => {
    if (!row || typeof row !== "object") return false;
    const item = row as WeeklySheetRow;
    return typeof item.id === "string" && typeof item.weekEnding === "string";
  });
}

export function serviceCountStatusLabel(status: string) {
  if (status === "draft") return "Draft";
  if (status === "submitted") return "Submitted";
  if (status === "approved") return "Approved";
  return "In progress";
}

/**
 * A missing or empty count list is a visible state.
 * It is never treated as "render nothing."
 */
export function serviceCountView(input: { counts: unknown; sheets?: unknown; loading: boolean; error: string | null }) {
  const counts = readServiceCounts(input.counts);
  const sheets = readWeeklySheets(input.sheets);
  if (input.error) return { kind: "error" as const, counts, sheets };
  if (input.loading && counts.length === 0) return { kind: "loading" as const, counts, sheets };
  if (counts.length === 0) return { kind: "empty" as const, counts, sheets };
  return { kind: "list" as const, counts, sheets };
}

/** Drop a finance response that belongs to an earlier navigation. */
export function financeLoadIsCurrent(requestId: number, currentId: number) {
  return requestId === currentId;
}
