import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getServiceDateLabel, suggestAgeGroupFromBirthYear } from "../src/lib/kids-workspace-types";
import {
  assertAllowedAgeGroupValue,
  assertAllowedService,
  buildRegisteredCheckInPayload,
  filterAnnouncementsForUser,
  filterRosterByScope,
  isAllowedAgeGroup,
  sanitizeRosterEntry,
} from "../src/lib/kids-ministry-policy-server";
import type { KidsAnnouncement } from "../src/lib/kids-workspace-types";
import type { KidsRosterEntry } from "../src/lib/kids-types";
import { describeRosterContact, summarizeKidsAttendance } from "../src/lib/kids-server";

assert.equal(suggestAgeGroupFromBirthYear("2019"), "Elementary (6-11)");
assert.match(getServiceDateLabel(new Date("2026-11-21T12:00:00Z")), /^\d{4}-\d{2}-\d{2}$/);

assert.throws(() => assertAllowedService("Not a service"), /Invalid service/);
assert.throws(() => assertAllowedAgeGroupValue("Toddler room"), /Invalid classroom/);

const scopeTeacher = {
  canManage: false,
  service: "Sunday Morning",
  serviceDate: "2026-11-21",
  confirmedAgeGroups: ["Preschool (3-5)"],
  canCheckIn: true,
  myAssignments: [],
};
assert.equal(isAllowedAgeGroup(scopeTeacher, "Preschool (3-5)"), true);
assert.equal(isAllowedAgeGroup(scopeTeacher, "Elementary (6-11)"), false);

const roster: KidsRosterEntry[] = [
  {
    id: "1",
    childName: "Ada",
    parentName: "Parent",
    ageGroup: "Preschool (3-5)",
    service: "Sunday Morning",
    checkedInAt: new Date().toISOString(),
    allergies: "Peanuts",
    medicalNotes: "Epi pen",
    hasAllergyAlert: true,
    hasMedicalAlert: true,
    authorizedPickup: [{ name: "Aunt", phone: "555", relationship: "aunt" }],
  },
  {
    id: "2",
    childName: "Ben",
    parentName: "Parent",
    ageGroup: "Elementary (6-11)",
    service: "Sunday Morning",
    checkedInAt: new Date().toISOString(),
  },
];

const scoped = filterRosterByScope(roster, scopeTeacher);
assert.equal(scoped.length, 1);
assert.equal(scoped[0]?.childName, "Ada");

const redacted = sanitizeRosterEntry(scoped[0]!, false);
assert.equal(redacted.allergies, "Allergy alert on file — see room lead.");
assert.equal(redacted.medicalNotes, "Medical alert on file — see room lead.");
assert.equal(redacted.authorizedPickup?.[0]?.phone, undefined);

