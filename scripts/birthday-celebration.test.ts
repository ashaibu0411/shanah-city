import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BIRTHDAY_CRON_SCHEDULE,
  BIRTHDAY_HEADING,
  DEFAULT_BIRTHDAY_MESSAGES,
  birthdayCelebrationMemberId,
  birthdayPublisherHeadline,
  birthdayPublishResult,
  buildCelebrationContent,
  canSeeBirthdayCelebration,
  celebrationPortraitUrl,
  chooseBirthdayMessage,
  nextBirthdayPublishAt,
  parishEligibility,
  planBirthdayCelebrations,
  upcomingCelebrationEntries,
  validBirthday,
  type BirthdayPerson,
} from "../src/lib/birthday-center";

function person(overrides: Partial<BirthdayPerson> = {}): BirthdayPerson {
  return {
    userId: "local-1",
    name: "Ama Boateng",
    campusId: "colorado",
    participationType: "member",
    standing: "active",
    month: 3,
    day: 14,
    shareInCommunity: true,
    notifyInApp: false,
    isMinor: false,
    guardianConsent: false,
    privacyException: false,
    ...overrides,
  };
}

const templates = DEFAULT_BIRTHDAY_MESSAGES.map((body, index) => ({
  id: `m${String(index + 1).padStart(2, "0")}`,
  body,
  active: true,
}));

assert.equal(validBirthday(2, 29), true);
assert.equal(validBirthday(2, 30), false);
assert.equal(birthdayPublishResult("2026-12-10").enabled, false);
assert.equal(birthdayPublishResult("2026-12-10").published, 0);

assert.equal(parishEligibility(person()).ok, true);
assert.equal(parishEligibility(person({ campusId: "accra" })).ok && false, false);
assert.equal((parishEligibility(person({ campusId: "accra" })) as { reason: string }).reason, "international");
assert.equal((parishEligibility(person({ campusId: "online" })) as { reason: string }).reason, "online_only");
assert.equal((parishEligibility(person({ participationType: "guest" })) as { reason: string }).reason, "guest");
assert.equal((parishEligibility(person({ standing: "inactive" })) as { reason: string }).reason, "inactive");
assert.equal((parishEligibility(person({ standing: "suspended" })) as { reason: string }).reason, "suspended");
assert.equal((parishEligibility(person({ month: null, day: null })) as { reason: string }).reason, "missing_birthday");
assert.equal(parishEligibility(person({ shareInCommunity: false })).ok, true);
assert.equal((parishEligibility(person({ privacyException: true })) as { reason: string }).reason, "privacy_exception");
assert.equal((parishEligibility(person({ isMinor: true, guardianConsent: false })) as { reason: string }).reason, "minor_without_guardian");
assert.equal(parishEligibility(person({ isMinor: true, guardianConsent: true })).ok, true);

const held = planBirthdayCelebrations({
  today: "2026-12-10",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "manual",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person({ month: 12, day: 10 })],
});
assert.equal(held.blocked, "disabled_until_2027-01-01");
assert.equal(held.posts.length, 0);

const automatic = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [
    person(),
    person({ userId: "other", name: "Kofi Mensah", displayName: "Kofi" }),
    person({ userId: "guest", participationType: "guest" }),
    person({ userId: "yesterday", month: 3, day: 13 }),
  ],
});
assert.equal(automatic.blocked, null);
assert.equal(automatic.posts.length, 2);
assert.notEqual(automatic.posts[0].postId, automatic.posts[1].postId);
assert.equal(birthdayCelebrationMemberId(automatic.posts[0].postId), "local-1");
assert.equal(birthdayCelebrationMemberId(automatic.posts[1].postId), "other");
assert.equal(automatic.posts[0].avatarUrl, null);

