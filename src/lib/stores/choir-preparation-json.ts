import { promises as fs } from "fs";
import path from "path";
import {
  emptyChoirPreparationState,
  type ChoirPreparationState,
} from "@/lib/choir-preparation-status";

const FILE = path.join(process.cwd(), "data", "choir-preparation.json");

type ChoirPreparationRecord = {
  userId: string;
  planKey: string;
  checked: string[];
  needsAssistance?: boolean;
  assistanceNote?: string | null;
  assistanceFocus?: string | null;
  updatedAt: string;
};

async function readRecords(): Promise<ChoirPreparationRecord[]> {
  try {
    const raw = await fs.readFile(FILE, "utf-8");
    return JSON.parse(raw) as ChoirPreparationRecord[];
  } catch {
    return [];
  }
}

async function writeRecords(records: ChoirPreparationRecord[]) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(records, null, 2));
}

function toState(record: ChoirPreparationRecord | undefined): ChoirPreparationState {
  if (!record) return emptyChoirPreparationState();
  return {
    checked: Array.isArray(record.checked) ? record.checked : [],
    needsAssistance: Boolean(record.needsAssistance),
    assistanceNote: record.assistanceNote?.trim() || null,
    assistanceFocus: record.assistanceFocus?.trim() || null,
    updatedAt: record.updatedAt ?? null,
  };
}

export async function getChoirPreparationState(userId: string, planKey: string) {
  const records = await readRecords();
  return toState(records.find((row) => row.userId === userId && row.planKey === planKey));
}

export async function getChoirPreparation(userId: string, planKey: string) {
  return (await getChoirPreparationState(userId, planKey)).checked;
}

export async function listChoirPreparationStatesForPlan(planKey: string) {
  const records = await readRecords();
  return records
    .filter((row) => row.planKey === planKey)
    .map((row) => ({ userId: row.userId, state: toState(row) }));
}

export async function setChoirPreparationChecked(
  userId: string,
  planKey: string,
  itemId: string,
  checked: boolean,
) {
  const records = await readRecords();
  const index = records.findIndex((row) => row.userId === userId && row.planKey === planKey);
  const current = index >= 0 ? [...records[index].checked] : [];
  const next = checked
    ? current.includes(itemId)
      ? current
      : [...current, itemId]
    : current.filter((id) => id !== itemId);

  const prior = index >= 0 ? records[index] : undefined;
  const record: ChoirPreparationRecord = {
    userId,
    planKey,
    checked: next,
    needsAssistance: prior?.needsAssistance ?? false,
    assistanceNote: prior?.assistanceNote ?? null,
    assistanceFocus: prior?.assistanceFocus ?? null,
    updatedAt: new Date().toISOString(),
  };

  if (index >= 0) records[index] = record;
  else records.push(record);

  await writeRecords(records.slice(-5000));
  return next;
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
  const records = await readRecords();
  const index = records.findIndex((row) => row.userId === userId && row.planKey === planKey);
  const prior = index >= 0 ? records[index] : undefined;
  const record: ChoirPreparationRecord = {
    userId,
    planKey,
    checked: prior?.checked ?? [],
    needsAssistance: input.needsAssistance,
    assistanceNote: input.needsAssistance ? input.assistanceNote?.trim() || null : null,
    assistanceFocus: input.needsAssistance ? input.assistanceFocus?.trim() || null : null,
    updatedAt: new Date().toISOString(),
  };
  if (index >= 0) records[index] = record;
  else records.push(record);
  await writeRecords(records.slice(-5000));
  return toState(record);
}

export async function clearChoirPreparationTasksForPlan(planKey: string, taskIds: string[]) {
  const records = await readRecords();
  let updated = 0;
  for (let i = 0; i < records.length; i += 1) {
    const row = records[i];
    if (row.planKey !== planKey) continue;
    const next = row.checked.filter((id) => !taskIds.includes(id));
    if (next.length === row.checked.length) continue;
    records[i] = { ...row, checked: next, updatedAt: new Date().toISOString() };
    updated += 1;
  }
  if (updated > 0) await writeRecords(records);
  return updated;
}
