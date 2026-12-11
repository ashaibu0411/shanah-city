import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BIRTHDAY_HEADING,
  DEFAULT_BIRTHDAY_MESSAGES,
  birthdayCelebrationMemberId,
  birthdayPublishResult,
  buildCelebrationContent,
  canSeeBirthdayCelebration,
  celebrationPortraitUrl,
  chooseBirthdayMessage,
  parishEligibility,
  planBirthdayCelebrations,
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
assert.match(vercel, /5,20,35 13,14 \* \* \*/);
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
const card = fs.readFileSync("src/components/birthday/BirthdayCelebrationCard.tsx", "utf8");
assert.match(card, /\/api\/profile\/avatar\?userId=/);
assert.match(card, /bg-\[#e7c98a\]/);
const feed = fs.readFileSync("src/components/community/CommunityPostCard.tsx", "utf8");
assert.match(feed, /memberId=\{birthdayMemberId\}/);
assert.match(feed, /Leave a birthday wish/);

console.log("birthday-celebration.test.ts OK");
