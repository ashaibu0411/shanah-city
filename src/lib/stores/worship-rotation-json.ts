import { promises as fs } from "fs";
import {
  WORSHIP_SCHEDULE_WEEKS_AHEAD_DEFAULT,
  clampWorshipScheduleWeeksAhead,
  coalesceWorshipRotationConfig,
  normalizeWorshipRotationIndex,
  type WorshipRotationPoolMember,
  type WorshipScheduleRotationConfig,
} from "@/lib/worship-types";
import { jsonDataDir, jsonDataFile } from "@/lib/json-data-dir";

function rotationFile() {
  return jsonDataFile("worship-schedule-rotation.json");
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(file, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(file: string, data: T) {
  await fs.mkdir(jsonDataDir(), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2));
}

function withPlanningHorizon(config: WorshipScheduleRotationConfig): WorshipScheduleRotationConfig {
  if (config.weeksAhead === 8) {
    return { ...config, weeksAhead: WORSHIP_SCHEDULE_WEEKS_AHEAD_DEFAULT };
  }
  return config;
}

export async function getWorshipRotationConfig() {
  const config = await readJson<WorshipScheduleRotationConfig | null>(rotationFile(), null);
  return withPlanningHorizon(coalesceWorshipRotationConfig(config));
}

export async function saveWorshipRotationConfig(input: {
  pool: WorshipRotationPoolMember[];
  serviceTime: string;
  serviceKind: "sunday" | "friday";
  rotationIndex?: number;
  skipDates?: string[];
  weeksAhead?: number;
  uploadDutyLeadDays?: number;
  status?: "draft" | "published";
  publishedAt?: Date | null;
  scheduleNotifiedAt?: Date | null;
  actor: { id: string; name: string };
}) {
  const existing = await getWorshipRotationConfig();
  const now = new Date().toISOString();

  const config: WorshipScheduleRotationConfig = {
    ...existing,
    pool: input.pool,
    serviceTime: input.serviceTime,
    serviceKind: input.serviceKind,
    rotationIndex: normalizeWorshipRotationIndex(
      input.rotationIndex ?? existing.rotationIndex,
    ),
    skipDates: input.skipDates ?? existing.skipDates,
    weeksAhead:
      input.weeksAhead !== undefined
        ? clampWorshipScheduleWeeksAhead(input.weeksAhead)
        : existing.weeksAhead,
    uploadDutyLeadDays: input.uploadDutyLeadDays ?? existing.uploadDutyLeadDays,
    status: input.status ?? existing.status,
    publishedAt:
      input.publishedAt !== undefined
        ? input.publishedAt?.toISOString() ?? null
        : existing.publishedAt ?? null,
    scheduleNotifiedAt:
      input.scheduleNotifiedAt !== undefined
        ? input.scheduleNotifiedAt?.toISOString() ?? null
        : existing.scheduleNotifiedAt ?? null,
    updatedBy: input.actor.id,
    updatedByName: input.actor.name,
    updatedAt: now,
  };

  await writeJson(rotationFile(), config);
  return config;
}

export async function updateWorshipRotationIndex(rotationIndex: number) {
  const existing = await getWorshipRotationConfig();
  await writeJson(rotationFile(), {
    ...existing,
    rotationIndex,
    updatedAt: new Date().toISOString(),
  });
}
