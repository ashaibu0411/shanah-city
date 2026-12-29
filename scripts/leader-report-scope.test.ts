import assert from "node:assert/strict";
import { isReportableMinistryGroup, isCovenantOrZncfReportGroup, isOfficialReportMonth, officialReportDefaultMonth, officialReportingHasBegun, dueOfficialReportMonth, isEditableOfficialReportMonth, assertEditableOfficialReportMonth } from "../src/lib/ministry-report-types";

for (const [id,name] of [
  ["group-covenant-partners","Renamed covenant group"],
  ["group-team-zncf","Renamed ZNCF team"],
  ["synthetic-legacy-covenant"," Covenant  Partners "],
  ["synthetic-legacy-zncf","ZNCF"],
  ["synthetic-legacy-zncf-team","Team ZNCF"],
]) {
  assert.equal(isCovenantOrZncfReportGroup({id,name}),true);
  assert.equal(isReportableMinistryGroup({id,name,category:"ministry"}),false);
}
for (const [id,name] of [["group-men-legacy","Men of Legacy"],["group-teens","Shanah Teens"],["group-kids","Shanah Kids"],["synthetic-distinct","Covenant Partners Outreach"]]) {
  assert.equal(isCovenantOrZncfReportGroup({id,name}),false);
  assert.equal(isReportableMinistryGroup({id,name,category:"ministry"}),true);
}
for (const id of ["group-prayer","group-frontliners","group-finance","group-shanah-cares"]) assert.equal(isReportableMinistryGroup({id,name:id,category:"ministry"}),false);
console.log("Leader reporting exclusions and unaffected ministries passed");

const at = (day: string) => new Date(day);
assert.equal(isOfficialReportMonth("2026-12"), false);
assert.equal(isOfficialReportMonth("2027-00"), false);
assert.equal(isOfficialReportMonth("2027-13"), false);
assert.equal(isOfficialReportMonth("2027-01"), true);
assert.equal(isOfficialReportMonth("2028-01"), true);
assert.equal(officialReportDefaultMonth(at("2026-12-23T19:00:00Z")), "2027-01");
assert.equal(officialReportDefaultMonth(at("2027-01-20T19:00:00Z")), "2027-01");
assert.equal(officialReportDefaultMonth(at("2027-03-01T19:00:00Z")), "2027-02");
assert.equal(dueOfficialReportMonth(at("2027-01-31T06:59:59Z")), null);
assert.equal(officialReportingHasBegun(at("2027-01-31T06:59:59Z")), false);
assert.equal(officialReportingHasBegun(at("2027-01-31T07:00:00Z")), true);
assert.equal(dueOfficialReportMonth(at("2027-01-31T07:00:00Z")), "2027-01");
assert.equal(dueOfficialReportMonth(at("2027-02-01T19:00:00Z")), "2027-01");
assert.equal(dueOfficialReportMonth(at("2027-03-01T19:00:00Z")), "2027-02");
assert.equal(isEditableOfficialReportMonth("2027-01", at("2026-12-31T19:00:00Z")), false);
assert.equal(isEditableOfficialReportMonth("2027-01", at("2027-01-01T07:00:00Z")), true);
assert.throws(() => assertEditableOfficialReportMonth("2026-11", at("2027-01-31T19:00:00Z")), /archived/);
assert.throws(() => assertEditableOfficialReportMonth("2027-02", at("2027-01-31T19:00:00Z")), /not started/);
console.log("Official reporting start, archived periods and Denver deadline passed");
