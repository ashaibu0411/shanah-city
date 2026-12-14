import { promises as fs } from "fs";
import path from "path";

export type StoredContent = {
  id: string;
  sourceKey: string;
  kind: string;
  category: string;
  formatId: string | null;
  title: string;
  prompt: string;
  bodyJson: string;
  audience: string;
  status: string;
  publishAt: string | null;
  revision: number;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StoredRevision = {
  id: string;
  contentId: string;
  revision: number;
  prompt: string;
  status: string;
  bodyJson: string;
  editedBy: string | null;
  createdAt: string;
};

export type DailyAssignment = {
  id: string;
  coupleLinkId: string;
  dateKey: string;
  contentId: string;
  createdAt: string;
};

export type DailyCompletion = {
  id: string;
  coupleLinkId: string;
  dateKey: string;
  userId: string;
  completedAt: string;
};

export type DailyFavorite = {
  id: string;
  coupleLinkId: string;
  userId: string;
  contentId: string;
  createdAt: string;
};

export type DailyReminder = {
  coupleLinkId: string;
  userId: string;
  enabled: boolean;
  updatedAt: string;
};

export type IntimacyConsentRow = {
  coupleLinkId: string;
  userId: string;
  adultConfirmed: boolean;
  status: string;
  updatedAt: string;
};

export type DevotionRead = {
  coupleLinkId: string;
  contentId: string;
  userId: string;
  readAt: string;
};

type FileShape = {
  content: StoredContent[];
  revisions: StoredRevision[];
  assignments: DailyAssignment[];
  completions: DailyCompletion[];
  favorites: DailyFavorite[];
  reminders: DailyReminder[];
  intimacy: IntimacyConsentRow[];
  devotionReads: DevotionRead[];
};

const FILE = path.join(process.cwd(), "data", "couple-hub-content.json");
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>) {
  const run = writeQueue.then(work, work);
  writeQueue = run.then(() => undefined, () => undefined);
  return run;
}

function empty(): FileShape {
  return {
    content: [],
    revisions: [],
    assignments: [],
    completions: [],
    favorites: [],
    reminders: [],
    intimacy: [],
    devotionReads: [],
  };
}

async function readFileShape(): Promise<FileShape> {
  try {
    const parsed = JSON.parse(await fs.readFile(FILE, "utf8")) as Partial<FileShape>;
    return { ...empty(), ...parsed };
  } catch {
    return empty();
  }
}

async function writeFileShape(data: FileShape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2));
}

function nid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listContent() {
  return (await readFileShape()).content;
}

export async function getContent(id: string) {
  const data = await readFileShape();
  return data.content.find((row) => row.id === id || row.sourceKey === id) ?? null;
}

export async function createContent(input: Omit<StoredContent, "id" | "revision" | "createdAt" | "updatedAt"> & { id?: string }) {
  return enqueue(async () => {
    const data = await readFileShape();
    const now = new Date().toISOString();
    const id = input.id ?? nid("hubc");
    const row: StoredContent = {
      ...input,
      id,
      sourceKey: input.sourceKey || id,
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };
    data.content.push(row);
    await writeFileShape(data);
    return row;
  });
}

export async function updateContent(id: string, patch: Partial<StoredContent>, revision: StoredRevision) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.content.findIndex((row) => row.id === id || row.sourceKey === id);
    if (index === -1) return null;
    const next = { ...data.content[index], ...patch, updatedAt: new Date().toISOString() };
    data.content[index] = next;
    data.revisions.push(revision);
    await writeFileShape(data);
    return next;
  });
}

export async function listRevisions(contentId: string) {
  const data = await readFileShape();
  return data.revisions.filter((row) => row.contentId === contentId);
}

export async function addRevision(revision: StoredRevision) {
  return enqueue(async () => {
    const data = await readFileShape();
    data.revisions.push(revision);
    await writeFileShape(data);
    return revision;
  });
}

