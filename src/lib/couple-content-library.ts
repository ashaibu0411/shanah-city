import {
  GAME_CONTENT,
  GAME_FORMATS,
  type GameChoice,
  type GameContentItem,
  type GameFormat,
} from "@/lib/couple-game-catalog";
import { CONTENT_EXPANSION } from "@/lib/couple-content-expansion";

/** Intimacy Corner stays off until privacy controls and content are explicitly approved. */
export const INTIMACY_CORNER_ENABLED = false;

export const CONTENT_STATUSES = ["draft", "reviewed", "published", "archived", "restricted"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export type ContentAudience = "couple" | "intimacy";
export type ContentKind =
  | "question"
  | "card"
  | "activity"
  | "date-idea"
  | "challenge"
  | "devotional"
  | "intimacy";

export type LibraryRecord = GameContentItem & {
  kind: ContentKind;
  audience: ContentAudience;
  status: ContentStatus;
  title: string;
  body: Record<string, unknown>;
};

export function normalizePrompt(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function kindFor(item: GameContentItem): ContentKind {
  if (item.formatId === "daily") return "challenge";
  if (item.formatId === "date-roulette" || item.formatId === "mystery-date") return "date-idea";
  if (item.formatId === "wheel" || item.formatId === "bingo" || item.formatId === "dream" || item.formatId === "adventure") {
    return "activity";
  }
  if (item.category === "intimacy") return "intimacy";
  if (item.formatId === "seven-days") return "challenge";
  if (item.choices || item.formatId === "most-likely" || item.formatId === "know-me" || item.formatId === "match-me") {
    return "question";
  }
  return "card";
}

function asRecord(item: GameContentItem, extra?: Partial<LibraryRecord>): LibraryRecord {
  return {
    ...item,
    kind: extra?.kind ?? kindFor(item),
    audience: extra?.audience ?? (item.category === "intimacy" ? "intimacy" : "couple"),
    status: extra?.status ?? (item.category === "intimacy" ? "restricted" : "published"),
    title: extra?.title ?? "",
    body: extra?.body ?? {},
    choices: item.choices,
    squares: item.squares,
  };
}

export function builtInLibrary(): LibraryRecord[] {
  const seeded = GAME_CONTENT.map((item) => asRecord(item));
  return [...seeded, ...CONTENT_EXPANSION];
}

export function isPlayable(record: LibraryRecord, now = new Date()) {
  if (!INTIMACY_CORNER_ENABLED && (record.audience === "intimacy" || record.category === "intimacy" || record.status === "restricted")) {
    return false;
  }
  if (record.status === "archived" || record.status === "draft" || record.status === "restricted") return false;
  if (record.status === "published") return record.audience === "couple";
  if (record.status === "reviewed" && record.body.publishAt) {
    const at = new Date(String(record.body.publishAt));
    return !Number.isNaN(at.getTime()) && at.getTime() <= now.getTime() && record.audience === "couple";
  }
  return false;
}

export function playableLibrary(now = new Date()) {
  return builtInLibrary().filter((record) => isPlayable(record, now));
}

export function libraryReport(now = new Date()) {
  const records = builtInLibrary();
  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const record of records) {
    byCategory[record.category] = (byCategory[record.category] ?? 0) + 1;
    byStatus[record.status] = (byStatus[record.status] ?? 0) + 1;
  }
  const prompts = new Set(records.map((record) => normalizePrompt(record.prompt)));
  return {
    total: records.length,
    uniquePrompts: prompts.size,
    published: records.filter((record) => isPlayable(record, now)).length,
    restricted: records.filter((record) => record.status === "restricted" || record.audience === "intimacy").length,
    byCategory,
    byStatus,
    formats: GAME_FORMATS.filter((format) => format.live).map((format) => format.id),
  };
}

export function assertUniqueLibrary() {
  const records = builtInLibrary();
  const prompts = new Set<string>();
  const ids = new Set<string>();
  for (const record of records) {
    if (ids.has(record.id)) throw new Error(`Duplicate content id ${record.id}`);
    ids.add(record.id);
    const key = normalizePrompt(record.prompt);
    if (!key) throw new Error(`Empty prompt ${record.id}`);
    if (prompts.has(key)) throw new Error(`Duplicate prompt ${record.id}`);
    prompts.add(key);
    if (record.formatId !== "daily" && record.kind !== "devotional" && !GAME_FORMATS.some((format) => format.id === record.formatId)) {
      throw new Error(`Missing format ${record.formatId}`);
    }
  }
}

export function playableForFormat(formatId: string, now = new Date()) {
  return playableLibrary(now).filter((record) => record.formatId === formatId);
}

export function builtInById(id: string) {
  return builtInLibrary().find((record) => record.id === id) ?? null;
}

export type { GameChoice, GameContentItem, GameFormat };
