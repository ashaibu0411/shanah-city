import { promises as fs } from "node:fs";
import path from "node:path";

export type StudioTemplateRow = {
  id: string;
  slug: string;
  category: string;
  title: string;
  layout: string;
  motif: string;
  paper: string;
  ink: string;
  accent: string;
  greeting: string;
  message: string;
  scriptureRef: string | null;
  scriptureText: string | null;
  closing: string;
  status: string;
  sortOrder: number;
  updatedAt: string;
};

export type StudioCardRow = {
  id: string;
  noteId: string;
  coupleLinkId: string;
  templateSlug: string;
  designJson: string;
  createdAt: string;
};

export type StudioDraftRow = {
  id: string;
  coupleLinkId: string;
  userId: string;
  templateSlug: string;
  designJson: string;
  updatedAt: string;
};

export type StudioMediaRow = {
  id: string;
  coupleLinkId: string;
  ownerUserId: string;
  noteId: string | null;
  kind: string;
  contentType: string;
  dataBase64: string;
  byteSize: number;
  durationMs: number | null;
  createdAt: string;
};

export type StudioFavoriteRow = {
  id: string;
  userId: string;
  templateSlug: string;
  createdAt: string;
};

type Shape = {
  templates: StudioTemplateRow[];
  cards: StudioCardRow[];
  drafts: StudioDraftRow[];
  media: StudioMediaRow[];
  favorites: StudioFavoriteRow[];
};

const FILE = path.join(process.cwd(), "data", "couple-love-studio.json");
const EMPTY: Shape = { templates: [], cards: [], drafts: [], media: [], favorites: [] };

async function readShape(): Promise<Shape> {
  try {
    return { ...EMPTY, ...(JSON.parse(await fs.readFile(FILE, "utf8")) as Shape) };
  } catch {
    return { templates: [], cards: [], drafts: [], media: [], favorites: [] };
  }
}

async function writeShape(data: Shape) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data));
}

export async function listStudioTemplates() {
  return (await readShape()).templates;
}

export async function saveStudioTemplate(row: StudioTemplateRow) {
  const data = await readShape();
  const index = data.templates.findIndex((item) => item.id === row.id);
  if (index >= 0) data.templates[index] = row;
  else data.templates.push(row);
  await writeShape(data);
  return row;
}

export async function listStudioCards(coupleLinkId: string) {
  return (await readShape()).cards.filter((row) => row.coupleLinkId === coupleLinkId);
}

export async function getStudioCardByNoteId(noteId: string) {
  return (await readShape()).cards.find((row) => row.noteId === noteId) ?? null;
}

export async function saveStudioCard(row: StudioCardRow) {
  const data = await readShape();
  data.cards.push(row);
  await writeShape(data);
  return row;
}

export async function listStudioDrafts(userId: string, coupleLinkId: string) {
  return (await readShape()).drafts.filter((row) => row.userId === userId && row.coupleLinkId === coupleLinkId);
}

export async function saveStudioDraft(row: StudioDraftRow) {
  const data = await readShape();
  const index = data.drafts.findIndex((item) => item.id === row.id);
  if (index >= 0) data.drafts[index] = row;
  else data.drafts.push(row);
  await writeShape(data);
  return row;
}

export async function deleteStudioDraft(id: string, userId: string) {
  const data = await readShape();
  data.drafts = data.drafts.filter((row) => !(row.id === id && row.userId === userId));
  await writeShape(data);
}

export async function saveStudioMedia(row: StudioMediaRow) {
  const data = await readShape();
  data.media.push(row);
  await writeShape(data);
  return row;
}

export async function getStudioMedia(id: string) {
  return (await readShape()).media.find((row) => row.id === id) ?? null;
}

export async function attachStudioMedia(id: string, noteId: string) {
  const data = await readShape();
  const index = data.media.findIndex((row) => row.id === id);
  if (index < 0) return null;
  data.media[index] = { ...data.media[index], noteId };
  await writeShape(data);
  return data.media[index];
}

export async function deleteStudioMedia(id: string, ownerUserId: string) {
  const data = await readShape();
  data.media = data.media.filter((row) => !(row.id === id && row.ownerUserId === ownerUserId && !row.noteId));
  await writeShape(data);
}

export async function listStudioFavorites(userId: string) {
  return (await readShape()).favorites.filter((row) => row.userId === userId);
}

export async function toggleStudioFavorite(row: StudioFavoriteRow) {
  const data = await readShape();
  const index = data.favorites.findIndex((item) => item.userId === row.userId && item.templateSlug === row.templateSlug);
  if (index >= 0) data.favorites.splice(index, 1);
  else data.favorites.push(row);
  await writeShape(data);
  return data.favorites.filter((item) => item.userId === row.userId);
}
