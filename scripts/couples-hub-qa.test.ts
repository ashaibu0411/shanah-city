import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chdir } from "node:process";

const sourceRoot = process.cwd();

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

chdir(mkdtempSync(join(tmpdir(), "couples-hub-qa-")));

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const SECRET = "the blue notebook stays private";
const NOTE = "I am grateful you made tea";
const PRAYER = "Please keep this request between us";

async function main() {
  const auth = await import("../src/lib/auth-server");
  const links = await import("../src/lib/stores/couple-link-json");
  const hub = await import("../src/lib/couples-hub-server");
  const notes = await import("../src/lib/couple-love-note-server");
  const calendar = await import("../src/lib/couple-calendar-server");
  const calendarStore = await import("../src/lib/stores/couple-calendar-json");
  const games = await import("../src/lib/couple-game-engine-server");
  const daily = await import("../src/lib/couple-daily-server");
  const life = await import("../src/lib/couple-shared-life-server");
  const dates = await import("../src/lib/couple-date-night-server");
  const checkIn = await import("../src/lib/couple-check-in-server");
  const goals = await import("../src/lib/couple-marriage-goal-server");
  const prayer = await import("../src/lib/couple-prayer-journal-server");
  const photos = await import("../src/lib/couple-prayer-photo-server");
  const content = await import("../src/lib/couple-content-server");
  const library = await import("../src/lib/couple-content-library");
  const intimacy = await import("../src/lib/couple-intimacy-server");
  const marriage = await import("../src/lib/couple-marriage-library-server");
  const reminders = await import("../src/lib/couple-reminders-server");
  const payloads = await import("../src/lib/couple-notify-payload");
  const prefs = await import("../src/lib/push-delivery-utils");
  const notifyPrefs = await import("../src/lib/couple-notify-prefs");
  const notify = await import("../src/lib/couple-partner-notify");
  const pushed: string[] = [];
  const originalInfo = console.info;
  console.info = (...args: unknown[]) => {
    pushed.push(args.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" "));
    originalInfo(...args);
  };

  const password = "isolated-test-password";
  const make = async (name: string, email: string) =>
    auth.toPublicMember(await auth.createUser({ name, email, password, campusId: "shanah" }));
  const ada = await make("Ada Qa", "ada.qa@shanah-city-qa.invalid");
  const ben = await make("Ben Qa", "ben.qa@shanah-city-qa.invalid");
  const outsider = await make("Out Qa", "out.qa@shanah-city-qa.invalid");
  const pastor = await make("Pastor Qa", "pastor.qa@shanah-city-qa.invalid");
  const pending = await links.createCoupleLink({ userAId: ada.id, userBId: ben.id, requestedBy: ada.id });
  await links.updateCoupleLinkStatus(pending.id, "active");

  const overview = await hub.getCouplesHubOverview(ada);
  assert.equal(overview.hasActiveLink, true);
  assert.equal((await hub.getCouplesHubOverview(outsider)).hasActiveLink, false);

  const sent = await notes.sendCoupleLoveNoteForUser(ada, { body: NOTE });
  const noteId = sent.note.id;
  const reply = await notes.sendCoupleLoveNoteForUser(ben, { body: "Thank you", replyToId: noteId });
  assert.equal(reply.note.replyToId, noteId);
  await notes.reactToCoupleLoveNoteForUser(ben, noteId, "❤️");
  const later = new Date(Date.now() + 86_400_000).toISOString();
  const scheduled = await notes.sendCoupleLoveNoteForUser(ada, { body: "A note for tomorrow morning", scheduledFor: later });
  const benNotes = await notes.getCoupleLoveNotesForUser(ben);
  assert.equal(benNotes.notes.some((note) => note.body.includes("tomorrow morning")), false);
  await assert.rejects(() => notes.reactToCoupleLoveNoteForUser(ben, scheduled.note.id, "❤️"), /not found/);
  const reopened = await notes.getCoupleLoveNotesForUser(ada);
  assert.equal(reopened.notes.some((note) => note.id === noteId), true);
  const lovePush = payloads.loveNotePush(noteId);
  assert.equal(lovePush.body.includes(NOTE), false);
  assert.equal(lovePush.url, `/couples/marriage/love-notes?note=${noteId}`);
  const romance = await notes.sendCoupleLoveNoteForUser(ada, { body: "A romantic line", noteType: "romance" });
  assert.equal(romance.note.noteType, "romance");
  const because = await notes.sendCoupleLoveNoteForUser(ada, { body: "Just because I love you", noteType: "just_because" });
  assert.equal(because.note.noteType, "just_because");
  const sentOnly = await notes.getCoupleLoveNotesForUser(ada, { filter: "sent" });
  assert.equal(sentOnly.notes.every((note) => note.isFromMe), true);
  assert.equal(sentOnly.notes.some((note) => note.id === romance.note.id), true);

  const event = await calendar.createCoupleCalendarEventForUser(ada, {
    title: "Wednesday dinner",
    dateKey: "2026-07-08",
    time: "18:00",
    recurrence: "weekly",
    reminderMinutes: [30],
    timezone: "America/Denver",
  });
  const again = await calendar.getCoupleCalendarForUser(ada);
  assert.equal(again.items.some((item) => item.title === "Wednesday dinner"), true);
  await calendar.deleteCoupleCalendarEventForUser(ada, event.id, {});
  const candidates = await calendarStore.listReminderCandidateEvents();
  assert.equal(candidates.some((item) => item.id === event.id), false);
  const reminderCopy = payloads.calendarReminderPush(event.id, event.startAt, "America/Denver", 30);
  assert.equal(reminderCopy.body.includes("Wednesday dinner"), false);

  const started = await games.startCoupleGame(ada, { formatId: "know-me" });
  assert.equal(started.exhausted, false);
  if (!started.exhausted) {
    await games.submitCoupleGameAnswer(ada, started.session.id, { text: SECRET });
    const partnerView = await games.openCoupleGame(ben, started.session.id);
    assert.equal(JSON.stringify(partnerView).includes(SECRET), false);
    await assert.rejects(() => games.openCoupleGame(outsider, started.session.id), /marriage/);
    const stillThere = await games.openCoupleGame(ada, started.session.id);
    assert.equal(stillThere.session.id, started.session.id);
  }
  await assert.rejects(() => games.startCoupleGame(ada, { formatId: "intimacy-cards" }), /not available/);

  const today = await daily.getDailyChallenge(ada);
  const reopenedDaily = await daily.getDailyChallenge(ada);
  assert.equal(today.challenge?.id, reopenedDaily.challenge?.id);
  if (today.challenge) {
    assert.equal(daily.dailyReminderCopy(ada.id, today.dateKey).body.includes(today.challenge.prompt), false);
  }

  const memories = await life.createMemoryForUser(ada, {
    title: "The hymn sheet",
    caption: "We kept it",
    kind: "anniversary",
    dateKey: "2020-06-15",
    location: "The foyer",
  });
  const memory = memories.items[0];
  const photo = await life.attachMemoryMediaForUser(ada, memory.id, "image/png", PNG);
  const reread = await life.readMemoryMediaForUser(ben, photo.id);
  assert.equal(reread.dataBase64, PNG);
  const anniversaryCopy = life.anniversaryReminderCopy(ada.id, memory.id, "2026");
  assert.equal(anniversaryCopy.body.includes("hymn"), false);
  assert.equal(anniversaryCopy.body.includes("foyer"), false);

  const unconfirmed = await dates.createDateNightPlanForUser(ada, {
    title: "Soup",
    dateKey: "2026-08-01",
    time: "19:00",
    addToCalendar: true,
    isSurprise: true,
  });
  assert.notEqual(unconfirmed.plan.status, "surprise_pending");
  assert.equal((await calendarStore.listCoupleCalendarEvents(unconfirmed.coupleLinkId)).length, 0);
  const invited = await dates.createDateNightPlanForUser(ada, { title: "A walk", dateKey: "2026-08-02", invite: true });
  assert.equal(invited.plan.invitedUserId, ben.id);
  assert.equal(JSON.stringify(invited.plan).includes("A walk") || invited.plan.displayTitle.includes("Surprise"), true);

  await checkIn.saveCoupleCheckInAnswerForUser(ada, {
    dimension: "appreciation",
    reflection: "I am not ready to share this",
    shareWithSpouse: false,
    rating: 5,
  });
  const benCheck = await checkIn.getCoupleCheckInForUser(ben);
  assert.equal(JSON.stringify(benCheck).includes("not ready"), false);
  const history = await checkIn.listCoupleCheckInHistoryForUser(ben);
  assert.equal(JSON.stringify(history).includes("not ready"), false);
  const adaHistory = await checkIn.listCoupleCheckInHistoryForUser(ada);
  assert.equal(adaHistory.history.some((week) => JSON.stringify(week.myAnswers).includes("not ready")), true);

  const personal = await goals.createCoupleMarriageGoalForUser(ada, {
    title: "A class I want alone",
    category: "personal",
    visibility: "personal",
  });
  const goal = personal.goals.find((item) => item.title.includes("alone"));
  assert.ok(goal);
  assert.equal((await goals.getCoupleMarriageGoalsForUser(ben)).goals.some((item) => item.title.includes("alone")), false);
  await goals.updateCoupleMarriageGoalForUser(ada, goal.id, { shareAction: "request-share" });
  await goals.updateCoupleMarriageGoalForUser(ben, goal.id, { shareAction: "accept-share" });
  assert.equal((await goals.getCoupleMarriageGoalsForUser(ben)).goals.some((item) => item.title.includes("alone")), true);

  await life.createGratitudeForUser(ada, { body: "His patience", privacy: "personal" });
  assert.equal((await life.listGratitudeForUser(ben)).items.some((item) => item.body.includes("patience")), false);
  await life.saveLoveLanguageForUser(ada, { words: "Unhurried time", shareWithSpouse: false });
  assert.equal((await life.getLoveLanguageForUser(ben)).partner, null);

  await prayer.createCouplePrayerJournalEntryForUser(ada, { title: "Tonight", body: PRAYER, privacy: "personal" });
  assert.equal(JSON.stringify(await prayer.getCouplePrayerJournalForUser(ben)).includes(PRAYER), false);
  const file = new File([Buffer.from(PNG, "base64")], "prayer.png", { type: "image/png" });
  const photoKey = await photos.saveCouplePrayerPhoto(pending.id, file);
  const stored = await photos.readCouplePrayerPhoto(pending.id, photoKey);
  assert.ok(stored);
  assert.equal(await photos.readCouplePrayerPhoto("other-link", photoKey), null);

  process.env.ADMIN_BOOTSTRAP_EMAIL = pastor.email;
  await content.assertContentEditor(pastor);
  const editorList = JSON.stringify(await content.listContentForEditor({}));
  assert.equal(editorList.includes(SECRET), false);
  assert.equal(editorList.includes(NOTE), false);
  assert.equal(editorList.includes(PRAYER), false);
  await assert.rejects(() => content.updateEditorContent(pastor.id, "mdev-001", { status: "published" }), /pastoral review/);
  assert.equal((await marriage.listMarriageLibrary(ada)).items.some((item) => item.id === "mdev-001"), false);
  assert.equal(library.INTIMACY_CORNER_ENABLED, false);
  assert.equal(library.libraryReport().byStatus.restricted, 100);
  const corner = await intimacy.getIntimacyCorner(ada);
  assert.equal(corner.enabled, false);
  assert.equal(corner.open, false);

  assert.equal(prefs.preferenceMatchesPushEnabled({ pushEnabled: false } as never), false);
  assert.equal(prefs.preferenceMatchesTopic({ pushEnabled: true, devotions: true, messages: true, groupChat: true, announcements: true, worship: true, kids: true }, "devotions"), true);
  assert.equal(notifyPrefs.defaultCoupleNotifyPrefs().categories.devotionReminder, false);
  assert.equal(notifyPrefs.categoryForCoupleKind("love-note"), "loveNotes");
  assert.equal(notifyPrefs.categoryForCoupleKind("calendar-created"), "calendar");
  assert.equal(notifyPrefs.categoryForCoupleKind("game-invite"), "games");
  assert.equal(notifyPrefs.isQuietHour(new Date("2026-06-15T06:30:00.000Z"), { quietEnabled: true, quietStart: "22:00", quietEnd: "07:00" }), true);
  assert.equal(notifyPrefs.isQuietHour(new Date("2026-06-15T18:00:00.000Z"), { quietEnabled: true, quietStart: "22:00", quietEnd: "07:00" }), false);
  assert.equal(notifyPrefs.coupleDeviceGate(notifyPrefs.defaultCoupleNotifyPrefs(), "devotion-reminder"), "skipped-category");
  await notifyPrefs.saveCoupleNotifyPrefs(ben.id, { categories: { gratitude: false } });
  const skipped = await notify.notifyLinkedPartner({
    partnerId: ben.id,
    coupleLinkId: pending.id,
    kind: "gratitude",
    payload: { title: "A shared gratitude", body: "His patience stays private", url: "/couples/marriage/gratitude" },
    dedupeKey: "qa-gratitude-off",
  });
  assert.equal(skipped.status, "skipped-category");
  await life.createGratitudeForUser(ada, { body: "The garden path", privacy: "shared" });
  assert.equal((await life.listGratitudeForUser(ben)).items.some((item) => item.body.includes("garden")), true);
  await prayer.createCouplePrayerJournalEntryForUser(ada, { title: "Morning", body: "A prayer we chose to share", privacy: "couple" });
  await checkIn.saveCoupleCheckInAnswerForUser(ada, {
    dimension: "communication",
    reflection: "A reflection we chose to share",
    shareWithSpouse: true,
  });
  const benCheckShared = await checkIn.getCoupleCheckInForUser(ben);
  assert.equal(JSON.stringify(benCheckShared).includes("A reflection we chose to share"), true);
  const selfTest = await notifyPrefs.sendCoupleSelfTest(ada.id);
  assert.equal(selfTest.configured, false);
  assert.equal(selfTest.sent, 0);
  const route = readFileSync(join(sourceRoot, "src/app/api/couples/notifications/route.ts"), "utf8");
  assert.match(route, /sendCoupleSelfTest\(user\.id\)/);
  assert.doesNotMatch(route, /partnerId/);
  const worker = readFileSync(join(sourceRoot, "public/sw.js"), "utf8");
  assert.match(worker, /markCoupleOpen/);
  assert.doesNotMatch(worker, /fetch\(/);
  console.info = originalInfo;
  const deliveryLog = pushed.join("\n");
  for (const secret of [NOTE, PRAYER, SECRET, "The hymn sheet", "The foyer", "His patience", "not ready", "A walk", "A class I want alone", "The garden path", "A prayer we chose to share", "A reflection we chose to share"]) {
    assert.equal(deliveryLog.includes(secret), false, secret);
  }
  assert.equal(deliveryLog.includes("love-note"), true);
  assert.equal(deliveryLog.includes("memory"), true);
  assert.equal(deliveryLog.includes("date-invite"), true);
  const quiet = await reminders.processCoupleReminders(new Date("2026-06-15T15:00:00.000Z"));
  assert.equal(quiet.anniversaries, 0);
  assert.equal(quiet.devotions, 0);

  for (const person of [outsider, pastor]) {
    await assert.rejects(() => life.listMemoriesForUser(person, {}), /marriage/);
    await assert.rejects(() => notes.getCoupleLoveNotesForUser(person), /marriage/);
    await assert.rejects(() => prayer.getCouplePrayerJournalForUser(person), /marriage/);
  }

  await links.updateCoupleLinkStatus(pending.id, "declined");
  await assert.rejects(() => life.readMemoryMediaForUser(ada, photo.id), /marriage/);
  await assert.rejects(() => notes.getCoupleLoveNotesForUser(ben), /marriage/);
  await assert.rejects(() => prayer.getCouplePrayerJournalForUser(ada), /marriage/);

  console.log("couples-hub-qa.test.ts: OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
