import { writeFileSync } from "node:fs";
import path from "node:path";
import { CHURCH_MINISTRY_GROUPS } from "../../src/lib/church-groups";
import { E2E_DATA } from "../../e2e/helpers/e2e-isolated-data";

export const THEME_QA_IDS = {
  leader: "theme-qa-leader",
  child: "theme-qa-child",
  guest: "theme-qa-guest",
  devotion: "theme-qa-devotion",
  alert: "theme-qa-alert",
  journey: "theme-qa-journey",
  homework: "theme-qa-homework",
  module: "theme-qa-module",
  session: "theme-qa-session",
  vision: "theme-qa-vision",
  giving: "theme-qa-giving",
  checkIn: "theme-qa-checkin",
  group: "group-choir",
  course: "theme-qa-course",
  lesson: "theme-qa-lesson",
  path: "theme-qa-path",
  event: "theme-qa-event",
  suggestion: "theme-qa-suggestion",
} as const;

const group = THEME_QA_IDS.group;

/** Visit URL for every dynamic page. Ids are synthetic and exist only in the isolated data directory. */
export const THEME_FIXTURE_VISITS: Record<string, string> = {
  "/fasting-prayer-2027/day/[day]": "/fasting-prayer-2027/day/1",
  "/training/handout/[slug]": "/training/handout/member-quick-reference",
  "/finance/[[...section]]": "/finance?sample=1",
  "/alerts/[id]": `/alerts/${THEME_QA_IDS.alert}`,
  "/devotions/[id]": `/devotions/${THEME_QA_IDS.devotion}`,
  "/admin/guests/[guestId]": `/admin/guests/${THEME_QA_IDS.guest}`,
  "/follow-up/guests/[guestId]": `/follow-up/guests/${THEME_QA_IDS.guest}`,
  "/leadership/vision/[planId]": `/leadership/vision/${THEME_QA_IDS.vision}`,
  "/marriage/homework/[homeworkId]": `/marriage/homework/${THEME_QA_IDS.homework}`,
  "/marriage/counselor/journey/[journeyId]": `/marriage/counselor/journey/${THEME_QA_IDS.journey}`,
  "/marriage/counselor/journey/[journeyId]/homework": `/marriage/counselor/journey/${THEME_QA_IDS.journey}/homework`,
  "/marriage/counselor/review/[journeyId]/[sessionKey]": `/marriage/counselor/review/${THEME_QA_IDS.journey}/${THEME_QA_IDS.session}`,
  "/marriage/module/[moduleId]": `/marriage/module/${THEME_QA_IDS.module}`,
  "/marriage/module/[moduleId]/review": `/marriage/module/${THEME_QA_IDS.module}/review`,
  "/marriage/module/[moduleId]/submit": `/marriage/module/${THEME_QA_IDS.module}/submit`,
  "/marriage/module/[moduleId]/compare": `/marriage/module/${THEME_QA_IDS.module}/compare`,
  "/marriage/module/[moduleId]/discuss": `/marriage/module/${THEME_QA_IDS.module}/discuss`,
  "/groups/[id]": `/groups/${group}`,
  "/groups/[id]/academy": `/groups/${group}/academy`,
  "/groups/[id]/academy/achievements": `/groups/${group}/academy/achievements`,
  "/groups/[id]/academy/course/[courseId]": `/groups/${group}/academy/course/${THEME_QA_IDS.course}`,
  "/groups/[id]/academy/course/[courseId]/lesson/[lessonId]": `/groups/${group}/academy/course/${THEME_QA_IDS.course}/lesson/${THEME_QA_IDS.lesson}`,
  "/groups/[id]/academy/courses": `/groups/${group}/academy/courses`,
  "/groups/[id]/academy/manage": `/groups/${group}/academy/manage`,
  "/groups/[id]/academy/my-learning": `/groups/${group}/academy/my-learning`,
  "/groups/[id]/academy/path/[pathId]": `/groups/${group}/academy/path/${THEME_QA_IDS.path}`,
  "/groups/[id]/announcements": `/groups/${group}/announcements`,
  "/groups/[id]/availability": `/groups/${group}/availability`,
  "/groups/[id]/availability/team": `/groups/${group}/availability/team`,
  "/groups/[id]/calendar": `/groups/${group}/calendar`,
  "/groups/[id]/connect": `/groups/${group}/connect`,
  "/groups/[id]/events": `/groups/${group}/events`,
  "/groups/[id]/events/[eventId]": `/groups/${group}/events/${THEME_QA_IDS.event}`,
  "/groups/[id]/more": `/groups/${group}/more`,
  "/groups/[id]/music": `/groups/${group}/music`,
  "/groups/[id]/notes": `/groups/${group}/notes`,
  "/groups/[id]/my-schedule": `/groups/${group}/my-schedule`,
  "/groups/[id]/rehearsal": `/groups/${group}/rehearsal`,
  "/groups/[id]/rehearsal/recordings": `/groups/${group}/rehearsal/recordings`,
  "/groups/[id]/resources": `/groups/${group}/resources`,
  "/groups/[id]/resources/manage": `/groups/${group}/resources/manage`,
  "/groups/[id]/search": `/groups/${group}/search`,
  "/groups/[id]/setlists": `/groups/${group}/setlists`,
  "/groups/[id]/song-suggestions": `/groups/${group}/song-suggestions`,
  "/groups/[id]/song-suggestions/[suggestionId]": `/groups/${group}/song-suggestions/${THEME_QA_IDS.suggestion}`,
  "/groups/[id]/song-suggestions/review": `/groups/${group}/song-suggestions/review`,
  "/groups/[id]/studio": `/groups/${group}/studio`,
  "/groups/[id]/team": `/groups/${group}/team`,
  "/groups/[id]/team-readiness": `/groups/${group}/team-readiness`,
  "/kids-ministry/curriculum/parent/[week]/[room]": "/kids-ministry/curriculum/parent/1/early-childhood",
  "/kids-ministry/curriculum/print/[week]/[room]": "/kids-ministry/curriculum/print/1/early-childhood",
  "/couples/marriage/academy/[courseSlug]": `/couples/marriage/academy/${THEME_QA_IDS.course}`,
  "/couples/marriage/academy/[courseSlug]/[lessonSlug]": `/couples/marriage/academy/${THEME_QA_IDS.course}/${THEME_QA_IDS.lesson}`,
  "/couples/marriage/growing/devotions/[dayId]": "/couples/marriage/growing/devotions/becoming-one-31-day-01",
  "/couples/community/stories/[profileId]": "/couples/community/stories/theme-qa-story",
};

