import assert from "node:assert/strict";
import {
  findDuplicateClusters,
  mapUsersToDuplicateCandidates,
} from "../src/lib/person-duplicate-detect.ts";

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

console.log("person duplicate detect OK");