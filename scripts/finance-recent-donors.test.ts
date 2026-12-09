import assert from "node:assert/strict";
import { recentDonorLabel, uniqueRecentDonors } from "../src/lib/finance-team/recent-donors";

const rows = [
  { id: "a1", donorName: "Ada Mensah", userId: "member-ada", givenOn: "2026-12-06", status: "verified" },
  { id: "a2", donorName: "Ada Mensah", userId: "member-ada", givenOn: "2026-12-02", status: "verified" },
  { id: "guest", donorName: "Ada Mensah", donorEmail: "guest@example.com", givenOn: "2026-12-05", status: "verified" },
  { id: "same-name", donorName: "Ada Mensah", givenOn: "2026-12-04", status: "verified" },
  { id: "anon", donorName: "Anonymous", userId: "hidden", givenOn: "2026-12-07", status: "verified" },
  { id: "pending", donorName: "Jordan Cole", userId: "member-jordan", givenOn: "2026-12-08", status: "pending" },
  { id: "jordan", donorName: "Jordan Cole", userId: "member-jordan", givenOn: "2026-12-03", status: "verified" },
];

const unique = uniqueRecentDonors(rows);
assert.deepEqual(unique.map((row) => row.id), ["a1", "guest", "same-name", "jordan"]);
assert.equal(unique.some((row) => row.donorName === "Anonymous"), false);
const labels = unique.map((row) => recentDonorLabel(row.donorName, unique.map((donor) => donor.donorName)));
assert.equal(labels.filter((label) => label.startsWith("Ada")).length, 3);
assert.ok(labels.some((label) => label !== "Ada"));

console.log("finance recent donors ok");
