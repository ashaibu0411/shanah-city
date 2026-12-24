import assert from "node:assert/strict";
import { isReportableMinistryGroup, isCovenantOrZncfReportGroup } from "../src/lib/ministry-report-types";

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
for (const id of ["group-prayer","group-frontliners","group-finance"]) assert.equal(isReportableMinistryGroup({id,name:id,category:"ministry"}),false);
console.log("Leader reporting exclusions and unaffected ministries passed");