const portraits = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [
    person({ userId: "with-photo", avatarUrl: "avatar:with-photo" }),
    person({ userId: "no-photo", name: "Kojo Mensah", avatarUrl: null }),
  ],
});
assert.equal(portraits.posts.length, 2);
assert.equal(portraits.posts[0].avatarUrl, "/api/profile/avatar?userId=with-photo");
assert.equal(portraits.posts[1].avatarUrl, null);
assert.equal(portraits.posts[0].displayName, "Ama Boateng");
assert.equal(celebrationPortraitUrl("with-photo", "avatar:with-photo"), "/api/profile/avatar?userId=with-photo");
assert.equal(celebrationPortraitUrl("with-photo", "blob:with-photo"), "/api/profile/avatar?userId=with-photo");
assert.equal(celebrationPortraitUrl("with-photo", "member@shanahcity.org"), null);
assert.equal(celebrationPortraitUrl("with-photo", ""), null);

const manualPortrait = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 12,
  paused: false,
  policy: "march-1",
  mode: "manual",
  manualUserId: "with-photo",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [
    person({ userId: "with-photo", avatarUrl: "avatar:with-photo" }),
    person({ userId: "no-photo", name: "Kojo Mensah" }),
  ],
});
assert.equal(manualPortrait.posts.length, 1);
assert.equal(manualPortrait.posts[0].userId, "with-photo");
assert.equal(manualPortrait.posts[0].avatarUrl, "/api/profile/avatar?userId=with-photo");
assert.equal(automatic.posts[0].content.includes("Ama Boateng"), true);
assert.equal(automatic.posts[0].content.includes("@"), false);
assert.equal(/\b(19|20)\d{2}\b/.test(automatic.posts[0].content), false);
assert.equal(automatic.posts[0].content.startsWith(BIRTHDAY_HEADING), true);
assert.equal(automatic.skipped.some((row) => row.reason === "not_today"), true);

const oldDefault = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person({ userId: "old-default", shareInCommunity: false })],
});
assert.equal(oldDefault.posts.length, 1);
const officeException = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person({ userId: "private", privacyException: true })],
});
assert.equal(officeException.posts.length, 0);
assert.equal(officeException.skipped[0].reason, "privacy_exception");

const duplicate = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [{ userId: "local-1", year: 2027, status: "published" }],
  people: [person()],
});
assert.equal(duplicate.posts.length, 0);
assert.equal(duplicate.skipped[0].reason, "duplicate");

const leap = planBirthdayCelebrations({
  today: "2027-03-01",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person({ month: 2, day: 29 })],
});
assert.equal(leap.posts.length, 1);
const skippedLeap = planBirthdayCelebrations({
  today: "2027-02-28",
  hour: 7,
  paused: false,
  policy: "skip",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person({ month: 2, day: 29 })],
});
assert.equal(skippedLeap.posts.length, 0);

const outside = planBirthdayCelebrations({
  today: "2027-03-14",
  hour: 8,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person()],
});
assert.equal(outside.blocked, "outside_schedule");

const used: string[] = [];
const seen = new Set<string>();
for (let index = 0; index < templates.length; index += 1) {
  const message = chooseBirthdayMessage(templates, used, `member-${index}`);
  seen.add(message.id);
  used.push(message.id);
}
assert.equal(seen.size, 15);

assert.equal(canSeeBirthdayCelebration(null), false);
assert.equal(canSeeBirthdayCelebration({ campusId: "accra", participationType: "member" }), false);
assert.equal(canSeeBirthdayCelebration({ campusId: "online", participationType: "member" }), false);
assert.equal(canSeeBirthdayCelebration({ campusId: "colorado", participationType: "guest" }), false);
assert.equal(canSeeBirthdayCelebration({ campusId: "colorado", participationType: "member" }), true);

const content = buildCelebrationContent("Ama Boateng", templates[0].body);
assert.equal(content.includes("years old"), false);

