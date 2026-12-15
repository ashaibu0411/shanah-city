import {
  CHOIR_PREPARATION_TASK_IDS,
  type ChoirPreparationTaskId,
} from "@/lib/choir-group-constants";

export type ChoirPreparationReadinessStatus =
  | "not_responded"
  | "not_started"
  | "in_progress"
  | "fully_prepared"
  | "needs_assistance";

export type ChoirPreparationState = {
  checked: string[];
  needsAssistance: boolean;
  assistanceNote: string | null;
  assistanceFocus: string | null;
  updatedAt: string | null;
};

export function emptyChoirPreparationState(): ChoirPreparationState {
  return {
    checked: [],
    needsAssistance: false,
    assistanceNote: null,
    assistanceFocus: null,
    updatedAt: null,
  };
}

export function preparationTaskProgress(checked: string[]) {
  const done = CHOIR_PREPARATION_TASK_IDS.filter((id) => checked.includes(id));
  return {
    doneIds: done as ChoirPreparationTaskId[],
    doneCount: done.length,
    totalCount: CHOIR_PREPARATION_TASK_IDS.length,
    complete: done.length === CHOIR_PREPARATION_TASK_IDS.length,
  };
}

/**
 * Derive readiness from self-reported prep tasks + assistance flag.
 * Availability is intentionally separate — unavailable members are not "unprepared."
 */
export function deriveChoirPreparationStatus(
  state: Pick<ChoirPreparationState, "checked" | "needsAssistance" | "updatedAt">,
): ChoirPreparationReadinessStatus {
  if (state.needsAssistance) return "needs_assistance";
  const progress = preparationTaskProgress(state.checked);
  if (progress.complete) return "fully_prepared";
  if (progress.doneCount > 0) return "in_progress";
  if (state.updatedAt || state.checked.includes("availability")) return "not_started";
  return "not_responded";
}

export function choirPreparationStatusLabel(status: ChoirPreparationReadinessStatus): string {
  switch (status) {
    case "needs_assistance":
      return "Needs assistance";
    case "fully_prepared":
      return "Fully prepared";
    case "in_progress":
      return "In progress";
    case "not_started":
      return "Not started";
    default:
      return "Not responded";
  }
}
