import assert from "node:assert/strict";
import { directoryReturnHref, groupPeopleByLetter, personInitials, personMatchesDirectoryFilters, personMatchesQuery } from "../src/lib/people-directory";
import type { AdminPeopleEntry } from "../src/lib/member-types";

function person(overrides: Partial<AdminPeopleEntry>): AdminPeopleEntry {
  return {
    id: "user-1",
    name: "Ada Lovelace",
    email: "ada@example.com",
    phone: "(303) 555-0100",
    campusId: "colorado",
    role: "member",
    participationType: "member",
    standing: "active",
    createdAt: "2026-01-01T00:00:00.000Z",
    familyCount: 0,
    family: [],
    groups: [],
    ...overrides,
  };
}

const ada = person({});
assert.equal(personInitials("Ada Lovelace"), "AL");
assert.equal(personInitials("Madonna"), "M");
assert.equal(personMatchesQuery(ada, "A"), true);
assert.equal(personMatchesQuery(ada, "lovelace"), true);
assert.equal(personMatchesQuery(ada, "ada@example.com"), true);
assert.equal(personMatchesQuery(ada, "555"), true);
assert.equal(personMatchesQuery(ada, "zzzz"), false);
assert.equal(personMatchesDirectoryFilters(ada, { kind: "members", campusId: "", ministry: "", standing: "any" }), true);
assert.equal(personMatchesDirectoryFilters(ada, { kind: "guests", campusId: "", ministry: "", standing: "any" }), false);
assert.equal(personMatchesDirectoryFilters(person({ role: "leader" }), { kind: "leaders", campusId: "", ministry: "", standing: "any" }), true);
assert.equal(personMatchesDirectoryFilters(person({ pastoralRole: "senior_pastor" }), { kind: "leaders", campusId: "", ministry: "", standing: "any" }), true);
assert.equal(personMatchesDirectoryFilters(person({ standing: "inactive" }), { kind: "all", campusId: "", ministry: "", standing: "inactive" }), true);
assert.equal(personMatchesDirectoryFilters(person({ groups: [{ id: "g", name: "Choir", status: "member" }] }), { kind: "all", campusId: "", ministry: "Choir", standing: "any" }), true);
assert.deepEqual(groupPeopleByLetter([ada, person({ id: "user-2", name: "Grace Hopper" })]).map(([letter]) => letter), ["A", "G"]);
assert.equal(directoryReturnHref("q=Ada&kind=members&next=/admin"), "/admin/people?q=Ada&kind=members");
assert.equal(directoryReturnHref(null), "/admin/people");
console.log("people directory ok");