const server = fs.readFileSync("src/lib/birthday-server.ts", "utf8");
assert.equal(/twilio|nodemailer|resend\(|sendPush|whatsapp/i.test(server), false);
assert.match(server, /recordPushInboxItem/);
assert.match(server, /disabled_until_2027-01-01/);
const cron = fs.readFileSync("src/app/api/cron/birthdays/route.ts", "utf8");
assert.match(cron, /authorizeCronRequest/);
const vercel = fs.readFileSync("vercel.json", "utf8");
assert.match(vercel, /\/api\/cron\/birthdays/);
const profile = fs.readFileSync("src/components/auth/MemberProfile.tsx", "utf8");
assert.match(profile, /id="birthday"/);
assert.match(profile, /BIRTHDAY_AUTOMATIC_NOTICE/);
assert.equal(profile.includes("Keep my birthday private"), false);
assert.equal(profile.includes('href="/birthday"'), false);
const signup = fs.readFileSync("src/components/auth/AuthForms.tsx", "utf8");
assert.match(signup, /sign-up-birth-month/);
assert.match(signup, /BIRTHDAY_AUTOMATIC_NOTICE/);
assert.equal(signup.includes("Keep my birthday private"), false);
assert.match(vercel, /0,5,20,35 13,14 \* \* \*/);
assert.match(vercel, new RegExp(BIRTHDAY_CRON_SCHEDULE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
assert.equal(vercel.includes("5,20,35,50 8,9 12 12 *"), true);
const church = fs.readFileSync("src/app/church-site/page.tsx", "utf8");
assert.equal(church.includes(BIRTHDAY_HEADING), false);
const adminRoute = fs.readFileSync("src/app/api/admin/birthdays/route.ts", "utf8");
assert.match(adminRoute, /canManageBirthdays/);
assert.match(adminRoute, /savePrivacyException/);
assert.equal(server.includes("keepPrivate"), false);
const migration = fs.readFileSync("prisma/migrations/20261211140000_birthday_automatic_participation/migration.sql", "utf8");
assert.match(migration, /privacyException/);
assert.match(migration, /"celebrationPolicy" = 'chosen'/);
assert.equal(/SET\s+"shareInCommunity"/i.test(migration), false);
assert.match(server, /mediaUrl: current\.avatarUrl/);
assert.match(server, /mediaItems: \[\]/);
assert.match(server, /attemptCount/);
assert.match(server, /rememberLaunchWatch/);
assert.equal(/sendPush|twilio|nodemailer|resend\(|whatsapp/i.test(server), false);
const card = fs.readFileSync("src/components/birthday/BirthdayCelebrationCard.tsx", "utf8");
assert.match(card, /\/api\/profile\/avatar\?userId=/);
assert.match(card, /bg-\[#e7c98a\]/);
const feed = fs.readFileSync("src/components/community/CommunityPostCard.tsx", "utf8");
assert.match(feed, /memberId=\{birthdayMemberId\}/);
assert.match(feed, /Leave a birthday wish/);

const eve = planBirthdayCelebrations({
  today: "2026-12-31",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [person({ userId: "eve", name: "Eve Member", month: 12, day: 31 })],
});
assert.equal(eve.blocked, "disabled_until_2027-01-01");
assert.equal(eve.posts.length, 0);

const launchMorning = planBirthdayCelebrations({
  today: "2027-01-01",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [],
  people: [
    person({ userId: "one", name: "Ama Boateng", month: 1, day: 1, avatarUrl: "avatar:one" }),
    person({ userId: "two", name: "Kofi Mensah", month: 1, day: 1 }),
    person({ userId: "private", name: "Private Member", month: 1, day: 1, privacyException: true }),
  ],
});
assert.equal(launchMorning.blocked, null);
assert.equal(launchMorning.posts.length, 2);
assert.notEqual(launchMorning.posts[0].postId, launchMorning.posts[1].postId);
assert.equal(launchMorning.posts[0].avatarUrl, "/api/profile/avatar?userId=one");
assert.equal(launchMorning.posts[1].avatarUrl, null);
assert.equal(launchMorning.skipped.some((row) => row.reason === "privacy_exception"), true);

const repeated = planBirthdayCelebrations({
  today: "2027-01-01",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [
    { userId: "one", year: 2027, status: "published" },
    { userId: "two", year: 2027, status: "published" },
  ],
  people: [
    person({ userId: "one", name: "Ama Boateng", month: 1, day: 1 }),
    person({ userId: "two", name: "Kofi Mensah", month: 1, day: 1 }),
  ],
});
assert.equal(repeated.posts.length, 0);
assert.equal(repeated.skipped.filter((row) => row.reason === "duplicate").length, 2);

const retry = planBirthdayCelebrations({
  today: "2027-01-01",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [{ userId: "one", year: 2027, status: "failed" }],
  people: [person({ userId: "one", name: "Ama Boateng", month: 1, day: 1 })],
});
assert.equal(retry.posts.length, 1);
assert.equal(retry.posts[0].postId, "birthday-2027-one");

const missed = planBirthdayCelebrations({
  today: "2027-01-01",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [{ userId: "eve", year: 2026, status: "failed" }],
  people: [person({ userId: "eve", name: "Eve Member", month: 12, day: 31 })],
});
assert.equal(missed.posts.length, 0);

const recover = planBirthdayCelebrations({
  today: "2027-01-02",
  hour: 15,
  paused: false,
  policy: "march-1",
  mode: "manual",
  manualUserId: "one",
  templates,
  usedTemplateIds: [],
  existing: [{ userId: "one", year: 2027, status: "failed" }],
  people: [person({ userId: "one", name: "Ama Boateng", month: 1, day: 1 })],
});
assert.equal(recover.blocked, null);
assert.equal(recover.posts.length, 1);

const noBackfill = planBirthdayCelebrations({
  today: "2027-01-02",
  hour: 7,
  paused: false,
  policy: "march-1",
  mode: "automatic",
  templates,
  usedTemplateIds: [],
  existing: [{ userId: "one", year: 2027, status: "failed" }],
  people: [person({ userId: "one", name: "Ama Boateng", month: 1, day: 1 })],
});
assert.equal(noBackfill.posts.length, 0);

assert.equal(birthdayPublisherHeadline("2026-12-31"), "Scheduled to launch January 1, 2027.");
assert.equal(birthdayPublisherHeadline("2027-01-01"), "Automatic birthday celebrations active.");
assert.equal(nextBirthdayPublishAt(new Date("2026-12-11T18:00:00.000Z")).toISOString(), "2027-01-01T14:00:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2026-12-31T14:00:00.000Z")).toISOString(), "2027-01-01T14:00:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2027-01-01T13:30:00.000Z")).toISOString(), "2027-01-01T14:00:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2027-01-01T14:02:00.000Z")).toISOString(), "2027-01-01T14:05:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2027-01-01T14:40:00.000Z")).toISOString(), "2027-01-02T14:00:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2027-07-15T12:00:00.000Z")).toISOString(), "2027-07-15T13:00:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2027-07-15T13:10:00.000Z")).toISOString(), "2027-07-15T13:20:00.000Z");
assert.equal(nextBirthdayPublishAt(new Date("2027-07-15T14:00:00.000Z")).toISOString(), "2027-07-16T13:00:00.000Z");

const upcoming = upcomingCelebrationEntries([
  person({ userId: "ama", name: "Ama Boateng", month: 12, day: 31 }),
  person({ userId: "private", name: "Private Member", month: 1, day: 2, privacyException: true }),
  person({ userId: "guest", name: "Guest Friend", participationType: "guest", month: 1, day: 1 }),
], "2026-12-11", "march-1");
assert.equal(upcoming.length, 1);
assert.equal(upcoming[0].celebrationDate, "2027-12-31");

const center = fs.readFileSync("src/components/birthday/BirthdayAdminCenter.tsx", "utf8");
assert.match(center, /Automatic publisher/);
assert.match(center, /Preview upcoming celebration/);
assert.match(center, /Pause automatic publishing/);
assert.match(center, /Resume automatic publishing/);
assert.match(center, /Recovery opens January 1, 2027/);

console.log("birthday-celebration.test.ts OK");
