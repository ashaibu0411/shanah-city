import assert from "node:assert/strict";
import { buildDonorDirectory, donorDirectoryKey, filterDonorDirectory } from "../src/lib/finance-team/donor-directory";
import { buildDonorStatement, statementEligibleRows, statementRange } from "../src/lib/finance-team/statements";

const gifts = [
  { id: "a1", donorName: "Ada Mensah", userId: "member-ada", amountCents: 50000, status: "verified", givenOn: "2026-12-06" },
  { id: "a2", donorName: "Ada Mensah", userId: "member-ada", amountCents: 1000, status: "verified", givenOn: "2026-12-05" },
  { id: "guest", donorName: "Ada Mensah", donorEmail: "guest-ada@example.com", amountCents: 4000, status: "verified", givenOn: "2026-12-02" },
  { id: "ruth-1", donorName: "Ruth Boateng", amountCents: 20000, status: "verified", givenOn: "2026-12-03" },
  { id: "ruth-2", donorName: "Ruth Boateng", amountCents: 2500, status: "verified", givenOn: "2026-10-01" },
  { id: "anon", donorName: "Anonymous", amountCents: 30000, status: "verified", givenOn: "2026-12-06" },
  { id: "pending", donorName: "Jordan Cole", userId: "member-jordan", amountCents: 9000, status: "pending", givenOn: "2026-12-01" },
  { id: "refunded", donorName: "Jordan Cole", userId: "member-jordan", amountCents: 0, status: "reversed", givenOn: "2026-11-01" },
];

const directory = buildDonorDirectory(gifts, "2026");
const ada = directory.filter((row) => row.donorName === "Ada Mensah");
assert.equal(ada.length, 2, "a guest with the same name stays a separate donor");
assert.equal(ada.find((row) => row.userId === "member-ada")?.contributionCount, 2);
assert.equal(ada.find((row) => row.userId === "member-ada")?.annualCents, 51000);
assert.equal(directory.filter((row) => row.donorName === "Ruth Boateng").length, 2, "matching names without a shared id are not merged");
assert.equal(donorDirectoryKey(gifts[3]), "external:ruth-1");
assert.equal(donorDirectoryKey(gifts[4]), "external:ruth-2");
assert.equal(directory.some((row) => row.donorName === "Anonymous"), false);
const jordan = directory.find((row) => row.userId === "member-jordan");
assert.equal(jordan?.contributionCount, 0, "pending and reversed gifts are not giving credit");
assert.equal(filterDonorDirectory(directory, "a").some((row) => row.donorName.startsWith("Ada")), true);
assert.equal(filterDonorDirectory(directory, "guest-ada").length, 1);

const month = statementRange("month", "2026-12-10");
assert.deepEqual(month, { start: "2026-12-01", end: "2026-12-31" });
const quarter = statementRange("quarter", "2026-12-10");
assert.deepEqual(quarter, { start: "2026-10-01", end: "2026-12-31" });
assert.equal(statementRange("lifetime", "2026-12-10").start, "2000-01-01");

const eligible = statementEligibleRows([
  { id: "ok", status: "verified", reference: "ch_1", amountCents: 1000 },
  { id: "dup", status: "verified", reference: "ch_1", amountCents: 1000 },
  { id: "test", status: "verified", reference: "ch_2", amountCents: 100, test: true },
  { id: "wait", status: "pending", reference: "ch_3", amountCents: 100 },
  { id: "zero", status: "verified", reference: "ch_4", amountCents: 0 },
]);
assert.deepEqual(eligible.map((row) => row.id), ["ok"]);

const statement = buildDonorStatement({
  donorName: "Ada Mensah",
  start: "2026-01-01",
  end: "2026-12-31",
  lines: [
    { givenOn: "2026-12-06", fundKey: "tithe", method: "check", amountCents: 25000 },
    { givenOn: "2026-12-06", fundKey: "offering", method: "check", amountCents: 10000 },
  ],
  refunds: [{ givenOn: "2026-11-02", amountCents: 500, reason: "Refund" }],
});
assert.equal(statement.totalCents, 35000);
assert.equal(statement.funds.length, 2);
assert.equal(statement.refunds[0]?.amountCents, 500);
assert.match(statement.language, /380 S Potomac Street/);
assert.doesNotMatch(statement.language, /EIN/);

console.log("finance-statements.test.ts OK");