const announcements: KidsAnnouncement[] = [
  {
    id: "a1",
    title: "All",
    body: "Team",
    audience: "all_teachers",
    createdBy: "lead",
    createdByName: "Lead",
    publishedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
  {
    id: "a2",
    title: "Leaders",
    body: "Private",
    audience: "leaders_only",
    createdBy: "lead",
    createdByName: "Lead",
    publishedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  },
];
assert.equal(filterAnnouncementsForUser(announcements, false).length, 1);
assert.equal(filterAnnouncementsForUser(announcements, true).length, 2);

const payload = buildRegisteredCheckInPayload({
  parent: { id: "parent-1", name: "Guardian Name" },
  child: {
    id: "child-1",
    name: "Child Name",
    relationship: "child",
    allergies: "None",
    medicalNotes: "Asthma",
    authorizedPickup: [{ name: "Pickup", phone: "555-0100" }],
  },
  ageGroup: "Preschool (3-5)",
  service: "Sunday Morning",
  securityCode: "123456",
});
assert.equal(payload.parentUserId, "parent-1");
assert.equal(payload.familyMemberId, "child-1");
assert.equal(payload.childName, "Child Name");
assert.equal(payload.allergies, "None");

const api = readFileSync("src/app/api/kids/ministry/route.ts", "utf8");
assert.match(api, /childSearch/);
assert.match(api, /memberSearch/);
assert.match(api, /assign-teacher/);
assert.match(api, /complete-lesson/);
assert.match(api, /attest-safeguarding-training/);
assert.match(api, /verify-volunteer-safeguarding/);
assert.match(api, /teacher-checkin/);
assert.match(api, /familyMemberId/);
assert.match(api, /filterAnnouncementsForUser/);
assert.match(api, /verifyRegisteredChildForCheckIn/);
assert.match(api, /curriculumQuarter/);
assert.match(api, /curriculumResource/);
assert.match(api, /save-curriculum-feedback/);
assert.match(api, /set-curriculum-status/);
assert.doesNotMatch(api, /mark-safeguarding-complete/);

const panel = readFileSync("src/components/kids/KidsMinistryPanel.tsx", "utf8");
assert.match(panel, /KidsTeacherHomeTab/);
assert.match(panel, /KidsRegisteredChildPicker/);
assert.match(panel, /first letter of child's name/);
assert.match(panel, /attest-safeguarding-training/);
assert.match(panel, /Church App/);
assert.match(panel, /Contact Parent/);
assert.match(panel, /kids-dock/);
assert.match(panel, /Child Details/);
assert.doesNotMatch(panel, /entry\.securityCode/);
assert.doesNotMatch(panel, /In your room/);
assert.match(readFileSync("src/components/kids/kids-workspace.css", "utf8"), /#c2410c/);
assert.match(readFileSync("src/components/kids/kids-workspace.css", "utf8"), /#fff7ed/);
assert.match(api, /summarizeKidsAttendance/);
assert.doesNotMatch(readFileSync("src/components/kids/KidsMinistryWorkspaceTabs.tsx", "utf8"), /In your room/);

const rows = [
  { id: "a", ageGroup: "Preschool (3-5)", parentUserId: "p" },
  { id: "b", ageGroup: "Nursery (0-2)" },
];
const unassigned = summarizeKidsAttendance({
  active: rows,
  checkedOut: [{ id: "c", ageGroup: "Preschool (3-5)" }],
  pickupIds: ["a"],
  confirmedAgeGroups: [],
  canManage: false,
});
assert.equal(unassigned.checkedInLabel, "Service-wide");
assert.equal(unassigned.assignmentValid, false);
assert.equal(unassigned.assignmentLabel, "None");
assert.equal(unassigned.checkedIn, 2);
assert.equal(unassigned.guestArrivals, 1);
assert.equal(unassigned.awaitingPickup, 1);
assert.match(unassigned.scopeNote, /not assigned to you/);

const classroom = summarizeKidsAttendance({
  active: rows,
  checkedOut: [],
  pickupIds: [],
  confirmedAgeGroups: ["Preschool (3-5)"],
  canManage: false,
});
assert.equal(classroom.checkedInLabel, "Your classroom");
assert.equal(classroom.checkedIn, 1);
assert.equal(classroom.serviceCheckedIn, 2);
assert.equal(classroom.guestArrivals, 0);

const manager = summarizeKidsAttendance({
  active: rows,
  checkedOut: [],
  pickupIds: [],
  confirmedAgeGroups: ["Preschool (3-5)", "Nursery (0-2)"],
  canManage: true,
});
assert.equal(manager.checkedInLabel, "Service-wide");
assert.equal(manager.assignmentLabel, "Service oversight");
assert.equal(manager.checkedIn, 2);

const contact = describeRosterContact({
  appAvailable: true,
  smsEnabled: false,
  hasPhone: true,
  consented: true,
  optedOut: false,
});
assert.equal(contact.appAvailable, true);
assert.equal(contact.smsTransmission, "disabled");
assert.equal(contact.smsConsent, "documented");
assert.equal(contact.callAvailable, true);
assert.equal(contact.whatsApp, "off");

const tabs = readFileSync("src/components/kids/KidsMinistryWorkspaceTabs.tsx", "utf8");
const team = readFileSync("src/components/kids/KidsTeamPanel.tsx", "utf8");
const kidsCss = readFileSync("src/components/kids/kids-workspace.css", "utf8");
assert.match(team, /directorySearch/);
assert.match(team, /Type first letters of name/);
assert.match(team, /Add Team Member/);
assert.match(api, /add-team-member/);
assert.match(api, /searchChurchDirectory/);
assert.match(kidsCss, /minmax\(0, 1fr\)/);
assert.match(kidsCss, /padding-top: env\(safe-area-inset-top, 0px\)/);
assert.doesNotMatch(kidsCss, /max-width: 10\.5rem/);
assert.doesNotMatch(tabs, /aria-hidden="true">In</);

const archive = readFileSync("prisma/migrations/20261210230000_kids_test_record_archive/migration.sql", "utf8");
assert.match(archive, /Test child 1/);
assert.match(archive, /Test child 2/);
assert.match(archive, /'Test child'/);
assert.match(archive, /"parentUserId" IS NULL/);
assert.match(archive, /"familyMemberId" IS NULL/);
assert.doesNotMatch(archive, /securityCode|medicalNotes|allergies/);

const schema = readFileSync("prisma/schema.prisma", "utf8");
assert.match(schema, /model KidsTeacherAssignment/);
assert.match(schema, /model KidsLessonCompletion/);
assert.match(schema, /model KidsCurriculumReviewState/);
assert.match(schema, /model KidsCurriculumFeedback/);
assert.match(schema, /safeguardingSelfAttestedAt/);
assert.match(schema, /safeguardingLeaderVerifiedAt/);

const workspaceDb = readFileSync("src/lib/stores/kids-workspace-db.ts", "utf8");
assert.match(workspaceDb, /prisma\.kidsCurriculumReviewState/);
assert.match(workspaceDb, /prisma\.kidsCurriculumFeedback/);
assert.doesNotMatch(workspaceDb, /kids-curriculum-review-q1-2027\.json/);

console.log("Kids Ministry workspace regression checks passed.");