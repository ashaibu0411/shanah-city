import { randomUUID } from "node:crypto";
import type { PublicMember } from "@/lib/auth-types";
import { assertContentEditor } from "@/lib/couple-content-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { LOVE_STUDIO_TEMPLATES, type LoveStudioLayout, type LoveStudioMotif } from "@/lib/couple-love-studio-library";
import { loveStudioPush } from "@/lib/couple-notify-payload";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import * as noteDb from "@/lib/stores/couple-love-note-db";
import * as noteJson from "@/lib/stores/couple-love-note-json";
import * as db from "@/lib/stores/couple-love-studio-db";
import type { StudioTemplateRow } from "@/lib/stores/couple-love-studio-json";
import * as json from "@/lib/stores/couple-love-studio-json";
import { useDatabase } from "@/lib/use-database";

const noteStore = () => (useDatabase() ? noteDb : noteJson);
const store = () => (useDatabase() ? db : json);

const LAYOUTS = new Set<LoveStudioLayout>(["crest", "letter", "dawn", "night", "frame", "verse", "seal", "ribbon"]);
const MOTIFS = new Set<LoveStudioMotif>(["vine", "ring", "sun", "moon", "olive", "heart", "dove", "star", "wreath", "bloom", "wave", "cross"]);
const COLORS = new Set(["#fff8f4", "#682d42", "#f3e6d4", "#2a1a20", "#d6b78a", "#8a6a45", "#c98d9d"]);
const MAX_IMAGE = 900_000;
const MAX_VOICE = 1_200_000;
const MAX_VOICE_MS = 45_000;

export type LoveStudioDesign = {
  templateSlug: string;
  layout: LoveStudioLayout;
  motif: LoveStudioMotif;
  paper: string;
  ink: string;
  accent: string;
  font: "display" | "plain";
  greeting: string;
  message: string;
  scriptureRef: string;
  scriptureText: string;
  closing: string;
  recipientName: string;
  caption: string;
  photoMediaId: string | null;
  voiceMediaId: string | null;
};

function nowIso() {
  return new Date().toISOString();
}

function clip(value: string, max: number) {
  return value.trim().slice(0, max);
}

export function stripJpegMetadata(bytes: Buffer) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(offset));
      return Buffer.concat(parts);
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      parts.push(bytes.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 3 >= bytes.length) break;
    const size = bytes.readUInt16BE(offset + 2);
    const drop = marker === 0xe1 || marker === 0xe2 || marker === 0xed;
    if (!drop) parts.push(bytes.subarray(offset, offset + 2 + size));
    if (offset + 2 + size > bytes.length) break;
    offset += 2 + size;
  }
  return Buffer.concat(parts);
}

function color(value: unknown, fallback: string) {
  const raw = String(value ?? "").trim().toLowerCase();
  return COLORS.has(raw) ? raw : fallback;
}

export function designFromTemplate(row: StudioTemplateRow, patch: Record<string, unknown> = {}): LoveStudioDesign {
  const layout = LAYOUTS.has(patch.layout as LoveStudioLayout) ? (patch.layout as LoveStudioLayout) : (row.layout as LoveStudioLayout);
  const motif = MOTIFS.has(patch.motif as LoveStudioMotif) ? (patch.motif as LoveStudioMotif) : (row.motif as LoveStudioMotif);
  return {
    templateSlug: row.slug,
    layout,
    motif,
    paper: color(patch.paper, row.paper),
    ink: color(patch.ink, row.ink) === color(patch.paper, row.paper) ? row.ink : color(patch.ink, row.ink),
    accent: color(patch.accent, row.accent),
    font: patch.font === "plain" ? "plain" : "display",
    greeting: clip(typeof patch.greeting === "string" ? patch.greeting : row.greeting, 80),
    message: clip(typeof patch.message === "string" ? patch.message : row.message, 1200),
    scriptureRef: clip(typeof patch.scriptureRef === "string" ? patch.scriptureRef : row.scriptureRef ?? "", 80),
    scriptureText: clip(typeof patch.scriptureText === "string" ? patch.scriptureText : row.scriptureText ?? "", 240),
    closing: clip(typeof patch.closing === "string" ? patch.closing : row.closing, 40),
    recipientName: clip(typeof patch.recipientName === "string" ? patch.recipientName : "", 80),
    caption: clip(typeof patch.caption === "string" ? patch.caption : "", 160),
    photoMediaId: typeof patch.photoMediaId === "string" && patch.photoMediaId ? patch.photoMediaId : null,
    voiceMediaId: typeof patch.voiceMediaId === "string" && patch.voiceMediaId ? patch.voiceMediaId : null,
  };
}

