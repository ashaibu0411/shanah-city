import type { PublicMember } from "@/lib/auth-types";
import { getUserById } from "@/lib/auth-server";
import { assertActiveCoupleWorkspace } from "@/lib/couple-workspace-access-server";
import { partnerIdFromLink } from "@/lib/couple-link-utils";
import { loveNotePush } from "@/lib/couple-notify-payload";
import { notifyLinkedPartner } from "@/lib/couple-partner-notify";
import {
  COUPLE_LOVE_NOTE_TYPES,
  type CoupleLoveNoteRecord,
  type CoupleLoveNoteType,
  LOVE_NOTE_REACTIONS,
  type CoupleLoveNoteView,
  type LoveNoteReactionEmoji,
} from "@/lib/couple-love-note-types";
import { cardsForNotes } from "@/lib/couple-love-studio-server";
import { useDatabase } from "@/lib/use-database";
import * as coupleLoveNoteDb from "@/lib/stores/couple-love-note-db";
import * as coupleLoveNoteJson from "@/lib/stores/couple-love-note-json";

const store = () => (useDatabase() ? coupleLoveNoteDb : coupleLoveNoteJson);

function parseNoteType(value: unknown): CoupleLoveNoteType {
  const raw = String(value ?? "appreciation");
  const allowed = new Set(COUPLE_LOVE_NOTE_TYPES.map((entry) => entry.id));
  return allowed.has(raw as CoupleLoveNoteType) ? (raw as CoupleLoveNoteType) : "appreciation";
}

async function toView(note: CoupleLoveNoteRecord, viewer: PublicMember): Promise<CoupleLoveNoteView> {
  const author = await getUserById(note.fromUserId);
  const isFromMe = note.fromUserId === viewer.id;
  const isUnread = !isFromMe && !note.readAt;

  return {
    ...note,
    reactions: note.reactions ?? [],
    favoriteUserIds: note.favoriteUserIds ?? [],
    fromUserName: author?.name ?? "Spouse",
    isFromMe,
    isUnread,
    isFavorite: (note.favoriteUserIds ?? []).includes(viewer.id),
    isScheduled: Boolean(note.scheduledFor && !note.deliveredAt),
  };
}

function filterNotes(
  notes: CoupleLoveNoteView[],
  options: { q?: string; filter?: string },
) {
  let list = notes;
  const filter = options.filter?.trim();
  if (filter === "received") {
    list = list.filter((note) => !note.isFromMe);
  } else if (filter === "sent") {
    list = list.filter((note) => note.isFromMe);
  } else if (filter === "favorites") {
    list = list.filter((note) => note.isFavorite);
  } else if (filter === "unread") {
    list = list.filter((note) => note.isUnread);
  }

  const q = options.q?.trim().toLowerCase();
  if (!q) return list;

  return list.filter((note) => {
    const haystack = `${note.body} ${note.scriptureRef ?? ""} ${note.noteType}`.toLowerCase();
    return haystack.includes(q);
  });
}

export async function getCoupleLoveNotesForUser(
  user: PublicMember,
  options: { q?: string; filter?: string } = {},
) {
  const link = await assertActiveCoupleWorkspace(user);
  const records = await store().listCoupleLoveNotes(link.id);
  const visible = records.filter(
    (record) => record.fromUserId === user.id || record.deliveredAt || !record.scheduledFor,
  );
  const views = await Promise.all(visible.map((record) => toView(record, user)));
  const designs = await cardsForNotes(link.id);
  for (const view of views) view.studio = designs.get(view.id) ?? null;
  const notes = filterNotes(views, options);
  const unreadCount = views.filter((note) => note.isUnread).length;

  return { coupleLinkId: link.id, notes, unreadCount };
}

async function assertNoteAccess(user: PublicMember, noteId: string) {
  const link = await assertActiveCoupleWorkspace(user);
  const note = await store().getCoupleLoveNoteById(noteId);
  if (!note || note.coupleLinkId !== link.id) {
    throw new Error("Note not found.");
  }
  if (note.fromUserId !== user.id && note.scheduledFor && !note.deliveredAt) {
    throw new Error("Note not found.");
  }
  return { link, note };
}

