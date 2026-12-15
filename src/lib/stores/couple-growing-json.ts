import { promises as fs } from "fs";
import path from "path";
import type {
  CouplePrayerAltarPrefsRecord,
  CouplePrayerPrayConfirmRecord,
  CoupleScriptureFavoriteRecord,
  CoupleScriptureReflectionRecord,
  CoupleSpiritualTestimonyRecord,
  GrowingDayProgressRecord,
  GrowingSeriesDayRecord,
} from "@/lib/couple-growing-types";

type ScripturePlanRow = {
  coupleLinkId: string;
  planId: string;
  userId: string;
  cursor: number;
  updatedAt: string;
};

type FileShape = {
  days: GrowingSeriesDayRecord[];
  progress: GrowingDayProgressRecord[];
  prayConfirms: CouplePrayerPrayConfirmRecord[];
  altarPrefs: CouplePrayerAltarPrefsRecord[];
  scriptureFavorites: CoupleScriptureFavoriteRecord[];
  scriptureReflections: CoupleScriptureReflectionRecord[];
  scripturePlans: ScripturePlanRow[];
  testimonies: CoupleSpiritualTestimonyRecord[];
};

const FILE = path.join(process.cwd(), "data", "couple-growing.json");
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>) {
  const run = writeQueue.then(work, work);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readShape(): Promise<FileShape> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<FileShape>;
    return {
      days: parsed.days ?? [],
      progress: parsed.progress ?? [],
      prayConfirms: parsed.prayConfirms ?? [],
      altarPrefs: parsed.altarPrefs ?? [],
      scriptureFavorites: parsed.scriptureFavorites ?? [],
      scriptureReflections: parsed.scriptureReflections ?? [],
      scripturePlans: parsed.scripturePlans ?? [],
      testimonies: parsed.testimonies ?? [],
    };
  } catch {
    return {
      days: [],
      progress: [],
      prayConfirms: [],
      altarPrefs: [],
      scriptureFavorites: [],
      scriptureReflections: [],
      scripturePlans: [],
      testimonies: [],
    };
  }
}

async function writeShape(data: FileShape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2));
}

export async function listSeriesDays(seriesId: string) {
  const data = await readShape();
  return data.days.filter((row) => row.seriesId === seriesId).sort((a, b) => a.day - b.day);
}

export async function upsertSeriesDay(day: GrowingSeriesDayRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.days.findIndex((row) => row.id === day.id);
    if (index === -1) data.days.push(day);
    else data.days[index] = day;
    await writeShape(data);
  });
}

export async function listProgress(coupleLinkId: string) {
  const data = await readShape();
  return data.progress.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function upsertProgress(row: GrowingDayProgressRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.progress.findIndex(
      (item) =>
        item.coupleLinkId === row.coupleLinkId && item.dayId === row.dayId && item.userId === row.userId,
    );
    if (index === -1) data.progress.push(row);
    else data.progress[index] = row;
    await writeShape(data);
  });
}

export async function listPrayConfirms(coupleLinkId: string) {
  const data = await readShape();
  return data.prayConfirms.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function savePrayConfirm(row: CouplePrayerPrayConfirmRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.prayConfirms.findIndex(
      (item) => item.entryId === row.entryId && item.userId === row.userId,
    );
    if (index === -1) data.prayConfirms.push(row);
    else data.prayConfirms[index] = row;
    await writeShape(data);
  });
}

export async function getAltarPrefs(coupleLinkId: string, userId: string) {
  const data = await readShape();
  return data.altarPrefs.find((row) => row.coupleLinkId === coupleLinkId && row.userId === userId) ?? null;
}

export async function saveAltarPrefs(row: CouplePrayerAltarPrefsRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.altarPrefs.findIndex(
      (item) => item.coupleLinkId === row.coupleLinkId && item.userId === row.userId,
    );
    if (index === -1) data.altarPrefs.push(row);
    else data.altarPrefs[index] = row;
    await writeShape(data);
  });
}

export async function listScriptureFavorites(coupleLinkId: string) {
  const data = await readShape();
  return data.scriptureFavorites.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function saveScriptureFavorite(row: CoupleScriptureFavoriteRecord) {
  return enqueue(async () => {
    const data = await readShape();
    data.scriptureFavorites.push(row);
    await writeShape(data);
  });
}

export async function listScriptureReflections(coupleLinkId: string) {
  const data = await readShape();
  return data.scriptureReflections.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function saveScriptureReflection(row: CoupleScriptureReflectionRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.scriptureReflections.findIndex((item) => item.id === row.id);
    if (index === -1) data.scriptureReflections.push(row);
    else data.scriptureReflections[index] = row;
    await writeShape(data);
  });
}

export async function getScripturePlan(coupleLinkId: string, planId: string, userId: string) {
  const data = await readShape();
  return (
    data.scripturePlans.find(
      (row) => row.coupleLinkId === coupleLinkId && row.planId === planId && row.userId === userId,
    ) ?? null
  );
}

export async function saveScripturePlan(row: ScripturePlanRow) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.scripturePlans.findIndex(
      (item) =>
        item.coupleLinkId === row.coupleLinkId && item.planId === row.planId && item.userId === row.userId,
    );
    if (index === -1) data.scripturePlans.push(row);
    else data.scripturePlans[index] = row;
    await writeShape(data);
  });
}

export async function listTestimonies(coupleLinkId: string) {
  const data = await readShape();
  return data.testimonies
    .filter((row) => row.coupleLinkId === coupleLinkId)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export async function saveTestimony(row: CoupleSpiritualTestimonyRecord) {
  return enqueue(async () => {
    const data = await readShape();
    const index = data.testimonies.findIndex((item) => item.id === row.id);
    if (index === -1) data.testimonies.push(row);
    else data.testimonies[index] = row;
    await writeShape(data);
  });
}

export async function deleteTestimony(id: string) {
  return enqueue(async () => {
    const data = await readShape();
    data.testimonies = data.testimonies.filter((row) => row.id !== id);
    await writeShape(data);
  });
}