export async function ensureLoveStudioTemplates() {
  const existing = await store().listStudioTemplates();
  for (const [index, seed] of LOVE_STUDIO_TEMPLATES.entries()) {
    if (existing.some((row) => row.slug === seed.slug)) continue;
    await store().saveStudioTemplate({
      id: `studio-${seed.slug}`,
      slug: seed.slug,
      category: seed.category,
      title: seed.title,
      layout: seed.layout,
      motif: seed.motif,
      paper: seed.paper,
      ink: seed.ink,
      accent: seed.accent,
      greeting: seed.greeting,
      message: seed.message,
      scriptureRef: seed.scriptureRef ?? null,
      scriptureText: seed.scriptureText ?? null,
      closing: seed.closing,
      status: "published",
      sortOrder: index,
      updatedAt: nowIso(),
    });
  }
}

function publicTemplate(row: StudioTemplateRow) {
  return {
    slug: row.slug,
    category: row.category,
    title: row.title,
    layout: row.layout,
    motif: row.motif,
    paper: row.paper,
    ink: row.ink,
    accent: row.accent,
    greeting: row.greeting,
    message: row.message,
    scriptureRef: row.scriptureRef,
    scriptureText: row.scriptureText,
    closing: row.closing,
    status: row.status,
  };
}

export async function listLoveStudioForMember(user: PublicMember) {
  const link = await assertActiveCoupleWorkspace(user);
  await ensureLoveStudioTemplates();
  const templates = (await store().listStudioTemplates()).filter((row) => row.status === "published");
  const favorites = await store().listStudioFavorites(user.id);
  const drafts = await store().listStudioDrafts(user.id, link.id);
  const notes = await noteStore().listCoupleLoveNotes(link.id);
  const cards = await store().listStudioCards(link.id);
  const visibleNotes = new Set(
    notes.filter((note) => note.fromUserId === user.id || note.deliveredAt || !note.scheduledFor).map((note) => note.id),
  );
  return {
    templates: templates.map(publicTemplate),
    favorites: favorites.map((row) => row.templateSlug),
    drafts: drafts.map((row) => ({ id: row.id, templateSlug: row.templateSlug, design: JSON.parse(row.designJson) as LoveStudioDesign, updatedAt: row.updatedAt })),
    sent: cards
      .filter((card) => visibleNotes.has(card.noteId))
      .map((card) => {
        const note = notes.find((item) => item.id === card.noteId);
        return {
          noteId: card.noteId,
          design: JSON.parse(card.designJson) as LoveStudioDesign,
          fromMe: note?.fromUserId === user.id,
          scheduled: Boolean(note?.scheduledFor && !note?.deliveredAt),
          createdAt: note?.createdAt ?? card.createdAt,
        };
      }),
  };
}

export async function cardsForNotes(coupleLinkId: string) {
  const cards = await store().listStudioCards(coupleLinkId);
  return new Map(cards.map((card) => [card.noteId, JSON.parse(card.designJson) as LoveStudioDesign]));
}

