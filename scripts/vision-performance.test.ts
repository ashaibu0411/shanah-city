import assert from "node:assert/strict";
import { CARES_GROUP_ID, isPrivateCaresGroup } from "../src/lib/cares-workspace.ts";
import { CHURCH_MINISTRY_GROUPS, getSignupMinistryGroups } from "../src/lib/church-groups.ts";
const team = {id:CARES_GROUP_ID,category:"ministry",visibility:"private",requiresApproval:true,signupVisible:false,isSystem:true};
assert.equal(isPrivateCaresGroup(team),true);
const caresSeeds = CHURCH_MINISTRY_GROUPS.filter(group => group.id === CARES_GROUP_ID);
assert.equal(caresSeeds.length,1);
assert.equal(isPrivateCaresGroup(caresSeeds[0]),true);
assert.equal(getSignupMinistryGroups().some(group=>group.id===CARES_GROUP_ID),false);
assert.equal(isPrivateCaresGroup({...team,visibility:"public"}),false);
assert.equal(isPrivateCaresGroup({...team,signupVisible:true}),false);
assert.equal(isPrivateCaresGroup({...team,requiresApproval:false}),false);
assert.equal(isPrivateCaresGroup({...team,category:"other"}),false);
assert.equal(isPrivateCaresGroup({...team,isSystem:false}),false);
assert.equal(isPrivateCaresGroup({...team,id:"group-duplicate"}),false);

import { MEN_FIELDS, MEN_TARGETS, PERFORMANCE_CATALOGS, performanceCatalog, performancePath, requestedPerformanceMinistry, validateCatalogReport, parsePerformanceValues, validateMenReport, performanceMonth, churchCurrentMonth, annualActual, monthlyActual, targetComparison, reportActionAllowed, type PerformanceReport } from "../src/lib/vision-performance.ts";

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

assert.equal(PERFORMANCE_CATALOGS.length,10);
assert.equal(new Set(PERFORMANCE_CATALOGS.map(c=>c.groupId)).size,10);
assert.equal(new Set(PERFORMANCE_CATALOGS.map(c=>c.key)).size,10);
assert.equal(performanceCatalog("prayer"),undefined);
assert.equal(performanceCatalog("ushering"),undefined);
assert.equal(performanceCatalog("__proto__"),undefined);
assert.equal(performanceCatalog(["kids"]),undefined);
assert.equal(performancePath("men"),"/leadership/vision/performance");
assert.equal(performancePath("teens",true),"/api/vision/performance?ministry=teens");
assert.equal(requestedPerformanceMinistry(new URLSearchParams()),"men");
assert.equal(requestedPerformanceMinistry(new URLSearchParams("ministry=kids&ministry=teens")),null);
for(const catalog of PERFORMANCE_CATALOGS) {
  const fields = new Set(catalog.fields.map(f=>f.key));
  assert.equal(fields.size,catalog.fields.length,catalog.key);
  assert.equal(new Set(catalog.targets.map(t=>t.key)).size,catalog.targets.length,catalog.key);
  assert.equal(parsePerformanceValues({unknownField:1},catalog.fields),null);
  assert.deepEqual(parsePerformanceValues({},catalog.fields),{});
  for(const metric of catalog.targets) {
    assert.ok(fields.has(metric.key)||catalog.ratios.some(r=>r.key===metric.key),catalog.key+":"+metric.key);
    if(metric.period==="annual") assert.ok(fields.has(metric.key));
    if(metric.suggestion!==null) assert.ok(metric.suggestion>0&&metric.suggestion<=metric.max);
  }
  for(const [denominator,numerator] of catalog.pairs) {
    assert.ok(fields.has(denominator)&&fields.has(numerator));
    assert.ok(validateCatalogReport(catalog,{[denominator]:1}));
    assert.ok(validateCatalogReport(catalog,{[denominator]:0,[numerator]:1}));
  }
  for(const ratio of catalog.ratios) {
    assert.equal(monthlyActual({[ratio.denominator]:4,[ratio.numerator]:3},ratio.key,catalog),.75*(ratio.multiplier??1));
    assert.equal(monthlyActual({[ratio.denominator]:0,[ratio.numerator]:0},ratio.key,catalog),null);
    assert.equal(monthlyActual({},ratio.key,catalog),null);
  }
}
assert.equal(parsePerformanceValues({childAttendances:2},performanceCatalog("teens")!.fields),null);
assert.equal(parsePerformanceValues({teenAttendances:2},performanceCatalog("kids")!.fields),null);
assert.ok(validateCatalogReport(performanceCatalog("follow-up")!,{eligibleGuests:2,timelyFollowUps:3}));
assert.equal(validateCatalogReport(performanceCatalog("follow-up")!,{eligibleGuests:2,timelyFollowUps:1}),null);
assert.ok(validateCatalogReport(performanceCatalog("frontliners")!,{slotsScheduled:5,slotsCovered:4,slotsOnTime:5}));
assert.equal(validateCatalogReport(performanceCatalog("frontliners")!,{slotsScheduled:5,slotsCovered:4,slotsOnTime:3}),null);
assert.ok(validateCatalogReport(performanceCatalog("kids")!,{classSessionsPlanned:4,classSessionsReady:5}));
assert.equal(monthlyActual({classSessionsPlanned:4,classSessionsReady:3},"classReadiness",performanceCatalog("kids")!),75);
const cares = performanceCatalog("cares")!;
assert.equal(cares.aggregateOnly,true);
assert.equal(validateCatalogReport(cares,{outreachProjects:1,compassionDays:1,compassionHouseholds:30}),null);
assert.ok(validateCatalogReport(cares,{outreachProjects:1,compassionDays:1,compassionHouseholds:20,familyFunDays:1,familyFunAttendance:20}));
assert.ok(validateCatalogReport(cares,{outreachProjects:0,schoolBlessings:1,schoolChildrenServed:50}));
assert.equal(parsePerformanceValues({beneficiaryName:1},cares.fields),null);
assert.ok(cares.targets.filter(t=>t.period==="annual").every(t=>!["householdsServed","peopleServed","activeVolunteers","partnerCollaborations"].includes(t.key)));
console.log("Ten independent ministry catalogs, ratios, bounds, scope and canonical keys passed");
