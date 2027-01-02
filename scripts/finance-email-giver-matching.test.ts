import assert from "node:assert/strict";
import { buildGiverIdentities, giverNameRank, normalizeGiverName, noticeKey, previewGiverMatches, searchGiverIdentities, validGiverSearch, nearbyNoticeDays } from "../src/lib/finance-team/giving-email-matching";
import type { PaymentNotice } from "../src/lib/finance-team/giving-email";

const identities = buildGiverIdentities([
  { id: "a", name: "Amelia Test", displayName: "Amy Test", email: "amelia@example.test", phone: "+1 (303) 555-1234" },
  { id: "b", name: "Jordan Example", email: "one@example.test" },
  { id: "c", name: "Jordan Example", email: "two@example.test" },
  { id: "d", name: "María Test" },
  { id: "e", name: "Taylor A Sample" },
  { id: "f", name: "Alex Guest", email: "alex@example.test" },
  { id: "g", name: "Sam" },
  { id: "a", name: "Amelia Test" }, // same member ID isn't a second identity
  { id: "anonymous", name: "Anonymous" },
], [
  { id: "x", donorName: "Guest Sample", donorEmail: "guest@example.test", donorPhone: "3035551122" },
  { id: "x-repeat", donorName: "GUEST SAMPLE", donorEmail: "GUEST@example.test", donorPhone: "3035551122" },
  { id: "y", donorName: "Alex Guest", donorEmail: "alex@example.test" }, // same name and email as member: still manual review
  { id: "z-one", donorName: "No Email" },
  { id: "z-two", donorName: "No Email" },
  { id: "anon", donorName: "Anonymous Donor" },
]);
function receipt(donorName: string, reference: string, method: PaymentNotice["method"] = "zelle"): PaymentNotice {
  return { donorName, reference, method, amountCents: 3000, feeCents: null, suggestedFund: null, noticeDate: "2027-01-01", reportedStatus: method === "zelle" ? "Deposited" : "Complete" };
}
const receipts = [
  receipt(" AMELIA   TEST ", "111111"), receipt("Amy Test", "111112"), receipt("Jordan Example", "111113"),
  receipt("Maria Test", "111114"), receipt("Sample Taylor A", "111115"), receipt("Taylor Sample", "111116"),
  receipt("Guest Sample", "D-TEST00001", "cashapp"), receipt("Alex Guest", "111118"), receipt("No Email", "111119"),
  receipt("New Person", "111120"), receipt("Sam", "111121"), receipt("Anonymous", "111122"),
  receipt("Amelia Test", "111123"), receipt("Amelia Test", "111124"),
];
const preview = previewGiverMatches(receipts, identities, [
  // Same reference despite date or amount differences: do not record again.
  { method: "ZELLE", reference: "# 111111", amountCents: 2000, givenOn: "2026-01-01", donorName: "Other Name", userId: null },
  // Other provider must never count as the same payment reference.
  { method: "cash app", reference: "111112", amountCents: 3000, givenOn: "2027-01-01", donorName: "Amelia Test", userId: "a" },
  // Nearby amount/date/name is only a possible duplicate.
  { method: "zelle", reference: null, amountCents: 3000, givenOn: "2026-12-31", donorName: "Jordan Example", userId: null },
  { method: "cash-app", reference: "d-test00001", amountCents: 3000, givenOn: "2027-01-01", donorName: "Guest Sample", userId: null },
]);
assert.equal(preview.status, "ready");
if (preview.status !== "ready") throw Error("Expected ready");
assert.deepEqual(preview.matches.map(m => m.status), ["likely", "review", "review", "review", "review", "review", "review", "review", "review", "unmatched", "review", "unmatched", "likely", "likely"]);
assert.deepEqual(preview.matches[0].duplicate, { status: "reference_found", count: 1 });
assert.deepEqual(preview.matches[1].duplicate, { status: "no_reference_match", count: 0 });
assert.deepEqual(preview.matches[2].duplicate, { status: "possible_existing", count: 1 });
assert.deepEqual(preview.matches[6].duplicate, { status: "reference_found", count: 1 });
assert.equal(preview.matches[6].suggestions.length, 1);
assert.equal(preview.matches[7].suggestions.length, 2);
assert.equal(preview.matches[8].suggestions.length, 2);
assert.equal(preview.matches.length, receipts.length);
assert.notEqual(noticeKey(receipts[12]), noticeKey(receipts[13]));
assert.equal(preview.matches[12].suggestions[0].id, preview.matches[13].suggestions[0].id);
assert.equal(giverNameRank("Amelia Test", "Amalia Test"), null);
assert.equal(normalizeGiverName("  O’Connor   Test "), "o'connor test");
assert.equal(giverNameRank("First Last", "Last First"), 1);
// Shared first/last names, despite different middle names, must remain ambiguous.
const sameEnds = buildGiverIdentities([{ id: "same-a", name: "Sample Offering Giver" }, { id: "same-b", name: "Sample Building Giver" }], []);
const ambiguousEnds = previewGiverMatches([receipt("Sample Offering Giver", "111111")], sameEnds, []);
assert.equal(ambiguousEnds.matches[0].status, "review");
assert.equal(ambiguousEnds.matches[0].suggestions.length, 2);
assert.deepEqual(nearbyNoticeDays("2027-01-01"), ["2026-12-31", "2027-01-01", "2027-01-02"]);
assert.equal(searchGiverIdentities(identities, "amelia@example.test").options[0].id, "member:a");
assert.equal(searchGiverIdentities(identities, "(303) 555-1234").options[0].id, "member:a");
assert.equal(searchGiverIdentities(identities, "Jordan").options.length, 2);
assert.equal(searchGiverIdentities(identities, "Maria").options[0].id, "member:d");
assert.equal(searchGiverIdentities(identities, "Guest Sample").options.length, 1);
assert.deepEqual(searchGiverIdentities(identities, "Anonymous").options, []);
for (const bad of ["", "a", "ab", "   ", "***", "a\nname", "x".repeat(81), null, 123]) assert.equal(validGiverSearch(bad), false);
const many = buildGiverIdentities(Array.from({ length: 20 }, (_, i) => ({ id: String(i), name: "Same Name" })), []);
const crowded = previewGiverMatches([receipt("Same Name", "111111")], many, []);
assert.equal(crowded.matches[0].status, "review");
assert.equal(crowded.matches[0].suggestions.length, 8);
assert.equal(crowded.matches[0].more, true);
assert.equal(searchGiverIdentities(many, "Same").more, true);
// Output contains only masked contact hints, no raw email/phone, donor history, or amounts from ledger.
const serialized = JSON.stringify(preview);
assert.ok(!serialized.includes("amelia@example.test"));
assert.ok(!serialized.includes("3035551234"));
assert.ok(!serialized.includes("Other Name"));
assert.ok(!serialized.includes("amountCents"));
assert.ok(serialized.includes("Phone ending 1234"));
console.log("finance-email-giver-matching.test.ts OK");
