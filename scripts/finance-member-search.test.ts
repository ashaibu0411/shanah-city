import assert from "node:assert/strict";
import { memberSearchRank, presentMember, rankMemberMatches } from "../src/lib/finance-team/member-search";

const ada = { id: "1", name: "Ada Mensah", displayName: "Ada Mensah", email: "ada@shanahcity.org", phone: "(303) 555-0100" };
const adam = { id: "2", name: "Adam Cole", email: "adam@example.com", phone: "7205550199" };
const jordan = { id: "3", name: "Jordan Cole", email: "jordan.ada@example.com", phone: null };

assert.equal(memberSearchRank("Ada Mensah", ada), 0);
assert.equal(memberSearchRank("ada", ada) < memberSearchRank("ada", jordan), true);
assert.equal(memberSearchRank("3035550100", ada), 0);
assert.deepEqual(rankMemberMatches("ada", [jordan, adam, ada]).map((row) => row.id), ["1", "2", "3"]);

const shown = presentMember({ id: "9", name: "Ruth Boateng", email: "  ", phone: null, avatarUrl: "" });
assert.equal(shown.firstName, "Ruth");
assert.equal(shown.lastName, "Boateng");
assert.equal(shown.email, null);
assert.equal(shown.phone, null);
assert.equal(shown.avatarUrl, null);

console.log("finance-member-search.test.ts OK");