export async function sendCoupleLoveNoteForUser(user: PublicMember, body: Record<string, unknown>) {
  const link = await assertActiveCoupleWorkspace(user);
  const message = String(body.body ?? "").trim();
  if (!message) throw new Error("Write something for your spouse.");
  if (message.length > 4000) throw new Error("Keep your note under 4,000 characters.");

  const noteType = parseNoteType(body.noteType);
  const scriptureRef = String(body.scriptureRef ?? "").trim();

  if (noteType === "scripture" && !scriptureRef) {
    throw new Error("Add a scripture reference for scripture notes.");
  }

  const replyToId = String(body.replyToId ?? "").trim();
  if (replyToId) {
    const parent = await store().getCoupleLoveNoteById(replyToId);
    if (!parent || parent.coupleLinkId !== link.id) throw new Error("That note is not in your marriage.");
  }
  const scheduledRaw = String(body.scheduledFor ?? "").trim();
  const scheduledFor = scheduledRaw ? new Date(scheduledRaw) : null;
  if (scheduledFor && Number.isNaN(scheduledFor.getTime())) throw new Error("Choose a valid time.");
  const sendLater = Boolean(scheduledFor && scheduledFor.getTime() > Date.now() + 30_000);

  const record = await store().createCoupleLoveNote({
    coupleLinkId: link.id,
    fromUserId: user.id,
    noteType,
    body: message,
    scriptureRef: scriptureRef || undefined,
    replyToId: replyToId || undefined,
    scheduledFor: sendLater ? scheduledFor : null,
    deliveredAt: sendLater ? null : new Date(),
  });

  if (!sendLater) {
    const partnerId = partnerIdFromLink(link, user.id);
    if (partnerId && partnerId !== user.id) {
      const push = loveNotePush(record.id);
      void notifyLinkedPartner({
        partnerId,
        coupleLinkId: link.id,
        kind: "love-note",
        payload: { title: push.title, body: push.body, url: push.url },
        dedupeKey: push.dedupeKey,
      }).catch((error) => {
        console.error("[couples-notify] love note", error instanceof Error ? error.message : "failed");
      });
    }
  }

  const view = await toView(record, user);
  const feed = await getCoupleLoveNotesForUser(user);
  return { note: view, ...feed };
}

export async function markCoupleLoveNoteReadForUser(user: PublicMember, noteId: string) {
  const { note } = await assertNoteAccess(user, noteId);
  if (note.fromUserId === user.id) {
    throw new Error("You cannot mark your own note as read.");
  }
  if (note.readAt) {
    return getCoupleLoveNotesForUser(user);
  }

  await store().markCoupleLoveNoteRead(noteId, new Date());
  return getCoupleLoveNotesForUser(user);
}

export async function reactToCoupleLoveNoteForUser(user: PublicMember, noteId: string, emoji: string) {
  const { note } = await assertNoteAccess(user, noteId);
  if (!LOVE_NOTE_REACTIONS.includes(emoji as LoveNoteReactionEmoji)) {
    throw new Error("Choose one of the available reactions.");
  }
  const next = (note.reactions ?? []).filter((item) => item.userId !== user.id);
  next.push({ emoji: emoji as LoveNoteReactionEmoji, userId: user.id });
  await store().updateCoupleLoveNoteExtras(noteId, { reactions: next });
  return getCoupleLoveNotesForUser(user);
}

export async function favoriteCoupleLoveNoteForUser(user: PublicMember, noteId: string) {
  const { note } = await assertNoteAccess(user, noteId);
  const current = new Set(note.favoriteUserIds ?? []);
  if (current.has(user.id)) current.delete(user.id);
  else current.add(user.id);
  await store().updateCoupleLoveNoteExtras(noteId, { favoriteUserIds: [...current] });
  return getCoupleLoveNotesForUser(user);
}

export async function deleteCoupleLoveNoteForUser(user: PublicMember, noteId: string) {
  await assertNoteAccess(user, noteId);
  await store().deleteCoupleLoveNote(noteId);
  return getCoupleLoveNotesForUser(user);
}