const ALREADY_COVERED = new Set([
  "/fasting-prayer-2027/day/1",
  "/training/handout/member-quick-reference",
  "/finance?sample=1",
]);

export const OUTSTANDING_STATIC_ROUTES = [
  "/admin/attendance",
  "/admin/bible-usage",
  "/events",
  "/ministry-reports",
  "/admin/devotions",
  "/admin/ministry-reports",
  "/worship/run-sheet?date=2026-12-13&time=10:00",
  "/worship/shepherding",
] as const;

export function outstandingVisitPaths() {
  const dynamic = Object.values(THEME_FIXTURE_VISITS).filter((visit) => !ALREADY_COVERED.has(visit));
  return [...dynamic, ...OUTSTANDING_STATIC_ROUTES];
}

function writeJson(name: string, value: unknown) {
  writeFileSync(path.join(E2E_DATA, name), JSON.stringify(value, null, 2));
}

/** Writes synthetic records into .e2e-isolated/data. Never reads or writes production data. */
export function seedThemeQaFixtures() {
  const now = "2026-12-10T18:00:00.000Z";
  const leader = THEME_QA_IDS.leader;

  writeJson("pastoral-roles.json", {
    seniorPastorUserId: leader,
    associatePastorUserId: "marriage-e2e-partner-a",
    updatedAt: now,
    updatedBy: leader,
    updatedByName: "Theme QA Leader",
  });

  writeJson("devotions.json", [
    {
      id: THEME_QA_IDS.devotion,
      title: "Synthetic devotion",
      verse: "The Lord is my shepherd.",
      reference: "Psalm 23:1",
      readingTime: "2 min",
      content: "A synthetic devotion used only by the isolated theme check.",
      prayer: "Guide this test.",
      date: "December 10, 2026",
      published: true,
      authorId: leader,
      authorName: "Theme QA Leader",
      createdAt: now,
      updatedAt: now,
    },
  ]);

  writeJson("urgent-alerts.json", [
    {
      id: THEME_QA_IDS.alert,
      title: "Synthetic alert",
      message: "This alert exists only in the isolated theme check.",
      active: true,
      createdBy: leader,
      createdByName: "Theme QA Leader",
      createdAt: now,
      updatedAt: now,
    },
  ]);

  writeJson("guest-submissions.json", [
    {
      id: THEME_QA_IDS.guest,
      name: "Synthetic Guest",
      email: "theme-qa-guest@test.local",
      phone: "555-0100",
      visitDate: "2026-12-07",
      serviceTime: "10:00",
      isFirstVisit: true,
      notes: "Synthetic follow-up guest. Not a real person.",
      status: "new",
      submittedAt: now,
    },
  ]);

  writeJson("giving-records.json", [
    {
      id: THEME_QA_IDS.giving,
      userId: leader,
      donorName: "Synthetic Member",
      donorEmail: "theme-qa-leader@test.local",
      amount: 25,
      effectiveAmount: 25,
      currency: "usd",
      fund: "tithe",
      method: "cash",
      givenOn: "2026-12-07",
      notes: "Synthetic contribution. Not a real gift.",
      source: "manual",
      recordedBy: leader,
      recordedByName: "Theme QA Leader",
      createdAt: now,
    },
  ]);

  writeJson("kids-checkins.json", [
    {
      id: THEME_QA_IDS.checkIn,
      parentName: "Theme QA Leader",
      parentUserId: leader,
      familyMemberId: THEME_QA_IDS.child,
      childName: "Synthetic Child",
      ageGroup: "Elementary",
      service: "10:00",
      allergies: "None",
      securityCode: "QA01",
      authorizedPickup: [{ name: "Theme QA Leader", relationship: "parent" }],
      checkedInAt: now,
      pickupVerified: false,
    },
  ]);

  writeJson("marriage-counseling.json", {
    journeys: [
      {
        id: THEME_QA_IDS.journey,
        coupleLinkId: "",
        programType: "premarital",
        status: "active",
        currentModuleId: THEME_QA_IDS.module,
        counselorUserId: leader,
        createdBy: leader,
        createdAt: now,
        updatedAt: now,
        pairingMode: "journey_invite",
        participantAId: leader,
        participantBId: null,
        guidedModuleIds: [THEME_QA_IDS.module],
      },
    ],
    consents: [],
    responses: [],
    unlocks: [],
    journal: [],
    assignments: [],
    sessions: [
      {
        id: THEME_QA_IDS.session,
        journeyId: THEME_QA_IDS.journey,
        scheduledAt: now,
        status: "scheduled",
        createdBy: leader,
        createdAt: now,
        updatedAt: now,
      },
    ],
    counselorNotes: [],
    discussionMarks: [],
    invites: [],
    revisionRequests: [],
    auditLogs: [],
    actionPlans: [],
    sharedGoals: [],
    sharingConsents: [],
    activitySyncSessions: [],
  });

  const memberGroupIds = new Set([
    "group-choir",
    "group-team-zncf",
    "group-follow-up",
    "group-kids",
  ]);
  writeJson(
    "groups.json",
    CHURCH_MINISTRY_GROUPS.map((seed) => {
      const enrolled = memberGroupIds.has(seed.id);
      return {
        id: seed.id,
        name: seed.name,
        description: seed.description,
        category: seed.category,
        createdBy: leader,
        creatorName: "Theme QA Leader",
        createdAt: now,
        updatedAt: now,
        visibility: seed.visibility,
        memberIds: seed.id === "group-leaders" ? ["marriage-e2e-partner-b"] : enrolled ? [leader] : [],
        adminIds: enrolled ? [leader] : [],
        assistantAdminIds: [],
        requiresApproval: seed.requiresApproval,
        isSystem: seed.isSystem,
        signupVisible: seed.signupVisible,
      };
    }),
  );

  writeJson("worship-service-plans.json", [
    {
      id: "theme-qa-plan",
      serviceDate: "2026-12-13",
      serviceTime: "10:00",
      serviceType: "sunday",
      title: "Synthetic service",
      status: "published",
      songs: [{ id: "theme-qa-song", title: "Synthetic song", key: "G", leaderName: "Synthetic Song Leader" }],
      team: [],
      createdBy: leader,
      createdByName: "Theme QA Leader",
      createdAt: now,
      updatedAt: now,
    },
  ]);

  writeJson("marriage-session-homework.json", {
    homework: [
      {
        id: THEME_QA_IDS.homework,
        journeyId: THEME_QA_IDS.journey,
        counselorUserId: leader,
        sessionId: THEME_QA_IDS.session,
        title: "Synthetic homework",
        instructions: "A synthetic assignment used only by the isolated theme check.",
        status: "released",
        activities: [],
        releasedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
    responses: [],
  });
}
