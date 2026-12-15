import { useDatabase } from "@/lib/use-database";
import * as choirPreparationDb from "@/lib/stores/choir-preparation-db";
import * as choirPreparationJson from "@/lib/stores/choir-preparation-json";

const store = () => (useDatabase() ? choirPreparationDb : choirPreparationJson);

export const getChoirPreparationState = (userId: string, planKey: string) =>
  store().getChoirPreparationState(userId, planKey);

export const getChoirPreparation = (userId: string, planKey: string) =>
  store().getChoirPreparation(userId, planKey);

export const listChoirPreparationStatesForPlan = (planKey: string) =>
  store().listChoirPreparationStatesForPlan(planKey);

export const setChoirPreparationChecked = (
  userId: string,
  planKey: string,
  itemId: string,
  checked: boolean,
) => store().setChoirPreparationChecked(userId, planKey, itemId, checked);

export const setChoirPreparationAssistance = (
  userId: string,
  planKey: string,
  input: {
    needsAssistance: boolean;
    assistanceNote?: string | null;
    assistanceFocus?: string | null;
  },
) => store().setChoirPreparationAssistance(userId, planKey, input);

export const clearChoirPreparationTasksForPlan = (planKey: string, taskIds: string[]) =>
  store().clearChoirPreparationTasksForPlan(planKey, taskIds);
