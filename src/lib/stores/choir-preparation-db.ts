import { prisma } from "@/lib/db";
import {
  emptyChoirPreparationState,
  type ChoirPreparationState,
} from "@/lib/choir-preparation-status";

function parseChecked(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

function toState(record: {
  checked: unknown;
  needsAssistance: boolean;
  assistanceNote: string | null;
  assistanceFocus: string | null;
  updatedAt: Date;
} | null): ChoirPreparationState {
  if (!record) return emptyChoirPreparationState();
  return {
    checked: parseChecked(record.checked),
    needsAssistance: Boolean(record.needsAssistance),
    assistanceNote: record.assistanceNote?.trim() || null,
    assistanceFocus: record.assistanceFocus?.trim() || null,
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function getChoirPreparationState(userId: string, planKey: string) {
  const record = await prisma.choirPreparationChecklist.findUnique({
    where: { userId_planKey: { userId, planKey } },
  });
  return toState(record);
}

/** @deprecated Prefer getChoirPreparationState — kept for callers that only need checked IDs. */
export async function getChoirPreparation(userId: string, planKey: string) {
  return (await getChoirPreparationState(userId, planKey)).checked;
}

export async function listChoirPreparationStatesForPlan(planKey: string) {
  const rows = await prisma.choirPreparationChecklist.findMany({
    where: { planKey },
  });
  return rows.map((row) => ({
    userId: row.userId,
    state: toState(row),
  }));
}

export async function setChoirPreparationChecked(
  userId: string,
  planKey: string,
  itemId: string,
  checked: boolean,
) {
  const existing = await prisma.choirPreparationChecklist.findUnique({
    where: { userId_planKey: { userId, planKey } },
  });
  const current = parseChecked(existing?.checked);
  const next = checked
    ? current.includes(itemId)
      ? current
      : [...current, itemId]
    : current.filter((id) => id !== itemId);

  const record = await prisma.choirPreparationChecklist.upsert({
    where: { userId_planKey: { userId, planKey } },
    create: {
      userId,
      planKey,
      checked: next,
      needsAssistance: false,
      updatedAt: new Date(),
    },
    update: {
      checked: next,
      updatedAt: new Date(),
    },
  });

  return parseChecked(record.checked);
}

export async function setChoirPreparationAssistance(
  userId: string,
  planKey: string,
  input: {
    needsAssistance: boolean;
    assistanceNote?: string | null;
    assistanceFocus?: string | null;
  },
) {
  const note = input.needsAssistance ? input.assistanceNote?.trim() || null : null;
  const focus = input.needsAssistance ? input.assistanceFocus?.trim() || null : null;
  const existing = await prisma.choirPreparationChecklist.findUnique({
    where: { userId_planKey: { userId, planKey } },
  });
  const record = await prisma.choirPreparationChecklist.upsert({
    where: { userId_planKey: { userId, planKey } },
    create: {
      userId,
      planKey,
      checked: parseChecked(existing?.checked),
      needsAssistance: input.needsAssistance,
      assistanceNote: note,
      assistanceFocus: focus,
      updatedAt: new Date(),
    },
    update: {
      needsAssistance: input.needsAssistance,
      assistanceNote: note,
      assistanceFocus: focus,
      updatedAt: new Date(),
    },
  });
  return toState(record);
}

/** When setlist songs change, clear listen/practice/notes so members reconfirm those tasks. */
export async function clearChoirPreparationTasksForPlan(
  planKey: string,
  taskIds: string[],
) {
  const rows = await prisma.choirPreparationChecklist.findMany({ where: { planKey } });
  let updated = 0;
  for (const row of rows) {
    const checked = parseChecked(row.checked).filter((id) => !taskIds.includes(id));
    if (checked.length === parseChecked(row.checked).length) continue;
    await prisma.choirPreparationChecklist.update({
      where: { userId_planKey: { userId: row.userId, planKey } },
      data: { checked, updatedAt: new Date() },
    });
    updated += 1;
  }
  return updated;
}
