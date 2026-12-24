import assert from "node:assert/strict";
import { MEN_FIELDS, MEN_TARGETS, parsePerformanceValues, validateMenReport, performanceMonth, churchCurrentMonth, annualActual, monthlyActual, targetComparison, reportActionAllowed, type PerformanceReport } from "../src/lib/vision-performance.ts";

assert.equal(performanceMonth("2027-01"), true);
assert.equal(performanceMonth("2027-13"), false);
assert.equal(performanceMonth("2026-12"), false);
assert.equal(churchCurrentMonth(new Date("2027-02-01T02:00:00Z")), "2027-01");
assert.deepEqual(parsePerformanceValues({ prayerMeetings:0, prayerAttendance:0 },MEN_FIELDS),{prayerMeetings:0,prayerAttendance:0});
for (const invalid of [{sundayServices:-1},{sundayServices:1.5},{sundayServices:"2"},{sundayServices:32},{privateName:1},[],null]) assert.equal(parsePerformanceValues(invalid,MEN_FIELDS),null);
assert.equal(parsePerformanceValues({fathersDayEvents:2},MEN_FIELDS),null);
assert.equal(parsePerformanceValues({sundayAverage:20},MEN_TARGETS)?.sundayAverage,20);
assert.equal(validateMenReport({prayerMeetings:0,prayerAttendance:2}) !== null,true);
assert.equal(validateMenReport({sundayServices:2}) !== null,true);
assert.equal(validateMenReport({breakfastAttendance:12}) !== null,true);
assert.equal(validateMenReport({sundayServices:4,sundayAttendance:80,prayerMeetings:1,prayerAttendance:9}),null);
assert.equal(monthlyActual({sundayServices:4,sundayAttendance:81},"sundayAverage"),20.25);
assert.equal(monthlyActual({breakfastMeetings:2,breakfastAttendance:31},"breakfastAverage"),15.5);
assert.equal(monthlyActual({sundayServices:0,sundayAttendance:0},"sundayAverage"),null);
assert.equal(monthlyActual({engagedMen:0},"engagedMen"),0);
assert.equal(monthlyActual({},"engagedMen"),null);
const item = (month:string,status:PerformanceReport["status"],values:Record<string,number>):PerformanceReport=>({month,status,values,summary:"Synthetic",blockers:"",nextSteps:"",revision:1});
const reports=[item("2027-01","submitted",{prayerMeetings:2}),item("2027-02","reviewed",{prayerMeetings:0}),item("2027-03","draft",{prayerMeetings:9}),item("2027-04","reviewed",{})];
assert.deepEqual(annualActual(reports,"prayerMeetings"),{actual:2,months:2});
assert.deepEqual(annualActual(reports,"fathersDayEvents"),{actual:null,months:0});
const annual = [
  item("2027-01","submitted",{breakfastMeetings:1,prayerMeetings:1,prayerAttendance:14}),
  item("2027-02","reviewed",{breakfastMeetings:0}),
  item("2027-06","reviewed",{fathersDayEvents:1,fathersDayAttendance:45}),
  item("2027-07","draft",{fathersDayEvents:1,fathersDayAttendance:100}),
];
assert.deepEqual(annualActual(annual,"breakfastMeetings"),{actual:1,months:2});
assert.deepEqual(annualActual(annual,"fathersDayEvents"),{actual:1,months:1});
assert.deepEqual(annualActual(annual,"fathersDayAttendance"),{actual:45,months:1});
assert.equal(monthlyActual(annual[0].values,"prayerAverage"),14);
assert.equal(monthlyActual(annual[1].values,"breakfastAverage"),null);
assert.equal(targetComparison(null,3),"Not reported");
assert.equal(targetComparison(0,3),"Below target");
assert.equal(targetComparison(5,3),"Target reached");
assert.equal(targetComparison(5,undefined),"Target not set");
assert.equal(reportActionAllowed(null,"submit",false),true);
assert.equal(reportActionAllowed("draft","save-draft",false),true);
assert.equal(reportActionAllowed("submitted","save-draft",false),false);
assert.equal(reportActionAllowed("submitted","review",false),false);
assert.equal(reportActionAllowed("submitted","review",true),true);
assert.equal(reportActionAllowed("submitted","return",true),true);
assert.equal(reportActionAllowed("reviewed","return",true),false);
assert.equal(reportActionAllowed("draft","submit",true),false);
console.log("Ministry performance numeric validation, missing-result semantics, annual aggregation, timezone, and report state policy passed");
