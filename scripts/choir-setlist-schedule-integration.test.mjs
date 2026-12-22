import assert from "node:assert/strict";
import { createRequire, register } from "node:module";
import { readFileSync } from "node:fs";

// Only synthetic fixture data and in-memory stores. No real auth, database, chat,
// push providers, or production secrets are loaded by this integration test.
const groupId = "group-choir";
process.env.WORSHIP_GROUP_ID = groupId;
delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
delete process.env.VAPID_PRIVATE_KEY;
delete process.env.VAPID_SUBJECT;
const date = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const members = ["qa-alex", "qa-same-name", "qa-disabled", "qa-no-device", "qa-leader"];
const users = [...members, "qa-outsider"].map(id => ({
  id, name: "Synthetic Same Name", notificationPrefs: { pushEnabled: id !== "qa-disabled" },
}));
const person = id => users.find(u => u.id === id);
const assignment = (userId, ready = false) => ({ userId, name: "Synthetic Same Name", role: "singer", partRole: "alto", ready });
const plan = (serviceDate, serviceTime, status, title, team) => ({
  serviceDate, serviceTime, status, title, team, songs: [{ id: title, title: title + " song", segment: "worship" }],
});
const old = plan(date(-170), "10:00", "published", "Historical", [assignment("qa-alex")]);
const current = plan(date(10), "10:00", "published", "First service", [assignment("qa-alex", true), assignment("qa-alex", true), assignment("qa-disabled"), assignment("qa-outsider")]);
const second = plan(date(10), "19:00", "published", "Second service", [assignment("qa-alex")]);
const future = plan(date(70), "10:00", "published", "Future", [assignment("qa-same-name")]);
const draft = plan(date(12), "10:00", "draft", "Private draft", [assignment("qa-alex")]);
current.songs[0].leaderName = "Synthetic Song Leader";
second.songs[0].leaderUserId = "qa-alex";
draft.songs[0].leaderName = "PRIVATE DRAFT LEADER";
const plans = [old, current, second, future, draft];
const group = { id: groupId, name: "Synthetic choir", memberIds: [...members, "qa-alex"], adminIds: ["qa-leader"] };
const fixture = { group, users, plans, calls: [], inbox: [], chat: [], listQueries: [], date: date(10), pendingDate: date(90) };
fixture.schedules = [
  {id:"january", groupId, serviceDate:fixture.pendingDate, serviceTime:"10:00", assignments:[{personName:"Synthetic Praise Leader",role:"praise"}, {personName:"Synthetic Worship Leader",role:"worship"}, {personName:"Synthetic Praise Leader",role:"praise"}], notes:"PRIVATE ATTIRE NOTE"},
  {id:"published", groupId, serviceDate:fixture.date, serviceTime:"10:00", assignments:[{personName:"Synthetic Ministration Leader",role:"ministration-song"}]},
];
globalThis.__choirScheduleFixture = fixture;
const f = "globalThis.__choirScheduleFixture";
const empty = "export const unused = null;";
const stub = {
  "choir-service-schedule-server": `export const listGroupServiceSchedules = async groupId => ${f}.schedules.filter(row => row.groupId === groupId);`,
  "admin-access-server": "export const canManageAsAdmin = async () => false;",
  "group-server": `export const getGroups = async () => [${f}.group]; export const getGroupDetail = async (groupId, id) => groupId === ${f}.group.id ? {...${f}.group, isMember: ${f}.group.memberIds.includes(id)} : null;`,
  "ministry-readiness-server": "export const isMemberTrainingRequired = async () => false;",
  "group-permissions-server": "export const canManageGroupEvents = async () => false;",
  "group-admin-utils": "export const isGroupLeaderOrAssistant = (_group, id) => id === 'qa-leader';",
  "event-server": `export const getEvents = async () => [{id:'manual',title:'Manual service',time:'10:00 AM',location:'Fixture',startsOn:${f}.date},{id:'group-schedule-group-choir-january',title:'Scheduled future service',time:'10:00 AM',location:'Fixture',startsOn:${f}.pendingDate},{id:'group-schedule-group-choir-published',title:'Published service duplicate',time:'10:00 AM',location:'Fixture',startsOn:${f}.date}];`,
  "member-server": `export const getUnavailabilityRequests = async () => [{id:'away',group:'choir',status:'approved',personName:'Fixture Traveler',startDate:${f}.date,endDate:${f}.date,reason:'Travel'}];`,
  "site": "export const site = {heroChurchName:'Fixture church'};",
  "worship-server": `export const listWorshipPlans = async (q={}) => { ${f}.listQueries.push(q); return ${f}.plans.filter(p => (!q.since || p.serviceDate >= q.since) && (!q.status || p.status === q.status)); };`,
  "stores/choir-setlist-favorites-json": "export const getChoirSetlistFavoriteIds = async () => [];",
  "auth-server": `export const getUsers = async () => ${f}.users; export const getUserById = async id => ${f}.users.find(u=>u.id===id);`,
  "avatar-server": "export const getMemberAvatarApiUrl = () => null;",
  "choir-preparation-availability-sync": "export const markPreparationAvailabilityForEvent = async () => {throw Error('Unexpected write');};",
  "stores/choir-availability-json": `export const listChoirScheduleChangeRequestsJson = async () => []; export const getChoirAvailabilityDeadlinesJson = async () => []; export const getChoirAvailabilityGuidelinesJson = async () => null; export const getChoirAvailabilityResponseJson = async () => null; export const getChoirAvailabilityPreferencesJson = async () => null; export const listChoirAvailabilityResponsesForGroupJson = async () => []; export const listChoirAvailabilityResponsesForMemberJson = async () => []; export const createChoirScheduleChangeRequestJson = async () => {throw Error('Unexpected write');}; export const saveChoirAvailabilityGuidelinesJson = createChoirScheduleChangeRequestJson; export const saveChoirAvailabilityPreferencesJson = createChoirScheduleChangeRequestJson; export const updateChoirScheduleChangeRequestJson = createChoirScheduleChangeRequestJson; export const upsertChoirAvailabilityResponseJson = createChoirScheduleChangeRequestJson;`,
  "group-chat-server": `export const sendGroupChatMessage = async message => { ${f}.chat.push(message); return message; };`,
  "worship-song-library-server": "export const listWorshipLibrarySongs = async () => [];",
  "db": "export const prisma = new Proxy({}, {get(){throw Error('Unexpected database access');}});",
  "use-database": "export const useDatabase = () => false;",
  "push-inbox-server": `export const recordPushInboxItem = async (id,payload) => { ${f}.inbox.push({id,...payload}); };`,
  "stores/push-db": empty,
  "stores/push-json": `export const getNativePushTokens = async () => ${f}.users.filter(u=>u.id!=='qa-no-device').map(u=>({userId:u.id,token:'fixture-'+u.id,platform:'ios'})); export const getPushSubscriptions = async () => []; export const removeNativePushToken = async () => {throw Error('Unexpected token write');}; export const removePushSubscription = removeNativePushToken;`,
  "native-push-server": `export const isNativePushConfigured = () => true; export const sendNativePush = async (device,payload) => { ${f}.calls.push({id:device.userId,...payload}); }; export const shouldDropNativeToken = () => false;`,
  "notification-server": "export const getAppNotifications = async () => ({total:0});",
  "meeting-catalog": "export const isTrackedJoinMeeting = () => false; export const isAutomatedReminderMeeting = () => false; export const MANUAL_PUSH_MEETING_GROUP_IDS = [];",
  "push-branding": "export const withPushBranding = payload => payload;",
  "media-clips-utils": "export const mediaClipPageHref = () => '/fixture';",
  "prayer-schedule-types": "export const SCHEDULE_SLOT_META = {};",
  "push-device-selection": "export const selectCurrentDeviceRegistrations = rows => rows;",
};
const real = new Set(["choir-calendar-server","choir-calendar-url","choir-setlist-server","choir-notify-server","choir-availability-server","choir-team-server","worship-access-server","push-server","push-delivery-utils","worship-types","worship-plan-links","worship-display-title","worship-youtube-timestamp-utils","share-urls","church-groups","media-group","choir-group-constants","choir-calendar-links","choir-calendar-utils","choir-time-away-calendar","choir-availability-links","choir-availability-types","choir-service-schedule-types","group-service-schedule-config","unavailability-dates","denver-time"]);
const root = new URL("../src/lib/", import.meta.url);
const loader = `import {readFile} from "node:fs/promises";\nimport {pathToFileURL} from "node:url";\nlet stub, real, root, compiler;\nexport async function initialize(data) { ({stub, real, root} = data); if (data.compilerPath) { const mod = await import(pathToFileURL(data.compilerPath).href); compiler = mod.default ?? mod; } }\nexport async function load(url, context, next) {\n  if (compiler && url.startsWith(root) && url.endsWith(".ts")) {\n    const source = await readFile(new URL(url), "utf8");\n    return {format:"module", source:compiler.transpileModule(source,{compilerOptions:{module:compiler.ModuleKind.ESNext,target:compiler.ScriptTarget.ES2022}}).outputText, shortCircuit:true};\n  }\n  return next(url,context);\n}\nconst dataModule = source => ({url:"data:text/javascript,"+encodeURIComponent(source),shortCircuit:true});\nexport async function resolve(specifier, context, next) {
  if (specifier === "web-push") return dataModule("export default {setVapidDetails(){throw Error('No web provider in fixture')},sendNotification(){throw Error('Unexpected web push')}};");
  if (specifier.startsWith("@/lib/")) {
    const key = specifier.slice(6);
    if (Object.hasOwn(stub,key)) return dataModule(stub[key]);
    if (real.has(key)) return {url:new URL(key+".ts",root).href,shortCircuit:true};
    throw Error("Unexpected fixture dependency: "+specifier);
  }
  return next(specifier,context);
}`;
let compilerPath;
try { compilerPath = createRequire(import.meta.url).resolve("typescript"); } catch (error) { if (Number(process.versions.node.split(".")[0]) < 24) throw error; }
register("data:text/javascript," + encodeURIComponent(loader), { parentURL: import.meta.url, data: {stub, real, root:root.href, compilerPath} });
try {
  const {buildChoirCalendarPagePayload} = await import("../src/lib/choir-calendar-server.ts");
  const {buildChoirSetlistPagePayload} = await import("../src/lib/choir-setlist-server.ts");
  const {buildChoirMySchedulePayload} = await import("../src/lib/choir-availability-server.ts");
  const {notifyChoirWorshipPlanPublished} = await import("../src/lib/choir-notify-server.ts");
  const {filterChoirCalendarEvents,choirEventsForMonth,choirScheduleSetlistMonths} = await import("../src/lib/choir-calendar-url.ts");
  const calendar = await buildChoirCalendarPagePayload(person("qa-alex"),groupId,{includeHistory:true});
  const published = filterChoirCalendarEvents(calendar.events,"setlists");
  assert.equal(published.length,4);
  const scheduleWithFutureSlots = choirScheduleSetlistMonths(calendar.events, current.serviceDate.slice(0,7), date(0)).months.flatMap(m=>m.events);
  assert.equal(scheduleWithFutureSlots.length,5);
  const pending = scheduleWithFutureSlots.find(e=>e.sourceId==="group-schedule-group-choir-january");
  assert.ok(pending && pending.category==="service" && pending.sourceType==="group-event");
  assert.equal(pending.songTitles,undefined);
  assert.equal(pending.songLeaderNames,undefined);
  assert.deepEqual(pending.serviceLeaders,[{name:"Synthetic Praise Leader",role:"Praise"},{name:"Synthetic Worship Leader",role:"Worship"}]);
  assert.ok(!JSON.stringify(pending.serviceLeaders).includes("PRIVATE ATTIRE NOTE"));
  assert.ok(!JSON.stringify(calendar.events).includes("PRIVATE DRAFT LEADER"));
  assert.ok(!scheduleWithFutureSlots.some(e=>e.sourceId==="group-schedule-group-choir-published"));

  assert.ok(fixture.listQueries.some(q=>q.status==="published"&&!q.since));
  assert.deepEqual(published.find(e=>e.dateKey===current.serviceDate&&e.serviceTime==="10:00").songTitles,["First service song"]);
  assert.deepEqual(published.find(e=>e.dateKey===current.serviceDate&&e.serviceTime==="10:00").songLeaderNames,["Synthetic Song Leader"]);
  assert.deepEqual(published.find(e=>e.dateKey===current.serviceDate&&e.serviceTime==="10:00").serviceLeaders,[{name:"Synthetic Ministration Leader",role:"Ministration song"}]);
  assert.deepEqual(published.find(e=>e.dateKey===current.serviceDate&&e.serviceTime==="19:00").songLeaderNames,["Synthetic Same Name"]);
  assert.deepEqual(published.find(e=>e.dateKey===current.serviceDate&&e.serviceTime==="19:00").serviceLeaders,[]);
  assert.equal(published.find(e=>e.dateKey===old.serviceDate).songTitles[0],"Historical song");
  for (const p of [old,current,second,future]) {
    const [year,month] = p.serviceDate.split("-").map(Number);
    assert.ok(choirEventsForMonth(published,year,month-1).some(e=>e.dateKey===p.serviceDate&&e.serviceTime===p.serviceTime));
  }
  assert.equal(filterChoirCalendarEvents(calendar.events,"time-away").length,1);
  assert.equal(filterChoirCalendarEvents(calendar.events,"mine").length,3);
  assert.equal(published.find(e=>e.dateKey===future.serviceDate).personalRoleLabel,null);
  assert.ok(published.every(e=>!e.songTitles.includes("Private draft song")));
  assert.equal(await buildChoirCalendarPagePayload(person("qa-outsider"),groupId,{includeHistory:true}),null);
  const setlists = await buildChoirSetlistPagePayload(person("qa-alex"),groupId);
  assert.equal(setlists.services.length,4);
  assert.ok(setlists.services.every(e=>e.status==="published"));
  assert.equal(await buildChoirSetlistPagePayload(person("qa-outsider"),groupId),null);
  const unassigned = await buildChoirMySchedulePayload(person("qa-no-device"),groupId);
  assert.equal(unassigned.summary.upcomingCount,0);
  const unassignedCalendar = await buildChoirCalendarPagePayload(person("qa-no-device"),groupId,{includeHistory:true});
  const unassignedMonths = choirScheduleSetlistMonths(unassignedCalendar.events,current.serviceDate.slice(0,7));
  const unassignedSetlists = unassignedMonths.months.flatMap(month=>month.events);
  assert.equal(unassignedSetlists.length,4);
  assert.ok(unassignedSetlists.every(e=>!e.personalRoleLabel && e.sourceType==="worship-plan" && e.category==="service"));
  assert.deepEqual(unassignedSetlists.filter(e=>e.dateKey===current.serviceDate).map(e=>e.serviceTime),["10:00","19:00"]);
  const schedule = await buildChoirMySchedulePayload(person("qa-alex"),groupId);
  assert.deepEqual(schedule.summary,{upcomingCount:2,confirmedCount:1,awaitingConfirmationCount:1});
  assert.deepEqual(schedule.assignments.map(e=>[e.serviceTime,e.status]),[["10:00","confirmed"],["19:00","assigned"]]);
  assert.ok(schedule.assignments.every(e=>e.roleLabel.includes("Alto")));
  const sameName = await buildChoirMySchedulePayload(person("qa-same-name"),groupId);
  assert.equal(sameName.assignments.length,1);
  assert.equal(sameName.assignments[0].serviceDate,future.serviceDate);
  assert.equal(await buildChoirMySchedulePayload(person("qa-outsider"),groupId),null);
  // Ensure the UI link preserves both date and time; two services share a date.
  assert.match(readFileSync(new URL("../src/components/groups/choir/calendar/ChoirWorshipCalendarPage.tsx",import.meta.url),"utf8"), /setlists\?date=\$\{encodeURIComponent\(event\.serviceDate\)\}&time=\$\{encodeURIComponent\(event\.serviceTime\)\}/);
  const result = await notifyChoirWorshipPlanPublished(current,person("qa-leader"));
  assert.equal(fixture.chat.length,1);
  assert.equal(result.push.skippedPrefUsers,1);
  assert.equal(result.push.skippedNoDeviceUsers,1);
  assert.equal(result.push.nativeSent,3);
  assert.equal(result.push.deliveredUsers,3);
  assert.deepEqual(fixture.calls.map(c=>c.id).sort(),["qa-alex","qa-leader","qa-same-name"]);
  assert.equal(fixture.calls.find(c=>c.id==="qa-alex").url,"/groups/group-choir/my-schedule");
  const allOthers = fixture.calls.filter(c=>c.id!=="qa-alex");
  for (const c of allOthers) {
    const url = new URL(c.url,"https://fixture.invalid");
    assert.equal(url.pathname,"/worship/service");
    assert.equal(url.searchParams.get("date"),current.serviceDate);
    assert.equal(url.searchParams.get("time"),current.serviceTime);
  }
  assert.deepEqual(fixture.inbox.map(c=>[c.id,c.url]),fixture.calls.map(c=>[c.id,c.url]));
  console.log("Choir synthetic server projection, own schedule, preference-aware native dispatch and inbox fixture passed (no real provider).");
} finally {
  delete globalThis.__choirScheduleFixture;
}
