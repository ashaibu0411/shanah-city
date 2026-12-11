import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BIRTHDAY_PROFILE_ACTION,
  BIRTHDAY_PROFILE_HREF,
  BIRTHDAY_PROFILE_MESSAGE,
  BIRTHDAY_PROFILE_TITLE,
  collectionEligibility,
  followUpDueAt,
  planFollowUpNotices,
  planInitialNotices,
  profileCompletionStats,
  type CollectionPerson,
} from "../src/lib/birthday-profile-campaign";
import { birthdayPublishingEnabled } from "../src/lib/birthday-center";

function person(overrides: Partial<CollectionPerson> = {}): CollectionPerson {
  return {
    userId: "aurora-1",
    campusId: "colorado",
    participationType: "member",
    standing: "active",
    month: null,
    day: null,
    privacyException: false,
    pushEnabled: true,
    ...overrides,
  };
}

assert.equal(BIRTHDAY_PROFILE_TITLE, "We Want to Celebrate You! 🎉");
assert.match(BIRTHDAY_PROFILE_MESSAGE, /2027 Year of Expansion/);
assert.equal(BIRTHDAY_PROFILE_ACTION, "Update My Profile");
assert.equal(BIRTHDAY_PROFILE_HREF, "/profile#birthday");
assert.equal(birthdayPublishingEnabled("2026-12-11"), false);

assert.equal(collectionEligibility(person()).ok, true);
assert.equal((collectionEligibility(person({ month: 3, day: 14 })) as { reason: string }).reason, "complete");
assert.equal((collectionEligibility(person({ standing: "inactive" })) as { reason: string }).reason, "inactive");
assert.equal((collectionEligibility(person({ standing: "suspended" })) as { reason: string }).reason, "suspended");
assert.equal((collectionEligibility(person({ participationType: "guest" })) as { reason: string }).reason, "guest");
assert.equal((collectionEligibility(person({ participationType: "visitor" })) as { reason: string }).reason, "guest");
assert.equal((collectionEligibility(person({ campusId: "accra" })) as { reason: string }).reason, "international");
assert.equal((collectionEligibility(person({ campusId: "online" })) as { reason: string }).reason, "online_only");
assert.equal((collectionEligibility(person({ privacyException: true })) as { reason: string }).reason, "privacy_exception");

const people = [
  person(),
  person({ userId: "done", month: 4, day: 2 }),
  person({ userId: "quiet", pushEnabled: false }),
  person({ userId: "private", privacyException: true, month: 1, day: 1 }),
  person({ userId: "guest", participationType: "guest" }),
  person({ userId: "accra", campusId: "accra" }),
];
const stats = profileCompletionStats(people);
assert.equal(stats.missing, 2);
assert.equal(stats.completed, 2);
assert.equal(stats.recipients, 1);
assert.equal(stats.privacyExceptions, 1);
assert.equal(stats.celebrationEligible, 1);
assert.equal(stats.awaitingGuardian, 0);
assert.equal(stats.completionPercent, 50);
const minorStats = profileCompletionStats([
  person({ userId: "child", month: 5, day: 5, isMinor: true, guardianConsent: false }),
]);
assert.equal(minorStats.completed, 1);
assert.equal(minorStats.missing, 0);
assert.equal(minorStats.awaitingGuardian, 1);
assert.equal(minorStats.celebrationEligible, 0);
assert.equal(minorStats.recipients, 0);

const first = planInitialNotices(people, []);
assert.deepEqual(first.recipients, ["aurora-1"]);
assert.equal(first.skipped.some((row) => row.userId === "quiet" && row.reason === "push_disabled"), true);
const again = planInitialNotices(people, [{ userId: "aurora-1", kind: "initial", status: "sent" }]);
assert.deepEqual(again.recipients, []);
assert.equal(again.skipped.some((row) => row.reason === "duplicate"), true);

const sentAt = new Date("2026-12-11T18:00:00.000Z");
const due = followUpDueAt(sentAt);
assert.equal(due.toISOString(), "2026-12-18T18:00:00.000Z");
const pending = [{ userId: "aurora-1", kind: "followup" as const, status: "pending" }];
const stillMissing = planFollowUpNotices({ people, existing: pending });
assert.deepEqual(stillMissing.recipients, ["aurora-1"]);
const saved = planFollowUpNotices({
  people: [person({ month: 6, day: 1 })],
  existing: pending,
});
assert.equal(saved.recipients.length, 0);
assert.equal(saved.cancelled[0].reason, "birthday_saved");

const server = fs.readFileSync("src/lib/birthday-server.ts", "utf8");
assert.equal(/sendPush|twilio|whatsapp|nodemailer/i.test(server), false);
assert.match(server, /cancelPendingBirthdayProfileReminder/);
const campaign = fs.readFileSync("src/lib/birthday-profile-campaign-server.ts", "utf8");
assert.equal(/twilio|whatsapp|nodemailer|resend\(/i.test(campaign), false);
assert.match(campaign, /birthday-profile:\$\{kind\}/);
const profile = fs.readFileSync("src/components/auth/MemberProfile.tsx", "utf8");
assert.match(profile, /id="birthday"/);
assert.equal(profile.includes("Keep my birthday private"), false);
const vercel = fs.readFileSync("vercel.json", "utf8");
assert.match(vercel, /\/api\/cron\/birthday-profile-reminder/);
assert.match(vercel, /\/api\/cron\/upper-room/);
assert.match(vercel, /\/api\/cron\/fasting-guide/);

console.log("birthday profile campaign checks passed");