export async function saveLoveStudioDraft(user: PublicMember, input: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  await ensureLoveStudioTemplates();
  const template = (await store().listStudioTemplates()).find((row) => row.slug === String(input.templateSlug ?? "") && row.status === "published");
  if (!template) throw new Error("Choose a published card.");
  const design = designFromTemplate(template, input);
  if (!design.message) throw new Error("Write a message before saving the draft.");
  const existingId = typeof input.draftId === "string" ? input.draftId.trim() : "";
  const mine = await store().listStudioDrafts(user.id, link.id);
  if (existingId && !mine.some((row) => row.id === existingId)) throw new Error("Draft not found.");
  const id = existingId || randomUUID();
  await store().saveStudioDraft({
    id,
    coupleLinkId: link.id,
    userId: user.id,
    templateSlug: template.slug,
    designJson: JSON.stringify(design),
    updatedAt: nowIso(),
  });
  return { ...(await listLoveStudioForMember(user)), draftId: id };
}

export async function deleteLoveStudioDraft(user: PublicMember, draftId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  await store().deleteStudioDraft(draftId, user.id);
  void link;
  return listLoveStudioForMember(user);
}

export async function favoriteLoveStudioTemplate(user: PublicMember, slug: string) {
  await assertActiveCoupleWorkspace(user);
  await store().toggleStudioFavorite({ id: randomUUID(), userId: user.id, templateSlug: slug, createdAt: nowIso() });
  return listLoveStudioForMember(user);
}

async function ownedMedia(userId: string, coupleLinkId: string, mediaId: string | null, kind: "photo" | "voice") {
  if (!mediaId) return null;
  const media = await store().getStudioMedia(mediaId);
  if (!media || media.ownerUserId !== userId || media.coupleLinkId !== coupleLinkId || media.kind !== kind) {
    throw new Error("That attachment is not available.");
  }
  if (media.noteId) throw new Error("That attachment was already sent.");
  return media;
}

export async function sendLoveStudioCard(user: PublicMember, input: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  await ensureLoveStudioTemplates();
  const template = (await store().listStudioTemplates()).find((row) => row.slug === String(input.templateSlug ?? "") && row.status === "published");
  if (!template) throw new Error("Choose a published card.");
  const design = designFromTemplate(template, input);
  if (design.message.length < 2) throw new Error("Write a message for your spouse.");
  await ownedMedia(user.id, link.id, design.photoMediaId, "photo");
  await ownedMedia(user.id, link.id, design.voiceMediaId, "voice");
  const scheduledRaw = String(input.scheduledFor ?? "").trim();
  const scheduledFor = scheduledRaw ? new Date(scheduledRaw) : null;
  if (scheduledFor && Number.isNaN(scheduledFor.getTime())) throw new Error("Choose a valid time.");
  const sendLater = Boolean(scheduledFor && scheduledFor.getTime() > Date.now() + 30_000);
  const note = await noteStore().createCoupleLoveNote({
    coupleLinkId: link.id,
    fromUserId: user.id,
    noteType: template.category === "scripture" ? "scripture" : template.category === "anniversary" ? "anniversary" : "romance",
    body: design.message,
    scriptureRef: design.scriptureRef || undefined,
    scheduledFor: sendLater ? scheduledFor : null,
    deliveredAt: sendLater ? null : new Date(),
  });
  const frozen = { ...design };
  await store().saveStudioCard({
    id: randomUUID(),
    noteId: note.id,
    coupleLinkId: link.id,
    templateSlug: template.slug,
    designJson: JSON.stringify(frozen),
    createdAt: nowIso(),
  });
  if (design.photoMediaId) await store().attachStudioMedia(design.photoMediaId, note.id);
  if (design.voiceMediaId) await store().attachStudioMedia(design.voiceMediaId, note.id);
  if (typeof input.draftId === "string") await store().deleteStudioDraft(input.draftId, user.id);
  if (!sendLater) {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId && partnerId !== user.id) {
      const push = loveStudioPush(note.id, design.voiceMediaId ? "voice" : "card");
      await notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "love-studio",
        payload: { title: push.title, body: push.body, url: push.url },
        dedupeKey: push.dedupeKey,
      });
    }
  }
  return { noteId: note.id, scheduled: sendLater, ...(await listLoveStudioForMember(user)) };
}

