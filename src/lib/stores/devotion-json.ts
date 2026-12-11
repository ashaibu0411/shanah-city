import { promises as fs } from "fs";
import path from "path";
import {
  estimateReadingTime,
  formatDisplayDateFromInput,
  isDevotionPubliclyVisible,
  pickTodayDevotion,
  sortDevotionsForDisplay,
  defaultScheduleDateInput,
} from "@/lib/devotion-utils";
import type { Devotion } from "@/lib/types";
import { jsonDataDir } from "@/lib/json-data-dir";

function devotionsFile() {
  return path.join(jsonDataDir(), "devotions.json");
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

export async function getDevotions(options?: { includeUnpublished?: boolean; tag?: string }) {
  const devotions = await readJson<Devotion[]>(devotionsFile(), []);
  let sorted = [...devotions].sort(sortDevotionsForDisplay);

  if (options?.tag) {
    sorted = sorted.filter((devotion) => devotion.tags?.includes(options.tag!));
  }

  if (options?.includeUnpublished) {
    return sorted;
  }

  return sorted.filter((devotion) => isDevotionPubliclyVisible(devotion));
}

export async function getTodayDevotion() {
  const devotions = await getDevotions();
  return pickTodayDevotion(devotions);
}

export async function getDevotionById(id: string) {
  const devotions = await getDevotions({ includeUnpublished: true });
  return devotions.find((devotion) => devotion.id === id) ?? null;
}

export async function createDevotion(
  input: Omit<Devotion, "id" | "createdAt" | "updatedAt" | "date" | "readingTime"> & {
    date?: string;
    readingTime?: string;
    publishAt?: string | null;
  },
  author: { id: string; name: string },
) {
  const now = new Date().toISOString();
  const devotion: Devotion = {
    ...input,
    id: `dev-${Date.now()}`,
    date: input.date || formatDisplayDateFromInput(defaultScheduleDateInput()),
    readingTime:
      input.readingTime ||
      estimateReadingTime({
        verse: input.verse,
        content: input.content,
        prayer: input.prayer,
      }),
    authorId: author.id,
    authorName: author.name,
    published: input.published ?? true,
    audioUrl: input.audioUrl,
    audioName: input.audioName,
    publishAt: input.publishAt ?? undefined,
    createdAt: now,
    updatedAt: now,
  };

  const devotions = await getDevotions({ includeUnpublished: true });
  devotions.unshift(devotion);
  await writeJson(devotionsFile(), devotions);
  return devotion;
}

export async function updateDevotion(
  id: string,
  update: Partial<
    Omit<
      Devotion,
      | "id"
      | "createdAt"
      | "audioUrl"
      | "audioName"
      | "artworkSquareUrl"
      | "artworkWideUrl"
      | "artworkBannerUrl"
    >
  > & {
    audioUrl?: string | null;
    audioName?: string | null;
    artworkSquareUrl?: string | null;
    artworkWideUrl?: string | null;
    artworkBannerUrl?: string | null;
  },
) {
  const devotions = await getDevotions({ includeUnpublished: true });
  const index = devotions.findIndex((devotion) => devotion.id === id);
  if (index === -1) return null;

  const merged = {
    ...devotions[index],
    ...update,
  };

  devotions[index] = {
    ...merged,
    readingTime:
      update.readingTime ??
      estimateReadingTime({
        verse: merged.verse,
        content: merged.content,
        prayer: merged.prayer,
      }),
    publishAt:
      update.publishAt === null
        ? undefined
        : update.publishAt ?? devotions[index].publishAt,
    audioUrl:
      update.audioUrl === null
        ? undefined
        : update.audioUrl ?? devotions[index].audioUrl,
    audioName:
      update.audioName === null
        ? undefined
        : update.audioName ?? devotions[index].audioName,
    artworkSquareUrl:
      update.artworkSquareUrl === null
        ? undefined
        : update.artworkSquareUrl ?? devotions[index].artworkSquareUrl,
    artworkWideUrl:
      update.artworkWideUrl === null
        ? undefined
        : update.artworkWideUrl ?? devotions[index].artworkWideUrl,
    artworkBannerUrl:
      update.artworkBannerUrl === null
        ? undefined
        : update.artworkBannerUrl ?? devotions[index].artworkBannerUrl,
    notifiedAt:
      update.notifiedAt === null
        ? undefined
        : update.publishAt && new Date(update.publishAt) > new Date()
          ? undefined
          : update.notifiedAt ?? devotions[index].notifiedAt,
    updatedAt: new Date().toISOString(),
  };

  await writeJson(devotionsFile(), devotions);
  return devotions[index];
}

export async function deleteDevotion(id: string) {
  const devotions = await getDevotions({ includeUnpublished: true });
  const next = devotions.filter((devotion) => devotion.id !== id);
  if (next.length === devotions.length) return false;
  await writeJson(devotionsFile(), next);
  return true;
}

export async function getDevotionsDueForNotification(now = new Date()) {
  const devotions = await getDevotions({ includeUnpublished: true });
  return devotions.filter(
    (devotion) =>
      devotion.published !== false &&
      !devotion.notifiedAt &&
      devotion.publishAt &&
      new Date(devotion.publishAt) <= now,
  );
}

export async function markDevotionNotified(id: string) {
  return updateDevotion(id, { notifiedAt: new Date().toISOString() });
}

export async function clearDevotionNotified(id: string) {
  return updateDevotion(id, { notifiedAt: null });
}
