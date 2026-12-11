import { LOCAL_PARISH_CAMPUS, parishEligibility, profileBirthdayMissing, type ParishStanding } from "@/lib/birthday-center";

export const BIRTHDAY_PROFILE_TITLE = "We Want to Celebrate You! 🎉";
export const BIRTHDAY_PROFILE_MESSAGE =
  "As we prepare for our 2027 Year of Expansion, we look forward to celebrating every member of our Shanah City family. Please update your profile with your birth month and day so we can celebrate your special day.";
export const BIRTHDAY_PROFILE_ACTION = "Update My Profile";
export const BIRTHDAY_PROFILE_HREF = "/profile#birthday";
export const BIRTHDAY_PROFILE_FOLLOW_UP_DAYS = 7;

export type CollectionPerson = {
  userId: string;
  campusId: string;
  participationType: string;
  standing: ParishStanding;
  month: number | null;
  day: number | null;
  privacyException: boolean;
  isMinor?: boolean;
  guardianConsent?: boolean;
  pushEnabled: boolean;
};

export type ProfileNoticeRecord = {
  userId: string;
  kind: "initial" | "followup";
  status: string;
};

export function auroraParishMember(person: CollectionPerson): { ok: true } | { ok: false; reason: string } {
  const participation = String(person.participationType || "member").toLowerCase();
  if (participation === "guest" || participation === "visitor") return { ok: false, reason: "guest" };
  if (participation !== "member") return { ok: false, reason: "not_member" };
  if (person.standing === "inactive") return { ok: false, reason: "inactive" };
  if (person.standing === "suspended") return { ok: false, reason: "suspended" };
  if (person.campusId === "accra") return { ok: false, reason: "international" };
  if (person.campusId === "online") return { ok: false, reason: "online_only" };
  if (person.campusId !== LOCAL_PARISH_CAMPUS) return { ok: false, reason: "not_local" };
  return { ok: true };
}

/** Active Aurora members who still need a month and day. Privacy exceptions stay off this list. */
export function collectionEligibility(person: CollectionPerson): { ok: true } | { ok: false; reason: string } {
  const parish = auroraParishMember(person);
  if (!parish.ok) return parish;
  if (person.privacyException) return { ok: false, reason: "privacy_exception" };
  if (!profileBirthdayMissing(person.month, person.day)) return { ok: false, reason: "complete" };
  return { ok: true };
}

export function profileCampaignRecipient(person: CollectionPerson): { ok: true } | { ok: false; reason: string } {
  const eligibility = collectionEligibility(person);
  if (!eligibility.ok) return eligibility;
  if (!person.pushEnabled) return { ok: false, reason: "push_disabled" };
  return { ok: true };
}

export function followUpDueAt(sentAt: Date) {
  return new Date(sentAt.getTime() + BIRTHDAY_PROFILE_FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000);
}

export function planInitialNotices(people: CollectionPerson[], existing: ProfileNoticeRecord[]) {
  const sent = new Set(existing.filter((notice) => notice.kind === "initial").map((notice) => notice.userId));
  const recipients: string[] = [];
  const skipped: { userId: string; reason: string }[] = [];
  for (const person of people) {
    const decision = profileCampaignRecipient(person);
    if (!decision.ok) {
      skipped.push({ userId: person.userId, reason: decision.reason });
      continue;
    }
    if (sent.has(person.userId)) {
      skipped.push({ userId: person.userId, reason: "duplicate" });
      continue;
    }
    recipients.push(person.userId);
  }
  return { recipients, skipped };
}

export function planFollowUpNotices(input: {
  people: CollectionPerson[];
  existing: ProfileNoticeRecord[];
}) {
  const people = new Map(input.people.map((person) => [person.userId, person]));
  const pending = input.existing.filter((notice) => notice.kind === "followup" && notice.status === "pending");
  const recipients: string[] = [];
  const cancelled: { userId: string; reason: string }[] = [];
  for (const notice of pending) {
    const person = people.get(notice.userId);
    if (!person) {
      cancelled.push({ userId: notice.userId, reason: "missing_member" });
      continue;
    }
    const decision = profileCampaignRecipient(person);
    if (!decision.ok) {
      cancelled.push({
        userId: notice.userId,
        reason: decision.reason === "complete" ? "birthday_saved" : decision.reason,
      });
      continue;
    }
    recipients.push(notice.userId);
  }
  return { recipients, cancelled };
}

export function profileCompletionStats(people: CollectionPerson[]) {
  const parish = people.filter((person) => auroraParishMember(person).ok);
  const recorded = parish.filter((person) => !profileBirthdayMissing(person.month, person.day));
  const missing = parish.filter((person) => profileBirthdayMissing(person.month, person.day));
  const exceptions = parish.filter((person) => person.privacyException);
  const awaitingGuardian = recorded.filter((person) => Boolean(person.isMinor) && !person.guardianConsent);
  const celebrationEligible = parish.filter((person) => parishEligibility({
    userId: person.userId,
    name: "Member",
    campusId: person.campusId,
    participationType: person.participationType,
    standing: person.standing,
    month: person.month,
    day: person.day,
    shareInCommunity: false,
    notifyInApp: false,
    isMinor: Boolean(person.isMinor),
    guardianConsent: Boolean(person.guardianConsent),
    privacyException: person.privacyException,
  }).ok);
  const recipients = people.filter((person) => profileCampaignRecipient(person).ok);
  const completionPercent = parish.length ? Math.round((recorded.length / parish.length) * 100) : 0;
  return {
    parishMembers: parish.length,
    completed: recorded.length,
    missing: missing.length,
    completionPercent,
    recipients: recipients.length,
    privacyExceptions: exceptions.length,
    celebrationEligible: celebrationEligible.length,
    awaitingGuardian: awaitingGuardian.length,
  };
}
