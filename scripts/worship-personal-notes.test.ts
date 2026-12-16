import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PublicMember } from "../src/lib/auth-types";
import { prisma } from "../src/lib/db";
import {
  deletePersonalNote,
  getPersonalNote,
  getSharedPersonalNote,
  listPersonalNotes,
  listSharedNotes,
  PersonalNoteConflictError,
  readPersonalNoteAudioForUser,
  savePersonalNote,
  sharePersonalNote,
} from "../src/lib/worship-personal-notes";

const actor = (id: string) => ({ id, name: id, email: `${id}@local-qa.invalid`, campusId: "colorado", passwordHash: "" } as PublicMember);

async function main() {
  const configured = new URL(process.env.DATABASE_URL ?? "");
  if (configured.hostname !== "127.0.0.1" || configured.port !== "55489" || configured.pathname !== "/shanah_worship_sprint_g_qa" || configured.username !== "studioqa" || configured.password) {
    throw new Error("Refusing note integration writes outside 127.0.0.1:55489/shanah_worship_sprint_g_qa.");
  }
  const identity = await prisma.$queryRaw<Array<{ host: string; port: number; db: string }>>`select inet_server_addr()::text as host, inet_server_port() as port, current_database() as db`;
  if (!/^127\.0\.0\.1(?:\/32)?$/.test(identity[0]?.host ?? "") || identity[0]?.port !== 55489 || identity[0]?.db !== "shanah_worship_sprint_g_qa") {
    throw new Error("Connected PostgreSQL identity is not isolated Sprint G QA.");
  }
  const ownerId = "qa-staging-worship-member";
  const memberId = "qa-staging-worship-instrumentalist";
  const leaderId = "qa-staging-worship-leader";
  const outsiderId = "qa-staging-worship-outsider";
  const note = await savePersonalNote(ownerId, {
    title: "Harmony", content: "Keep the alto cue", category: "song", contextType: "song", contextId: "song-stable-id",
  });
  assert(note, "note creation returns an owner-scoped record");
  const voiceId = `chat-${randomUUID()}`;
  await prisma.chatAttachmentMeta.create({ data: { id: voiceId, ownerId, groupId: null, threadId: null, contentType: "audio/webm", filename: "qa-notes-audio-missing.webm", createdAt: new Date() } });
  try {
    assert.equal(await getPersonalNote(memberId, note.id), null, "other Worship member cannot read private note");
    assert.equal((await listPersonalNotes(memberId, "alto")).length, 0, "search is owner isolated");
    assert.equal(await getSharedPersonalNote(actor(memberId), note.id), null, "private note is absent from shared reads");
    assert.equal(await readPersonalNoteAudioForUser(actor(memberId), note.id, voiceId), null, "private recording is owner isolated");

    const flags = await savePersonalNote(ownerId, { id: note.id, expectedUpdatedAt: note.updatedAt, favorite: true, pinned: true });
    assert.equal(flags?.content, note.content, "metadata updates preserve body content");
    assert.equal(flags?.title, note.title, "metadata updates preserve title");
    assert.equal(flags?.favorite, true);
    assert(flags?.pinnedAt);

    await assert.rejects(
      savePersonalNote(ownerId, { id: note.id, expectedUpdatedAt: note.updatedAt, content: "stale overwrite" }),
      PersonalNoteConflictError,
      "stale edits are rejected",
    );
    assert.equal((await getPersonalNote(ownerId, note.id))?.content, note.content, "stale write leaves latest body intact");

    const body = await savePersonalNote(ownerId, { id: note.id, expectedUpdatedAt: flags!.updatedAt, content: "Use the alto entrance after the bridge." });
    assert.equal(body?.content, "Use the alto entrance after the bridge.");
    const archive = await savePersonalNote(ownerId, { id: note.id, expectedUpdatedAt: body!.updatedAt, archived: true });
    assert.equal(archive?.content, body?.content, "archive action does not replace content");
    assert(archive?.archivedAt);
    const restored = await savePersonalNote(ownerId, { id: note.id, expectedUpdatedAt: archive!.updatedAt, archived: false });
    assert.equal(restored?.archivedAt, null);
    const withRecording = await savePersonalNote(ownerId, { id: note.id, expectedUpdatedAt: restored!.updatedAt, attachmentIds: [voiceId] });

    await sharePersonalNote(ownerId, note.id, "worship-team", true);
    assert.equal((await getSharedPersonalNote(actor(memberId), note.id))?.content, withRecording?.content, "explicit team share grants recipient read access");
    assert.equal((await listSharedNotes(actor(memberId))).some((item) => item.id === note.id), true);
    assert.equal(await readPersonalNoteAudioForUser(actor(memberId), note.id, voiceId).then(Boolean), true, "shared recipient can access an attached recording");
    assert.equal(await getSharedPersonalNote(actor(outsiderId), note.id), null, "non-Worship account cannot read shared notes");
    await sharePersonalNote(ownerId, note.id, "worship-team", false);
    assert.equal(await getSharedPersonalNote(actor(memberId), note.id), null, "revocation immediately removes recipient access");
    assert.equal(await readPersonalNoteAudioForUser(actor(memberId), note.id, voiceId), null, "revocation also removes recording access");

    await sharePersonalNote(ownerId, note.id, "worship-leaders", true);
    assert.equal(await getSharedPersonalNote(actor(leaderId), note.id).then(Boolean), true, "explicit leader share grants access");
    assert.equal(await getSharedPersonalNote(actor(memberId), note.id), null, "leader-only share is not visible to ordinary member");
    assert.equal(await getSharedPersonalNote(actor(outsiderId), note.id), null, "leader-only share is not visible to non-member");
    await sharePersonalNote(ownerId, note.id, "private");

    // A song context uses the stable catalog song ID, so later setlists point to this same note.
    const futureSetlist = await getPersonalNote(ownerId, note.id);
    assert.equal(futureSetlist?.contextType, "song");
    assert.equal(futureSetlist?.contextId, "song-stable-id");
    assert.equal(await deletePersonalNote(memberId, note.id), false, "another account cannot delete the note");
    assert.equal(await deletePersonalNote(ownerId, note.id), true, "owner can delete note");
    const softDeleted = await prisma.chatAttachmentMeta.findFirst({ where: { id: voiceId, ownerId } });
    assert(softDeleted?.deletedAt, "deleting a note revokes its personal recording metadata");
  } finally {
    await prisma.worshipPersonalNote.deleteMany({ where: { ownerId } });
    await prisma.chatAttachmentMeta.deleteMany({ where: { id: voiceId, ownerId } });
  }
  console.log("PASS notes ownership, metadata preservation, stale-write rejection, sharing, revocation, context, audio ACL, and deletion");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
