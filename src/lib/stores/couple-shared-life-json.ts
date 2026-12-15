import { promises as fs } from "fs";
import path from "path";

export type MemoryRow = {
  id: string;
  coupleLinkId: string;
  createdBy: string;
  updatedBy: string | null;
  kind: string;
  title: string;
  caption: string;
  dateKey: string | null;
  location: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MemoryMediaRow = {
  id: string;
  memoryId: string;
  coupleLinkId: string;
  contentType: string;
  dataBase64: string;
};

export type FavoriteRow = { coupleLinkId: string; userId: string; memoryId: string; createdAt: string };
export type AnniversaryReminderRow = {
  coupleLinkId: string;
  userId: string;
  memoryId: string;
  enabled: boolean;
  updatedAt: string;
};
export type GratitudeRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  body: string;
  dateKey: string;
  privacy: string;
  createdAt: string;
};
export type LoveLanguageRow = {
  coupleLinkId: string;
  userId: string;
  words: string;
  shareWithSpouse: boolean;
  updatedAt: string;
};
export type GoalShareRow = {
  goalId: string;
  visibility: string;
  requestedBy: string | null;
  consentedBy: string | null;
  notes: string;
  reminder: boolean;
  completedAt: string | null;
  updatedAt: string;
};
export type DateExtraRow = {
  planId: string;
  notes: string;
  favorite: boolean;
  memoryId: string | null;
  contentId: string | null;
};
export type DevotionReviewRow = {
  contentId: string;
  scriptureOk: boolean;
  writingOk: boolean;
  prayerOk: boolean;
  pastoralOk: boolean;
  notes: string;
  reviewerId: string | null;
  updatedAt: string;
};

type FileShape = {
  memories: MemoryRow[];
  media: MemoryMediaRow[];
  favorites: FavoriteRow[];
  reminders: AnniversaryReminderRow[];
  gratitude: GratitudeRow[];
  loveLanguages: LoveLanguageRow[];
  goalShares: GoalShareRow[];
  dateExtras: DateExtraRow[];
  reviews: DevotionReviewRow[];
};

const FILE = path.join(process.cwd(), "data", "couple-shared-life.json");
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>) {
  const run = writeQueue.then(work, work);
  writeQueue = run.then(() => undefined, () => undefined);
  return run;
}

function empty(): FileShape {
  return {
    memories: [],
    media: [],
    favorites: [],
    reminders: [],
    gratitude: [],
    loveLanguages: [],
    goalShares: [],
    dateExtras: [],
    reviews: [],
  };
}

async function readFileShape(): Promise<FileShape> {
  try {
    return { ...empty(), ...(JSON.parse(await fs.readFile(FILE, "utf8")) as Partial<FileShape>) };
  } catch {
    return empty();
  }
}

async function writeFileShape(data: FileShape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data));
}

function nid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listMemories(coupleLinkId: string) {
  return (await readFileShape()).memories.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function createMemory(input: Omit<MemoryRow, "id" | "createdAt" | "updatedAt" | "updatedBy">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const now = new Date().toISOString();
    const row: MemoryRow = { ...input, id: nid("mem"), updatedBy: null, createdAt: now, updatedAt: now };
    data.memories.push(row);
    await writeFileShape(data);
    return row;
  });
}

export async function updateMemory(id: string, coupleLinkId: string, patch: Partial<MemoryRow>, updatedBy: string) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.memories.findIndex((row) => row.id === id && row.coupleLinkId === coupleLinkId);
    if (index < 0) return null;
    data.memories[index] = { ...data.memories[index], ...patch, id, coupleLinkId, updatedBy, updatedAt: new Date().toISOString() };
    await writeFileShape(data);
    return data.memories[index];
  });
}

export async function deleteMemory(id: string, coupleLinkId: string) {
  return enqueue(async () => {
    const data = await readFileShape();
    data.memories = data.memories.filter((row) => !(row.id === id && row.coupleLinkId === coupleLinkId));
    data.media = data.media.filter((row) => row.memoryId !== id);
    data.favorites = data.favorites.filter((row) => row.memoryId !== id);
    data.reminders = data.reminders.filter((row) => row.memoryId !== id);
    await writeFileShape(data);
  });
}

export async function saveMedia(input: Omit<MemoryMediaRow, "id">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const row = { ...input, id: nid("media") };
    data.media.push(row);
    await writeFileShape(data);
    return row;
  });
}

export async function listMedia(memoryId: string) {
  return (await readFileShape()).media
    .filter((row) => row.memoryId === memoryId)
    .map(({ dataBase64: _data, ...rest }) => rest);
}