export async function saveLoveStudioMedia(user: PublicMember, input: { kind: string; contentType: string; dataBase64: string; durationMs?: number }) {
  const link = await assertActiveCoupleWorkspace(user);
  const kind = input.kind === "voice" ? "voice" : input.kind === "photo" ? "photo" : "";
  if (!kind) throw new Error("Choose a photograph or a voice message.");
  const raw = input.dataBase64.replace(/^data:[^;]+;base64,/, "").trim();
  let bytes = Buffer.from(raw, "base64");
  if (!bytes.length) throw new Error("The file was empty.");
  let contentType = input.contentType;
  if (kind === "photo") {
    bytes = Buffer.from(stripJpegMetadata(bytes));
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("Photographs must be JPEG images.");
    if (bytes.length > MAX_IMAGE) throw new Error("Photograph must be under about 900 KB.");
    contentType = "image/jpeg";
  } else {
    const allowed = new Set(["audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg", "audio/wav", "audio/aac"]);
    if (!allowed.has(contentType)) throw new Error("This recording format is not supported.");
    if (bytes.length > MAX_VOICE) throw new Error("Voice message must be under about 1 MB.");
    if ((input.durationMs ?? 0) > MAX_VOICE_MS) throw new Error("Keep the recording under 45 seconds.");
  }
  const saved = await store().saveStudioMedia({
    id: randomUUID(),
    coupleLinkId: link.id,
    ownerUserId: user.id,
    noteId: null,
    kind,
    contentType,
    dataBase64: bytes.toString("base64"),
    byteSize: bytes.length,
    durationMs: kind === "voice" ? Math.min(input.durationMs ?? 0, MAX_VOICE_MS) : null,
    createdAt: nowIso(),
  });
  return { id: saved.id, kind: saved.kind, contentType: saved.contentType };
}

export async function removeUnsentLoveStudioMedia(user: PublicMember, mediaId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  await store().deleteStudioMedia(mediaId, user.id);
  void link;
  return { removed: true };
}

export async function readLoveStudioMedia(user: PublicMember, mediaId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const media = await store().getStudioMedia(mediaId);
  if (!media || media.coupleLinkId !== link.id) throw new Error("That file is not available.");
  if (media.ownerUserId === user.id) return media;
  if (!media.noteId) throw new Error("That file is not available.");
  const note = await noteStore().getCoupleLoveNoteById(media.noteId);
  if (!note || note.coupleLinkId !== link.id || !note.deliveredAt) throw new Error("That file is not available.");
  return media;
}

export async function listLoveStudioForEditor(user: PublicMember | null) {
  const editor = await assertContentEditor(user);
  await ensureLoveStudioTemplates();
  void editor;
  const templates = await store().listStudioTemplates();
  return {
    templates: templates.map(publicTemplate),
    counts: {
      total: templates.length,
      published: templates.filter((row) => row.status === "published").length,
      archived: templates.filter((row) => row.status === "archived").length,
    },
  };
}

export async function updateLoveStudioTemplate(user: PublicMember | null, slug: string, patch: Record<string, unknown>) {
  const editor = await assertContentEditor(user);
  await ensureLoveStudioTemplates();
  const current = (await store().listStudioTemplates()).find((row) => row.slug === slug);
  if (!current) throw new Error("Card not found.");
  const status = patch.status === "archived" || patch.status === "published" || patch.status === "draft" ? patch.status : current.status;
  await store().saveStudioTemplate({
    ...current,
    title: typeof patch.title === "string" ? clip(patch.title, 80) : current.title,
    message: typeof patch.message === "string" ? clip(patch.message, 1200) : current.message,
    greeting: typeof patch.greeting === "string" ? clip(patch.greeting, 80) : current.greeting,
    closing: typeof patch.closing === "string" ? clip(patch.closing, 40) : current.closing,
    status,
    updatedAt: nowIso(),
  });
  void editor;
  return listLoveStudioForEditor(user);
}