export async function getAssignment(coupleLinkId: string, dateKey: string) {
  const data = await readFileShape();
  return data.assignments.find((row) => row.coupleLinkId === coupleLinkId && row.dateKey === dateKey) ?? null;
}

export async function listAssignments(coupleLinkId: string) {
  const data = await readFileShape();
  return data.assignments.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function createAssignment(input: Omit<DailyAssignment, "id" | "createdAt">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const existing = data.assignments.find(
      (row) => row.coupleLinkId === input.coupleLinkId && row.dateKey === input.dateKey,
    );
    if (existing) return existing;
    const row: DailyAssignment = { ...input, id: nid("dayas"), createdAt: new Date().toISOString() };
    data.assignments.push(row);
    await writeFileShape(data);
    return row;
  });
}

export async function listCompletions(coupleLinkId: string, dateKey?: string) {
  const data = await readFileShape();
  return data.completions.filter((row) => row.coupleLinkId === coupleLinkId && (!dateKey || row.dateKey === dateKey));
}

export async function completeDaily(input: Omit<DailyCompletion, "id" | "completedAt">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const existing = data.completions.find(
      (row) => row.coupleLinkId === input.coupleLinkId && row.dateKey === input.dateKey && row.userId === input.userId,
    );
    if (existing) return existing;
    const row: DailyCompletion = { ...input, id: nid("daydone"), completedAt: new Date().toISOString() };
    data.completions.push(row);
    await writeFileShape(data);
    return row;
  });
}

export async function listFavorites(coupleLinkId: string, userId: string) {
  const data = await readFileShape();
  return data.favorites.filter((row) => row.coupleLinkId === coupleLinkId && row.userId === userId);
}

export async function toggleFavorite(input: Omit<DailyFavorite, "id" | "createdAt">) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.favorites.findIndex(
      (row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId && row.contentId === input.contentId,
    );
    if (index >= 0) {
      data.favorites.splice(index, 1);
      await writeFileShape(data);
      return { favorite: false };
    }
    data.favorites.push({ ...input, id: nid("dayfav"), createdAt: new Date().toISOString() });
    await writeFileShape(data);
    return { favorite: true };
  });
}

export async function getReminder(coupleLinkId: string, userId: string) {
  const data = await readFileShape();
  return data.reminders.find((row) => row.coupleLinkId === coupleLinkId && row.userId === userId) ?? null;
}

export async function listEnabledReminders() {
  const data = await readFileShape();
  return data.reminders.filter((row) => row.enabled);
}

export async function setReminder(input: DailyReminder) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.reminders.findIndex(
      (row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId,
    );
    if (index >= 0) data.reminders[index] = input;
    else data.reminders.push(input);
    await writeFileShape(data);
    return input;
  });
}

export async function getConsent(coupleLinkId: string, userId: string) {
  const data = await readFileShape();
  return data.intimacy.find((row) => row.coupleLinkId === coupleLinkId && row.userId === userId) ?? null;
}

export async function setConsent(input: IntimacyConsentRow) {
  return enqueue(async () => {
    const data = await readFileShape();
    const index = data.intimacy.findIndex(
      (row) => row.coupleLinkId === input.coupleLinkId && row.userId === input.userId,
    );
    if (index >= 0) data.intimacy[index] = input;
    else data.intimacy.push(input);
    await writeFileShape(data);
    return input;
  });
}

export async function listDevotionReads(coupleLinkId: string) {
  const data = await readFileShape();
  return data.devotionReads.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function markDevotionRead(input: DevotionRead) {
  return enqueue(async () => {
    const data = await readFileShape();
    const existing = data.devotionReads.find(
      (row) => row.coupleLinkId === input.coupleLinkId && row.contentId === input.contentId && row.userId === input.userId,
    );
    if (existing) return existing;
    data.devotionReads.push(input);
    await writeFileShape(data);
    return input;
  });
}

export function newRevisionId() {
  return nid("hubr");
}