export async function readMedia(id: string, coupleLinkId: string) {
  const data = await readFileShape();
  return data.media.find((row) => row.id === id && row.coupleLinkId === coupleLinkId) ?? null;
}

export async function listFavorites(coupleLinkId: string, userId: string) {
  return (await readFileShape()).favorites.filter((row) => row.coupleLinkId === coupleLinkId && row.userId === userId);
}

export async function toggleFavorite(input: Omit<FavoriteRow, "createdAt">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.favorites.findIndex(
      (row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId && row.memoryId === input.memoryId,
    );
    if (index >= 0) {
      data.favorites.splice(index, 1);
      await writeFileShape(data);
      return false;
    }
    data.favorites.push({ ...input, createdAt: new Date().toISOString() });
    await writeFileShape(data);
    return true;
  });
}

export async function getReminder(coupleLinkId: string, userId: string, memoryId: string) {
  const data = await readFileShape();
  return data.reminders.find((row) => row.coupleLinkId === coupleLinkId && row.userId === userId && row.memoryId === memoryId) ?? null;
}

export async function listEnabledReminders() {
  return (await readFileShape()).reminders.filter((row) => row.enabled);
}

export async function setReminder(input: AnniversaryReminderRow) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.reminders.findIndex(
      (row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId && row.memoryId === input.memoryId,
    );
    if (index >= 0) data.reminders[index] = input;
    else data.reminders.push(input);
    await writeFileShape(data);
    return input;
  });
}

export async function listGratitude(coupleLinkId: string) {
  return (await readFileShape()).gratitude.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function createGratitude(input: Omit<GratitudeRow, "id" | "createdAt">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const row: GratitudeRow = { ...input, id: nid("grat"), createdAt: new Date().toISOString() };
    data.gratitude.push(row);
    await writeFileShape(data);
    return row;
  });
}

export async function updateGratitude(id: string, coupleLinkId: string, userId: string, patch: { body: string; privacy: string }) {
  return enqueue(async () => {
    const data = await readFileShape();
    const row = data.gratitude.find((item) => item.id === id && item.coupleLinkId === coupleLinkId && item.userId === userId);
    if (!row) return null;
    const becameShared = row.privacy !== "shared" && patch.privacy === "shared";
    row.body = patch.body;
    row.privacy = patch.privacy;
    await writeFileShape(data);
    return { row, becameShared };
  });
}

export async function deleteGratitude(id: string, coupleLinkId: string, userId: string) {
  return enqueue(async () => {
    const data = await readFileShape();
    data.gratitude = data.gratitude.filter((row) => !(row.id === id && row.coupleLinkId === coupleLinkId && row.userId === userId));
    await writeFileShape(data);
  });
}

export async function getLoveLanguage(coupleLinkId: string, userId: string) {
  const data = await readFileShape();
  return data.loveLanguages.find((row) => row.coupleLinkId === coupleLinkId && row.userId === userId) ?? null;
}

export async function saveLoveLanguage(input: LoveLanguageRow) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.loveLanguages.findIndex((row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId);
    if (index >= 0) data.loveLanguages[index] = input;
    else data.loveLanguages.push(input);
    await writeFileShape(data);
    return input;
  });
}

export async function listReminderGoalShares() {
  return (await readFileShape()).goalShares.filter((row) => row.reminder && row.visibility === "shared");
}

export async function getGoalShare(goalId: string) {
  const data = await readFileShape();
  return data.goalShares.find((row) => row.goalId === goalId) ?? null;
}

export async function listGoalShares(goalIds: string[]) {
  const data = await readFileShape();
  return data.goalShares.filter((row) => goalIds.includes(row.goalId));
}

export async function saveGoalShare(input: GoalShareRow) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.goalShares.findIndex((row) => row.goalId === input.goalId);
    if (index >= 0) data.goalShares[index] = input;
    else data.goalShares.push(input);
    await writeFileShape(data);
    return input;
  });
}

export async function getDateExtra(planId: string) {
  const data = await readFileShape();
  return data.dateExtras.find((row) => row.planId === planId) ?? null;
}

export async function saveDateExtra(input: DateExtraRow) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.dateExtras.findIndex((row) => row.planId === input.planId);
    if (index >= 0) data.dateExtras[index] = input;
    else data.dateExtras.push(input);
    await writeFileShape(data);
    return input;
  });
}

export async function getDevotionReview(contentId: string) {
  const data = await readFileShape();
  return data.reviews.find((row) => row.contentId === contentId) ?? null;
}

export async function saveDevotionReview(input: DevotionReviewRow) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.reviews.findIndex((row) => row.contentId === input.contentId);
    if (index >= 0) data.reviews[index] = input;
    else data.reviews.push(input);
    await writeFileShape(data);
    return input;
  });
}
