import assert from "node:assert/strict";
import {
  findDuplicateClusters,
  mapUsersToDuplicateCandidates,
} from "../src/lib/person-duplicate-detect.ts";
import { phonesMatch, preferredPhone } from "../src/lib/person-name-normalize.ts";

const users = mapUsersToDuplicateCandidates([
  {
    id: "a",
    name: "John Smith",
    email: "john@gmail.com",
    phone: "(303) 555-1212",
    campusId: "main",
    role: "member",
    createdAt: "2026-01-01",
  },
  {
    id: "b",
    name: "Jon Smith",
    email: "jon.smith@outlook.com",
    phone: "303-555-1212",
    campusId: "main",
    role: "member",
    createdAt: "2026-02-01",
  },
  {
    id: "c",
    name: "Maria Garcia",
    email: "maria@church.org",
    phone: null,
    campusId: "main",
    role: "member",
    createdAt: "2026-02-01",
  },
]);

const clusters = findDuplicateClusters(users);
assert.equal(clusters.length, 1);
assert.equal(clusters[0].members.length, 2);
assert.ok(clusters[0].reasons.includes("same_phone"));

const countryCode = mapUsersToDuplicateCandidates([
  {
    id: "gmail",
    name: "Zaq Nombre",
    email: "person@gmail.com",
    phone: "3035550530",
    campusId: "colorado",
    role: "leader",
    createdAt: "2026-08-13",
  },
  {
    id: "yahoo",
    name: "Zaq Nombre",
    email: "person@yahoo.com",
    phone: "+1 303 555 0530",
    campusId: "colorado",
    role: "leader",
    createdAt: "2026-08-12",
  },
]);
const phoneClusters = findDuplicateClusters(countryCode);
assert.equal(phoneClusters.length, 1);
assert.ok(phoneClusters[0].reasons.includes("same_phone"));
assert.equal(phonesMatch("3035550530", "+13035550530"), true);
assert.equal(phonesMatch("3035550530", "7205559999"), false);
assert.equal(preferredPhone("3035550530", "+1 303 555 0530"), "+1 303 555 0530");

console.log("person duplicate detect OK");