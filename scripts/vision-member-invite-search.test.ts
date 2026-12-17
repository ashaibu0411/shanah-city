import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_VISION_INVITE_MEMBERS, normalizeVisionInviteBatch, toggleVisionInviteMember } from "../src/lib/vision-invite-batch";

const api = readFileSync("src/app/api/vision/plans/route.ts", "utf8");
const ui = readFileSync("src/components/vision/VisionCenterHub.tsx", "utf8");

assert.match(api, /params\.has\("memberSearch"\)/);
const search = api.slice(api.indexOf('if (params.has("memberSearch"))'), api.indexOf('const planId = params.get("planId")'));
assert.match(search, /if \(!isOwner\) return deny\(\)/, "Directory must be owner-only");
assert.match(search, /query\.length < 2/, "Short queries must be rejected");
assert.match(search, /prisma\.user\.findMany/, "Search must include all registered users");
assert.match(search, /name: \{ contains: query, mode: "insensitive" \}/);
assert.match(search, /email: \{ contains: query, mode: "insensitive" \}/);
assert.match(search, /displayName: \{ contains: query, mode: "insensitive" \}/);
assert.match(search, /select: \{ id: true, name: true, displayName: true, email: true \}/);
assert.match(search, /take: 40/, "Result size bounded");
assert.doesNotMatch(search, /passwordHash/, "Never expose passwords");
assert.match(search, /private, no-store/, "No directory caching");
assert.match(api, /action === "assign"/);
assert.match(api, /getUserById\(userId\)/, "Invitation target must be validated");
assert.match(ui, /Search all registered church members/);
assert.match(ui, /memberQuery\.trim\(\)\.length < 2/);
assert.match(ui, /AbortController/, "Prevent stale or cross-query search results");
const batch = api.slice(api.indexOf('if (action === "assign-members")'), api.indexOf('if (action === "assign")'));
assert.match(api, /if \(!isOwner\) return deny\(\);[\s\S]*if \(action === "assign-members"\)/, "Only the Senior Pastor can batch-invite");
assert.match(batch, /members\.length !== batch\.userIds\.length/, "All accounts must be validated before assigning");
assert.match(batch, /visionAssignment\.createManyAndReturn\([\s\S]*skipDuplicates: true/, "Concurrent and repeated submissions skip existing assignments");
assert.doesNotMatch(batch, /visionAssignment\.(update|upsert)/, "Do not change existing reviewer deadlines or responses");
assert.match(batch, /assigned\.slice\(offset, offset \+ 5\)\.map\(member => notifyVisionLeader\(member\.userId, planId, "assigned"\)\)/, "Only newly assigned recipients receive notifications");
assert.match(batch, /alreadyAssignedCount/);
assert.match(api, /const assignedMembers = isOwner && plan\.assignments\.length/, "Only the owner receives the directory names of all invited members");
assert.match(ui, /assignmentPeople\.find\(l => l\.id === a\.userId\)/);
assert.match(ui, /toggleVisionInviteMember\(current, member\)/);
assert.match(ui, /userIds: selectedMembers\.map\(member => member\.id\)/);
assert.match(ui, /disabled=\{busy \|\| !selectedMembers\.length\}/);
assert.match(ui, /Already invited/);
assert.match(ui, /aria-label="Selected members"/);
assert.match(ui, /setInviteNotice\(/, "Confirmation appears beside the invite form");
assert.match(ui, /const result = await request\("POST", \{ action: "assign-members"[\s\S]*?setSelectedMembers\(\[\]\)/, "Only clear selection once the server saved the invitations");
assert.ok(ui.indexOf('aria-label="Invite members privately"') < ui.indexOf("selected.assignments.map(a => ("), "The form must be above the existing reviewer list");

const now = new Date("2026-12-16T18:00:00Z");
assert.deepEqual(normalizeVisionInviteBatch(["one", "two", "one"], "2026-12-18", now), {
  userIds: ["one", "two"], deadline: new Date("2026-12-18T23:59:59Z"),
});
assert.deepEqual(normalizeVisionInviteBatch(["one"], "", now), { userIds: ["one"], deadline: null });
for (const invalid of [[], [" "], [" a"], [42], "one", Array.from({ length: 51 }, (_, i) => String(i))]) {
  assert.ok("error" in normalizeVisionInviteBatch(invalid, "", now));
}
for (const invalid of ["2026-02-30", "2026-13-01", "2026-12-15", "not a date", 123]) {
  assert.ok("error" in normalizeVisionInviteBatch(["one"], invalid, now));
}
const first = { id: "one", name: "One" };
const second = { id: "two", name: "Two" };
const selected = toggleVisionInviteMember(toggleVisionInviteMember([], first), second);
assert.deepEqual(selected, [first, second], "Selections accumulate across searches");
assert.deepEqual(toggleVisionInviteMember(selected, first), [second]);
const full = Array.from({ length: MAX_VISION_INVITE_MEMBERS }, (_, i) => ({ id: String(i) }));
assert.equal(toggleVisionInviteMember(full, { id: "extra" }).length, MAX_VISION_INVITE_MEMBERS);
assert.equal(toggleVisionInviteMember(full, full[0]).length, MAX_VISION_INVITE_MEMBERS - 1);
console.log("Private Vision multi-member invitation and reviewer directory checks passed.");
