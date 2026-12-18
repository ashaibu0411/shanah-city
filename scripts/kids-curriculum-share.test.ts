import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CURRICULUM_SHARE_ROOMS, curriculumShareRoom, curriculumSharePath, curriculumShareCandidate, curriculumSharePermission, hasCurriculumForwardPermission } from "../src/lib/kids-curriculum-share";
import type { KidsVolunteerProfile, KidsTeacherAssignment } from "../src/lib/kids-workspace-types";

for (const room of CURRICULUM_SHARE_ROOMS) {
  assert.equal(curriculumShareRoom(room), room);
  assert.equal(curriculumSharePath(room), "/kids-ministry?tab=curriculum&room=" + room);
}
for (const invalid of [null, "", "teens", "youth&tab=home", "https://example.com", ["youth"]]) assert.equal(curriculumShareRoom(invalid), null);

const profile: KidsVolunteerProfile = {
  userId: "teacher", userName: "Synthetic Teacher", roles: [], onboardingComplete: true,
  safeguardingLeaderVerifiedAt: "2026-12-01", ministryRole: "teacher", accessStatus: "active", updatedAt: "2026-12-01",
};
const assignment: KidsTeacherAssignment = {
  id: "a", userId: "teacher", userName: "Synthetic Teacher", role: "teacher", ageGroup: "Youth (12+)",
  service: "Sunday Morning", serviceDate: "2027-01-03", status: "confirmed", assignedBy: "leader", createdAt: "", updatedAt: "",
};
assert.equal(curriculumShareCandidate(profile, [], "Youth (12+)"), true);
for (const accessStatus of ["pending", "suspended", "revoked"] as const) {
  assert.equal(curriculumShareCandidate({ ...profile, accessStatus }, [assignment], "Youth (12+)"), false);
}
assert.equal(curriculumShareCandidate({ ...profile, safeguardingLeaderVerifiedAt: undefined }, [assignment], "Youth (12+)"), false);
assert.equal(curriculumShareCandidate({ ...profile, ministryRole: "volunteer" }, [assignment], "Nursery (0-2)"), false);
assert.equal(curriculumShareCandidate({ ...profile, ministryRole: "volunteer" }, [assignment], "Youth (12+)"), true);
assert.equal(curriculumShareCandidate({ ...profile, ministryRole: "volunteer" }, [{ ...assignment, status: "pending" }], "Youth (12+)"), false);
assert.equal(curriculumShareCandidate({ ...profile, ministryRole: "leader" }, [], "Youth (12+)"), true);

const grants = [{ permission: curriculumSharePermission("youth"), active: true }];
assert.equal(hasCurriculumForwardPermission("youth", true, grants), true);
assert.equal(hasCurriculumForwardPermission("nursery", true, grants), false);
assert.equal(hasCurriculumForwardPermission("youth", false, grants), false);
assert.equal(hasCurriculumForwardPermission("youth", true, [{ ...grants[0], active: false }]), false);
assert.equal(hasCurriculumForwardPermission("youth", true, []), false);
assert.equal(hasCurriculumForwardPermission("youth", true, [{ permission: "events.manage", active: true }]), false);

const route = readFileSync("src/app/api/kids/ministry/route.ts", "utf8");
assert.match(route, /curriculumShareRecipients\(room, user\)/);
assert.match(route, /shareKidsCurriculum\(room, user, recipients, body.allowForwarding === true\)/);
assert.match(route.slice(route.indexOf('action === "revoke-curriculum-forwarding"'), route.indexOf('action === "revoke-curriculum-forwarding"') + 300), /canManageKidsMinistry\(user\)/);
const server = readFileSync("src/lib/kids-curriculum-share-server.ts", "utf8");
assert.match(server, /if \(!eligible \|\| \(allowForwarding && !eligible.canDelegate\)\) return null/);
assert.match(server, /if \(!access.rooms.includes\(room\)\) return null/);
assert.match(server, /data: \{ active: false \}/);
assert.match(server, /canAccessKidsMinistry\(\{ id: member.id \}\)/);
assert.match(server, /recipientIds.some\(id => !allowed.has\(id\)\)/);
assert.match(server, /skipDuplicates: true/);
assert.match(server, /sendPushToUsers\(newIds, payload, "kids"/);
assert.doesNotMatch(server, /notifyParent|sendSms|WhatsApp|saveKidsAssignment/);
const page = readFileSync("src/app/kids-ministry/page.tsx", "utf8");
assert.match(page, /curriculumSharePath\(room\)/);
assert.match(page, /initialCurriculumRoom=\{room \?\? undefined\}/);
console.log("Kids curriculum share tests passed.");
