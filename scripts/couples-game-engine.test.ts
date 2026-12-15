import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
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

const isolated = mkdtempSync(join(tmpdir(), "couples-games-"));
chdir(isolated);

async function main() {
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const engine = await import("../src/lib/couple-game-engine-server");
  const catalog = await import("../src/lib/couple-game-catalog");
  const payload = await import("../src/lib/couple-notify-payload");
  const seenStore = await import("../src/lib/stores/couple-game-engine-json");

  catalog.assertUniqueLibrary();
  const counts = catalog.libraryCounts();
  assert.ok(counts.total > 0 && counts.total < 1000, "report the real library size");
  assert.equal(catalog.formatById("intimacy-cards")?.live, false);

  const password = "isolated-test-password";
  const make = async (name: string, email: string) => {
    const user = await auth.createUser({ name, email, password, campusId: "shanah" });
    return auth.toPublicMember(user);
  };
  const ada = await make("Ada Isolated", "ada.games@shanah-city-qa.invalid");
  const ben = await make("Ben Isolated", "ben.games@shanah-city-qa.invalid");
  const outsider = await make("Leader Isolated", "leader.games@shanah-city-qa.invalid");

  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");

  await assert.rejects(() => engine.startCoupleGame(ada, { formatId: "intimacy-cards" }), /not available/);

  const started = await engine.startCoupleGame(ada, { formatId: "know-me" });
  assert.equal(started.exhausted, false);
  if (started.exhausted) return;
  assert.ok(
    started.session.contentIds.length >= 3,
    `know-me rounds should use a multi-prompt deck, got ${started.session.contentIds.length}`,
  );
  const sessionId = started.session.id;
  await assert.rejects(() => engine.openCoupleGame(outsider, sessionId), /marriage/);

  const secretA = "the blue coat on the chair";
  const secretB = "the red scarf by the door";
  await Promise.all([
    engine.submitCoupleGameAnswer(ada, sessionId, { text: secretA }),
    engine.submitCoupleGameAnswer(ben, sessionId, { text: secretB }),
  ]);
  const hiddenA = await engine.openCoupleGame(ada, sessionId);
  const hiddenB = await engine.openCoupleGame(ben, sessionId);
  assert.equal(hiddenA.view?.myText, secretA);
  assert.equal(hiddenA.view?.partnerText, undefined);
  assert.equal(hiddenB.view?.partnerText, undefined);
  assert.equal(JSON.stringify(await engine.getCoupleGamesHome(ada)).includes(secretA), false);

  await engine.submitCoupleGameAnswer(ada, sessionId, { reveal: true });
  const oneConsent = await engine.openCoupleGame(ben, sessionId);
  assert.equal(oneConsent.view?.partnerText, undefined);
  await engine.submitCoupleGameAnswer(ben, sessionId, { reveal: true });
  const revealed = await engine.openCoupleGame(ada, sessionId);
  assert.equal(revealed.view?.partnerText, secretB);
  const resumed = await engine.openCoupleGame(ben, sessionId);
  assert.equal(resumed.view?.myText, secretB);

  const match = await engine.startCoupleGame(ada, { formatId: "match-me" });
  if (match.exhausted) throw new Error("match-me should have content");
  await Promise.all([
    engine.submitCoupleGameAnswer(ada, match.session.id, { choiceId: "a" }),
    engine.submitCoupleGameAnswer(ben, match.session.id, { choiceId: "b" }),
  ]);
  const compared = await engine.openCoupleGame(ada, match.session.id);
  assert.equal(compared.view?.revealed, true);
  assert.equal(compared.view?.matched, false);
  assert.equal(compared.view?.partnerChoiceId, "b");

  const wheel = await engine.startCoupleGame(ada, { formatId: "wheel" });
  if (wheel.exhausted) throw new Error("wheel should have content");
  const spun = await engine.spinCoupleGame(ada, wheel.session.id);
  const partnerSpin = await engine.openCoupleGame(ben, wheel.session.id);
  assert.equal(partnerSpin.view?.prompt, spun.view?.prompt);
  const again = await engine.spinCoupleGame(ben, wheel.session.id);
  assert.equal(again.view?.prompt, spun.view?.prompt);

  const week = await engine.startCoupleGame(ada, { formatId: "seven-days" });
  if (week.exhausted) throw new Error("seven-days should have content");
  await engine.submitCoupleGameAnswer(ada, week.session.id, { text: "done" });
  await engine.submitCoupleGameAnswer(ben, week.session.id, { text: "done" });
  const nextDay = await engine.advanceCoupleGame(ada, week.session.id);
  assert.equal(nextDay.session?.cursor, 1);
  const reopened = await engine.openCoupleGame(ben, week.session.id);
  assert.equal(reopened.session.cursor, 1);

  const contentLibrary = await import("../src/lib/couple-content-library");
  const ratherIds = contentLibrary.playableForFormat("rather").map((item) => item.id);
  for (const contentId of ratherIds) {
    await seenStore.markContentSeen({ coupleLinkId: pending.id, contentId, sessionId: "seed" });
  }
  const exhausted = await engine.startCoupleGame(ada, { formatId: "rather" });
  assert.equal(exhausted.exhausted, true);
  const replay = await engine.startCoupleGame(ada, { formatId: "rather", replay: true });
  assert.equal(replay.exhausted, false);

  const date = await engine.startCoupleGame(ada, { formatId: "date-roulette" });
  if (date.exhausted) throw new Error("date content missing");
  await engine.spinCoupleGame(ada, date.session.id);
  await assert.rejects(
    () => engine.saveCoupleGameToCalendar(ada, date.session.id, { dateKey: "2026-12-20" }),
    /Confirm/,
  );
  const saved = await engine.saveCoupleGameToCalendar(ada, date.session.id, {
    confirm: true,
    dateKey: "2026-12-20",
    time: "19:00",
  });
  assert.equal(saved.saved, true);

  const invite = await engine.startCoupleGame(ada, { formatId: "faith", invite: true });
  if (invite.exhausted) throw new Error("faith content missing");
  await assert.rejects(() => engine.respondToCoupleGame(ada, invite.session.id, "accept"), /partner/);
  await engine.respondToCoupleGame(ben, invite.session.id, "decline");
  await assert.rejects(() => engine.openCoupleGame(ben, invite.session.id), /declined/);

  await links.updateCoupleLinkStatus(pending.id, "declined");
  await assert.rejects(() => engine.openCoupleGame(ada, sessionId), /marriage/);

  const push = payload.gamePush("reveal", sessionId, "0:active:");
  const repeat = payload.gamePush("reveal", sessionId, "0:active:");
  assert.equal(push.dedupeKey, repeat.dedupeKey);
  assert.equal(push.body.includes(secretA), false);
  assert.equal(push.body.includes(secretB), false);
  assert.match(push.url, /^\/couples\/marriage\/games\?session=/);

  console.log(`couples-game-engine.test.ts: OK (${counts.total} unique prompts)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
