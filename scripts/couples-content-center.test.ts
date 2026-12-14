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
delete process.env.APNS_KEY_ID;
delete process.env.APNS_TEAM_ID;

const isolated = mkdtempSync(join(tmpdir(), "couples-content-"));
chdir(isolated);

async function main() {
  const serverSource = readFileSync(new URL("../src/lib/couple-content-server.ts", import.meta.url), "utf8");
  assert.equal(serverSource.includes("CoupleGameAnswer"), false);
  assert.equal(serverSource.includes("couple-love-note"), false);
  assert.equal(serverSource.includes("couple-calendar"), false);

  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const library = await import("../src/lib/couple-content-library");
  const content = await import("../src/lib/couple-content-server");
  const daily = await import("../src/lib/couple-daily-server");
  const intimacy = await import("../src/lib/couple-intimacy-server");
  const marriage = await import("../src/lib/couple-marriage-library-server");
  const engine = await import("../src/lib/couple-game-engine-server");
  const reminders = await import("../src/lib/couple-reminders-server");

  library.assertUniqueLibrary();
  const report = library.libraryReport();
  assert.ok(report.uniquePrompts >= 1000, `unique prompts ${report.uniquePrompts}`);
  assert.ok(report.byCategory.fun >= 150);
  assert.ok(report.byCategory.know >= 150);
  assert.ok(report.byCategory.deep >= 150);
  assert.ok(report.byCategory.romance >= 150);
  assert.ok(report.byCategory.faith >= 100);
  assert.ok(report.byCategory.challenge >= 100);
  assert.ok(report.byCategory.date >= 100);
  assert.equal(report.byCategory.intimacy >= 100, true);
  assert.equal(report.byStatus.restricted, report.byCategory.intimacy);
  assert.equal(library.INTIMACY_CORNER_ENABLED, false);
  assert.equal(report.byStatus.draft, 2);
  const publishedFaith = library.builtInLibrary().filter((item) => item.category === "faith" && item.kind !== "devotional" && item.status === "published");
  assert.ok(publishedFaith.length >= 100, `faith cards ${publishedFaith.length}`);

  const password = "isolated-test-password";
  const make = async (name: string, email: string) => auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Content", "ada.content@shanah-city-qa.invalid");
  const ben = await make("Ben Content", "ben.content@shanah-city-qa.invalid");
  const outsider = await make("Outsider Content", "outsider.content@shanah-city-qa.invalid");
  const editor = await make("Editor Content", "editor.content@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");

  await assert.rejects(() => content.assertContentEditor(outsider), /content editors/);
  process.env.ADMIN_BOOTSTRAP_EMAIL = editor.email;
  await content.assertContentEditor(editor);

  const started = await engine.startCoupleGame(ada, { formatId: "know-me" });
  assert.equal(started.exhausted, false);
  if (started.exhausted) return;
  const secret = "the private blue notebook";
  await engine.submitCoupleGameAnswer(ada, started.session.id, { text: secret });
  const listed = JSON.stringify(await content.listContentForEditor({}));
  assert.equal(listed.includes(secret), false);
  await assert.rejects(() => engine.openCoupleGame(outsider, started.session.id), /marriage/);
  await assert.rejects(() => engine.startCoupleGame(ada, { formatId: "intimacy-cards" }), /not available/);

  const firstId = started.session.contentIds[0];
  const opened = await engine.openCoupleGame(ada, started.session.id);
  const originalPrompt = opened.view?.prompt;
  await content.updateEditorContent(editor.id, firstId, { status: "archived" });
  const still = await engine.openCoupleGame(ada, started.session.id);
  assert.equal(still.view?.prompt, originalPrompt);
  const next = await engine.startCoupleGame(ada, { formatId: "know-me" });
  assert.equal(next.exhausted, false);
  if (!next.exhausted) assert.notEqual(next.session.contentIds[0], firstId);

  const prompt = "A scheduled question that did not exist in the built-in deck.";
  const created = await content.createEditorContent(editor.id, {
    prompt,
    category: "know",
    kind: "question",
    formatId: "know-me",
    status: "reviewed",
    publishAt: new Date(Date.now() - 60_000).toISOString(),
  });
  assert.equal(created.created, true);
  const duplicate = await content.createEditorContent(editor.id, { prompt, category: "know", kind: "question", formatId: "know-me" });
  assert.equal(duplicate.created, false);
  const pool = await content.playablePool("know-me");
  assert.equal(pool.some((item) => item.prompt === prompt), true);
  const future = await content.createEditorContent(editor.id, {
    prompt: "A future question that should stay unpublished.",
    category: "know",
    kind: "question",
    formatId: "know-me",
    status: "reviewed",
    publishAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  assert.equal(future.created, true);
  const later = await content.playablePool("know-me");
  assert.equal(later.some((item) => item.prompt.includes("future question")), false);

  await assert.rejects(
    () => content.createEditorContent(editor.id, { prompt: "A private card.", category: "intimacy", kind: "intimacy", formatId: "intimacy-cards", status: "published" }),
    /unpublished/,
  );

  const today = await daily.getDailyChallenge(ada);
  const again = await daily.getDailyChallenge(ada);
  assert.equal(today.challenge?.id, again.challenge?.id);
  assert.equal(JSON.stringify(daily.dailyReminderCopy(ada.id, today.dateKey)).includes(today.challenge?.prompt ?? "missing"), false);
  const done = await daily.completeDailyChallenge(ada);
  assert.equal(done.mineCompleted, true);
  const quiet = await reminders.processCoupleReminders(new Date("2026-12-14T18:00:00.000Z"));
  assert.equal(typeof quiet.daily, "number");

  await intimacy.setIntimacyConsent(ada, "opted-in", true);
  await intimacy.setIntimacyConsent(ben, "opted-in", true);
  const corner = await intimacy.getIntimacyCorner(ada);
  assert.equal(corner.enabled, false);
  assert.equal(corner.open, false);
  const sample = library.builtInLibrary().find((item) => item.category === "intimacy");
  assert.equal(JSON.stringify(corner).includes(sample?.prompt ?? "no-intimacy"), false);
  await assert.rejects(() => engine.startCoupleGame(ada, { formatId: "intimacy-cards" }), /not available/);
  await intimacy.setIntimacyConsent(ben, "withdrawn", false);
  const withdrawn = await intimacy.getIntimacyCorner(ada);
  assert.equal(withdrawn.partner, "withdrawn");

  const before = await marriage.listMarriageLibrary(ada);
  assert.equal(before.items.some((item) => item.id === "mdev-001"), false);
  await assert.rejects(() => content.updateEditorContent(editor.id, "mdev-001", { status: "published" }), /pastoral review/);
  const reviews = await import("../src/lib/couple-shared-life-server");
  await reviews.saveDevotionReviewForEditor("mdev-001", editor.id, {
    scriptureOk: true,
    writingOk: true,
    prayerOk: true,
    pastoralOk: true,
  });
  await content.updateEditorContent(editor.id, "mdev-001", { status: "published" });
  const after = await marriage.listMarriageLibrary(ada);
  assert.equal(after.items.some((item) => item.id === "mdev-001"), true);
  const reading = await marriage.openMarriageLibraryItem(ada, "mdev-001");
  assert.ok(reading.blocks > 0);
  assert.ok(reading.discussion.length > 0);
  const marked = await marriage.markMarriageLibraryRead(ada, "mdev-001");
  assert.equal(marked.mineRead, true);
  assert.equal(marked.partnerRead, false);

  const home = await engine.getCoupleGamesHome(ada);
  assert.equal(home.daily.href, "/couples/marriage/daily");
  assert.equal(home.library.total, report.published);
  assert.ok(home.featured?.id);

  console.log(
    `couples-content-center.test.ts: OK unique=${report.uniquePrompts} published=${report.published} restricted=${report.restricted} draft=${report.byStatus.draft}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
