import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chdir } from "node:process";

process.env.USE_DATABASE = "0";
process.env.MARRIAGE_E2E_ISOLATED = "1";
delete process.env.DATABASE_URL;
delete process.env.DIRECT_URL;
delete process.env.DIRECT_DATABASE_URL;
delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
delete process.env.VAPID_SUBJECT;
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
delete process.env.APNS_KEY_P8;

const isolated = mkdtempSync(join(tmpdir(), "love-studio-"));
chdir(isolated);
const logs: string[] = [];
const original = console.info;
console.info = (...args: unknown[]) => {
  logs.push(args.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" "));
  original(...args);
};

async function main() {
  const library = await import("../src/lib/couple-love-studio-library");
  const studio = await import("../src/lib/couple-love-studio-server");
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const cardSource = readFileSync(new URL("../src/components/couples/LoveStudioCard.tsx", import.meta.url), "utf8");
  const pageSource = readFileSync(new URL("../src/components/couples/CouplesLoveStudio.tsx", import.meta.url), "utf8");
  assert.equal(cardSource.includes("autoPlay"), false);
  assert.equal(pageSource.includes("getUserMedia"), true);
  assert.match(pageSource, /This phone cannot record/);

  const counts = library.loveStudioLibraryCounts();
  assert.equal(counts.total, 190);
  assert.equal(counts.byCategory.romantic, 30);
  assert.equal(counts.byCategory.appreciation, 20);
  assert.equal(counts.byCategory.morning, 15);
  assert.equal(counts.byCategory.evening, 15);
  assert.equal(counts.byCategory.anniversary, 20);
  assert.equal(counts.byCategory.birthday, 15);
  assert.equal(counts.byCategory.encouragement, 20);
  assert.equal(counts.byCategory.reconciliation, 15);
  assert.equal(counts.byCategory.scripture, 20);
  assert.equal(counts.byCategory["just-because"], 20);
  const messages = library.LOVE_STUDIO_TEMPLATES.map((item) => item.message);
  assert.equal(new Set(messages).size, 190);
  const romanticLayouts = new Set(library.LOVE_STUDIO_TEMPLATES.filter((item) => item.category === "romantic").map((item) => item.layout));
  assert.ok(romanticLayouts.size > 3);

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0xff, 0xd9]);
  const stripped = studio.stripJpegMetadata(jpeg);
  assert.equal(stripped.includes(0xe1), false);

  const password = "isolated-test-password";
  const make = async (name: string, email: string) => auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Studio", "ada.studio@shanah-city-qa.invalid");
  const ben = await make("Ben Studio", "ben.studio@shanah-city-qa.invalid");
  const editor = await make("Editor Studio", "editor.studio@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");
  process.env.ADMIN_BOOTSTRAP_EMAIL = editor.email;

  const libraryView = await studio.listLoveStudioForMember(ada);
  assert.equal(libraryView.templates.length, 190);
  const secret = "the cedar drawer draft";
  const template = libraryView.templates[0];
  await studio.saveLoveStudioDraft(ada, { templateSlug: template.slug, message: secret, recipientName: "Ben" });
  const editorJson = JSON.stringify(await studio.listLoveStudioForEditor(editor));
  assert.equal(editorJson.includes(secret), false);
  const benLibrary = await studio.listLoveStudioForMember(ben);
  assert.equal(JSON.stringify(benLibrary.drafts).includes(secret), false);

  const photo = await studio.saveLoveStudioMedia(ada, { kind: "photo", contentType: "image/jpeg", dataBase64: stripped.toString("base64") });
  logs.length = 0;
  const sent = await studio.sendLoveStudioCard(ada, { templateSlug: template.slug, message: secret, photoMediaId: photo.id, recipientName: "Ben" });
  assert.equal(logs.join("\n").includes(secret), false);
  assert.equal(logs.some((line) => line.includes("love-studio")), true);
  const benNotes = await (await import("../src/lib/couple-love-note-server")).getCoupleLoveNotesForUser(ben);
  const received = benNotes.notes.find((note) => note.id === sent.noteId);
  assert.ok(received?.studio);
  assert.equal(received?.studio?.message, secret);
  await studio.readLoveStudioMedia(ben, photo.id);

  const future = new Date(Date.now() + 86_400_000).toISOString();
  const voice = await studio.saveLoveStudioMedia(ada, { kind: "voice", contentType: "audio/webm", dataBase64: Buffer.from("voice").toString("base64"), durationMs: 1000 });
  const scheduled = await studio.sendLoveStudioCard(ada, { templateSlug: libraryView.templates[1].slug, message: "a scheduled surprise line", voiceMediaId: voice.id, scheduledFor: future });
  const hidden = await (await import("../src/lib/couple-love-note-server")).getCoupleLoveNotesForUser(ben);
  assert.equal(hidden.notes.some((note) => note.id === scheduled.noteId), false);
  await assert.rejects(() => studio.readLoveStudioMedia(ben, voice.id), /not available/);
  await studio.readLoveStudioMedia(ada, voice.id);

  await studio.updateLoveStudioTemplate(editor, template.slug, { message: "edited after sending" });
  const still = (await (await import("../src/lib/couple-love-note-server")).getCoupleLoveNotesForUser(ben)).notes.find((note) => note.id === sent.noteId);
  assert.equal(still?.studio?.message, secret);
  await studio.updateLoveStudioTemplate(editor, libraryView.templates[2].slug, { status: "archived" });
  const afterArchive = await studio.listLoveStudioForMember(ada);
  assert.equal(afterArchive.templates.some((item) => item.slug === libraryView.templates[2].slug), false);

  console.info("love studio tests passed", counts);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
