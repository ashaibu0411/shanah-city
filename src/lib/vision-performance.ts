/** A code-defined catalog of ministry measures. No database rows or targets are
 * seeded; the pastor chooses targets explicitly. To onboard another ministry,
 * add its approved catalog, not a generic score or another department's data. */
import { CARES_GROUP_ID } from "./cares-workspace";

export const PERFORMANCE_YEAR = 2027;
export const MEN_GROUP = "group-men-legacy";
export const MEN_FIELDS = [
  { key: "prayerMeetings", label: "Men's prayer meetings held", description: "Count meetings actually held this month.", max: 31 },
  { key: "prayerAttendance", label: "Prayer meeting attendance", description: "Total attendance across those meetings (repeat attendance counts each time).", max: 100000 },
  { key: "breakfastMeetings", label: "Men's breakfasts held", description: "Count breakfasts actually held this month.", max: 31 },
  { key: "breakfastAttendance", label: "Breakfast attendance", description: "Total attendance across those breakfasts.", max: 100000 },
  { key: "sundayServices", label: "Sunday services counted", description: "Number of Sunday services included in the attendance count.", max: 31 },
  { key: "sundayAttendance", label: "Men's Sunday attendance", description: "Sum of men's attendances across the counted services; not unique men.", max: 100000 },
  { key: "fathersDayEvents", label: "Father's Day celebration weekends held", description: "Record 1 when the annual celebration weekend actually takes place.", max: 1 },
  { key: "fathersDayAttendance", label: "Father’s Day celebration attendance", description: "Total attendance across the celebration weekend; use the same counting method each year.", max: 100000 },
  { key: "engagedMen", label: "Men engaged this month", description: "Distinct men participating in a ministry activity; do not total across months.", max: 100000 },
  { key: "followUps", label: "Member follow-ups completed", description: "Count completed follow-up contacts; do not enter names.", max: 100000 },
] as const;

export const MEN_TARGETS = [
  { key: "prayerMeetings", label: "Prayer meetings", period: "annual", suggestion: 12, max: 366 },
  { key: "breakfastMeetings", label: "Breakfast gatherings", period: "annual", suggestion: 6, max: 366 },
  { key: "fathersDayEvents", label: "Father's Day celebration weekend", period: "annual", suggestion: 1, max: 1 },
  { key: "fathersDayAttendance", label: "Father’s Day celebration attendance", period: "annual", suggestion: null, max: 100000 },
  { key: "sundayAverage", label: "Average men per Sunday service", period: "monthly", suggestion: null, max: 100000 },
  { key: "prayerAverage", label: "Average attendance per prayer meeting", period: "monthly", suggestion: null, max: 100000 },
  { key: "breakfastAverage", label: "Average attendance per breakfast", period: "monthly", suggestion: null, max: 100000 },
  { key: "engagedMen", label: "Distinct men engaged", period: "monthly", suggestion: null, max: 100000 },
  { key: "followUps", label: "Follow-ups completed", period: "monthly", suggestion: null, max: 100000 },
] as const;


export type PerformanceField = { key: string; label: string; description: string; max: number };
export type PerformanceMetric = { key: string; label: string; period: "annual" | "monthly"; suggestion: number | null; max: number };
type Pair = readonly [string, string];
type Ratio = { key: string; denominator: string; numerator: string; multiplier?: number };
export type PerformanceCatalog = {
  key: string; title: string; groupId: string; workspacePath?: string; description: string;
  aggregateOnly?: boolean;
  fields: readonly PerformanceField[]; targets: readonly PerformanceMetric[];
  pairs: readonly Pair[]; ratios: readonly Ratio[]; atMost?: readonly Pair[];
};
const count = (key: string, label: string, description: string, max = 100000): PerformanceField => ({ key, label, description, max });
const event = (key: string, label: string, max = 31) => count(key, label, "Count only activities actually held during this reporting month.", max);
const attendance = (key: string, label: string) => count(key, label, "Total attendances across the corresponding activities, not unique people.");
const annual = (key: string, label: string, suggestion: number | null = null, max = 366): PerformanceMetric => ({ key, label, period: "annual", suggestion, max });
const monthly = (key: string, label: string, max = 100000): PerformanceMetric => ({ key, label, period: "monthly", suggestion: null, max });

/** These are independent proposed measure catalogs, not pre-populated commitments.
 * Canonical official group IDs and separately assigned, approved Vision plans remain the gates.
 * Stable Men of Legacy field keys and numbers are retained verbatim. */
export const PERFORMANCE_CATALOGS: readonly PerformanceCatalog[] = [
  { key: "men", title: "Men of Legacy", groupId: MEN_GROUP,
    description: "Track prayer meetings, breakfasts, Sunday attendance, Father's Day and men's engagement against pastoral targets.",
    fields: MEN_FIELDS, targets: MEN_TARGETS,
    pairs: [["prayerMeetings","prayerAttendance"],["breakfastMeetings","breakfastAttendance"],["sundayServices","sundayAttendance"],["fathersDayEvents","fathersDayAttendance"]],
    ratios: [{key:"sundayAverage", denominator:"sundayServices", numerator:"sundayAttendance"}, {key:"prayerAverage", denominator:"prayerMeetings", numerator:"prayerAttendance"}, {key:"breakfastAverage", denominator:"breakfastMeetings", numerator:"breakfastAttendance"}] },
  { key: "women", title: "Transformed Women", groupId: "group-shanah-ladies",
    description: "Follow discipleship, Bible & Brunch, the annual women's conference, outreach, mentoring and Sunday participation.",
    fields: [event("discipleshipGatherings","Prayer and discipleship touchpoints"),event("brunchGatherings","Bible & Brunch gatherings"),attendance("brunchAttendance","Bible & Brunch attendance"),event("conferenceEvents","Women's conference weekends held",1),attendance("conferenceAttendance","Women's conference attendance"),event("outreachEvents","Community outreach activities"),count("firstTimeWomen","First-time women welcomed","Distinct first-time women welcomed this month; no names."),count("womenMentored","Women engaged in mentoring","Distinct women who participated in mentoring this month."),event("sundayServices","Sunday services counted"),attendance("sundayAttendance","Women's Sunday attendance"),count("followUps","Follow-up contacts completed","Count completed contacts, not private conversations.")],
    targets: [annual("discipleshipGatherings","Prayer and discipleship touchpoints",12),annual("brunchGatherings","Bible & Brunch gatherings",6),annual("conferenceEvents","Women's conference",1,1),annual("outreachEvents","Community outreach activities"),monthly("brunchAverage","Average Bible & Brunch attendance"),monthly("firstTimeWomen","First-time women welcomed"),monthly("womenMentored","Women engaged in mentoring"),monthly("sundayAverage","Average women per Sunday"),monthly("followUps","Follow-up contacts completed")],
    pairs: [["brunchGatherings","brunchAttendance"],["conferenceEvents","conferenceAttendance"],["sundayServices","sundayAttendance"]],
    ratios: [{key:"brunchAverage",denominator:"brunchGatherings",numerator:"brunchAttendance"},{key:"sundayAverage",denominator:"sundayServices",numerator:"sundayAttendance"}] },
  { key: "young-adults", title: "Young Adults", groupId: "group-young-adults",
    description: "Track regular Bible study, prayer, monthly fasting, outreach, Flamed Up, the annual young-adult weekend and mentoring.",
    fields: [event("bibleStudies","Bible studies held"),attendance("bibleStudyAttendance","Bible study attendance"),event("prayerGatherings","Prayer gatherings held"),event("fastingCycles","Completed fasting and prayer cycles"),event("outreachEvents","Outreach activities"),event("flamedUpNights","Flamed Up gatherings"),event("annualWeekend","Major young-adult weekends held",1),attendance("weekendAttendance","Young-adult weekend attendance"),count("newYoungAdults","New young adults welcomed","Distinct first-time participants this month."),count("mentoredYoungAdults","Young adults engaged in mentoring","Distinct young adults mentored this month; no personal details."),event("sundayServices","Sunday services counted"),attendance("sundayAttendance","Young-adult Sunday attendance"),count("followUps","Follow-up contacts completed","Completed contacts only.")],
    targets: [annual("bibleStudies","Bible studies held"),annual("prayerGatherings","Prayer gatherings",12),annual("fastingCycles","Fasting and prayer cycles",12),annual("outreachEvents","Outreach activities",4),annual("flamedUpNights","Flamed Up gatherings"),annual("annualWeekend","Major young-adult weekend",1,1),monthly("studyAverage","Average Bible study attendance"),monthly("newYoungAdults","New young adults welcomed"),monthly("mentoredYoungAdults","Young adults engaged in mentoring"),monthly("sundayAverage","Average young adults per Sunday"),monthly("followUps","Follow-up contacts completed")],
    pairs: [["bibleStudies","bibleStudyAttendance"],["annualWeekend","weekendAttendance"],["sundayServices","sundayAttendance"]],
    ratios: [{key:"studyAverage",denominator:"bibleStudies",numerator:"bibleStudyAttendance"},{key:"sundayAverage",denominator:"sundayServices",numerator:"sundayAttendance"}] },
  { key: "worship", title: "Shanah Worship", groupId: "group-choir", workspacePath: "/worship",
    description: "Measure worship service support, rehearsals, setlist preparation, team coverage, training and Worship at the Well.",
    fields: [event("servicesSupported","Worship services supported",100),count("setlistsReady","Setlists prepared in advance","Of the worship services supported, those with setlists ready by the agreed deadline.",100),event("rehearsals","Rehearsals held",100),attendance("rehearsalAttendance","Rehearsal attendance"),count("slotsScheduled","Worship team slots scheduled","Count assigned service slots, including those left unfilled."),count("slotsCovered","Worship team slots covered","Of the scheduled slots, count those actually covered."),event("trainingCheckpoints","Training or devotional checkpoints"),event("worshipAtWell","Worship at the Well gatherings"),attendance("wellAttendance","Worship at the Well attendance"),count("newVolunteers","New choir or musician participants","Distinct new participants this month; no names.")],
    targets: [annual("trainingCheckpoints","Training or devotional checkpoints",12),annual("worshipAtWell","Worship at the Well gatherings",4),monthly("servicesSupported","Worship services supported",100),monthly("setlistReadiness","Setlist readiness (%)",100),monthly("rehearsals","Rehearsals held",100),monthly("rehearsalAverage","Average rehearsal attendance"),monthly("coverageRate","Worship team coverage (%)",100),monthly("newVolunteers","New choir or musician participants")],
    pairs: [["servicesSupported","setlistsReady"],["rehearsals","rehearsalAttendance"],["slotsScheduled","slotsCovered"],["worshipAtWell","wellAttendance"]],
    ratios: [{key:"setlistReadiness",denominator:"servicesSupported",numerator:"setlistsReady",multiplier:100},{key:"rehearsalAverage",denominator:"rehearsals",numerator:"rehearsalAttendance"},{key:"coverageRate",denominator:"slotsScheduled",numerator:"slotsCovered",multiplier:100}],
    atMost: [["setlistsReady","servicesSupported"],["slotsCovered","slotsScheduled"]] },
  { key: "kids", title: "Shanah Kids", groupId: "group-kids", workspacePath: "/kids-ministry",
    description: "Monitor Sunday classroom support, curriculum readiness, volunteer development, family welcome, VBS and Kids Sunday using aggregate counts only.",
    fields: [event("servicesSupported","Kids ministry services supported",100),count("childAttendances","Children served (aggregate attendances)","Count check-ins across the supported services, not unique children. Never enter names, ages, incidents or family details."),count("classSessionsPlanned","Classroom sessions scheduled","Count scheduled classroom sessions."),count("classSessionsReady","Classroom sessions with lesson and staffing ready","Of scheduled sessions, count those with both lesson and staffing ready."),event("curriculumCheckpoints","Curriculum and volunteer checkpoints"),event("volunteerTrainings","Volunteer trainings held"),event("vbsEvents","Vacation Bible School events held",1),event("kidsSundayEvents","Kids Sunday celebrations held",1),count("newFamilyConnections","New family connections","Aggregate distinct new family connections this month; no identities."),count("familyFollowUps","Family follow-up contacts completed","Count only completed operational contacts; never include safeguarding or family details.")],
    targets: [annual("curriculumCheckpoints","Curriculum and volunteer checkpoints",12),annual("volunteerTrainings","Volunteer trainings held"),annual("vbsEvents","Vacation Bible School",1,1),annual("kidsSundayEvents","Kids Sunday celebration",1,1),monthly("servicesSupported","Kids ministry services supported",100),monthly("averageAttendance","Average children served per service"),monthly("classReadiness","Classroom readiness (%)",100),monthly("newFamilyConnections","New family connections"),monthly("familyFollowUps","Family follow-up contacts completed")],
    pairs: [["servicesSupported","childAttendances"],["classSessionsPlanned","classSessionsReady"]],
    ratios: [{key:"averageAttendance",denominator:"servicesSupported",numerator:"childAttendances"},{key:"classReadiness",denominator:"classSessionsPlanned",numerator:"classSessionsReady",multiplier:100}],
    atMost: [["classSessionsReady","classSessionsPlanned"]] },
  { key: "teens", title: "Shanah Teens", groupId: "group-teens",
    description: "Track teen discipleship, youth gatherings, mentoring, outreach and leader development separately from Shanah Kids.",
    fields: [event("teensSessions","Teen discipleship sessions held"),attendance("teenAttendances","Teen session attendance"),event("prayerGatherings","Teen prayer gatherings"),event("outreachActivities","Teen outreach and service activities"),event("leaderTrainings","Teen leader trainings held"),count("newTeenParticipants","New teen participants","Aggregate distinct new participants this month. Never enter identities, ages or case details."),count("mentoringParticipants","Teen mentoring participation","Aggregate distinct participants in approved mentoring this month; no private details.")],
    targets: [annual("teensSessions","Teen discipleship sessions"),annual("prayerGatherings","Teen prayer gatherings"),annual("outreachActivities","Teen outreach and service activities"),annual("leaderTrainings","Teen leader trainings"),monthly("teenAverage","Average teen session attendance"),monthly("newTeenParticipants","New teen participants"),monthly("mentoringParticipants","Teen mentoring participation")],
    pairs: [["teensSessions","teenAttendances"]], ratios: [{key:"teenAverage",denominator:"teensSessions",numerator:"teenAttendances"}] },
  { key: "power-couples", title: "Power Couples", groupId: "group-shanah-power-couples",
    description: "Monitor prayer, marriage enrichment gatherings, the annual couples retreat and connections; no counseling information is included.",
    fields: [event("prayerGatherings","Couples prayer gatherings"),event("enrichmentGatherings","In-person marriage enrichment gatherings"),attendance("enrichmentAttendance","Enrichment gathering attendance"),event("retreatEvents","Couples retreat held",1),attendance("retreatAttendance","Couples retreat attendance"),count("couplesEngaged","Distinct couples engaged","Count distinct couples participating in ministry this month; no names or counseling details."),count("newCouples","New couples welcomed","Count distinct first-time couples this month."),count("followUps","Follow-up contacts completed","Count connections completed. Never enter counseling cases or private relationship information.")],
    targets: [annual("prayerGatherings","Couples prayer gatherings",12),annual("enrichmentGatherings","In-person marriage enrichment gatherings",3),annual("retreatEvents","Couples retreat",1,1),monthly("enrichmentAverage","Average enrichment gathering attendance"),monthly("couplesEngaged","Distinct couples engaged"),monthly("newCouples","New couples welcomed"),monthly("followUps","Follow-up contacts completed")],
    pairs: [["enrichmentGatherings","enrichmentAttendance"],["retreatEvents","retreatAttendance"]],ratios: [{key:"enrichmentAverage",denominator:"enrichmentGatherings",numerator:"enrichmentAttendance"}] },
  { key: "follow-up", title: "Follow-Up Ministry", groupId: "group-follow-up", workspacePath: "/follow-up/guests",
    description: "Track guest connection, timely consent-respecting follow-up, return visits and next-step connections in aggregate.",
    fields: [count("eligibleGuests","Guest follow-ups due within the month","Count guest follow-ups with permission to contact and a 48-hour deadline in this month. Use this same cohort for the timely count."),count("timelyFollowUps","Follow-ups completed within 48 hours","Of the eligible cohort, count timely completed contacts."),count("completedContacts","Follow-up contacts completed","Count completed contacts in the month, respecting consent; no names or contact details."),count("returningGuests","Returning guests verified","Distinct returning guests in the month; no identities."),count("nextStepConnections","Guests connected to an approved next step","Distinct guests connected to a group, orientation or another approved next step; no pastoral case information.")],
    targets: [monthly("timelyRate","48-hour follow-up completion (%)",100),monthly("completedContacts","Follow-up contacts completed"),monthly("returningGuests","Returning guests verified"),monthly("nextStepConnections","Guests connected to an approved next step")],
    pairs: [["eligibleGuests","timelyFollowUps"]],ratios: [{key:"timelyRate",denominator:"eligibleGuests",numerator:"timelyFollowUps",multiplier:100}],atMost: [["timelyFollowUps","eligibleGuests"]] },
  { key: "frontliners", title: "FrontLiners", groupId: "group-frontliners", workspacePath: "/frontliners",
    description: "Track service team coverage, punctuality, training and readiness without creating a separate Ushering workspace.",
    fields: [event("servicesSupported","Services supported",100),count("slotsScheduled","Team slots scheduled","Count scheduled volunteer service slots, including vacancies."),count("slotsCovered","Team slots actually covered","Of scheduled slots, count those actually covered."),count("slotsOnTime","Covered slots with on-time arrival","Of covered slots, count arrivals meeting the agreed arrival time."),event("discipleshipTrainings","In-person Dream Team discipleship trainings"),attendance("trainingAttendance","Training attendance"),count("newVolunteers","New volunteers onboarded","Distinct volunteers who completed authorized onboarding this month; no names.")],
    targets: [annual("discipleshipTrainings","In-person Dream Team discipleship trainings",3),monthly("servicesSupported","Services supported",100),monthly("coverageRate","Service team coverage (%)",100),monthly("punctualityRate","On-time arrivals (%)",100),monthly("trainingAverage","Average training attendance"),monthly("newVolunteers","New volunteers onboarded")],
    pairs: [["slotsScheduled","slotsCovered"],["slotsCovered","slotsOnTime"],["discipleshipTrainings","trainingAttendance"]],
    ratios: [{key:"coverageRate",denominator:"slotsScheduled",numerator:"slotsCovered",multiplier:100},{key:"punctualityRate",denominator:"slotsCovered",numerator:"slotsOnTime",multiplier:100},{key:"trainingAverage",denominator:"discipleshipTrainings",numerator:"trainingAttendance"}],
    atMost: [["slotsCovered","slotsScheduled"],["slotsOnTime","slotsCovered"]] },
  { key: "cares", title: "Shanah Cares", groupId: CARES_GROUP_ID, aggregateOnly: true,
    description: "Track community outreach and anonymous impact. Four proposed initiatives: March Community Compassion Day, July Family Fun Day, August Back-to-School Blessing and December Christmas of Hope. Dates and targets require pastoral approval; no religious participation is required to receive aid.",
    fields: [
      event("outreachProjects","Community outreach projects completed"),
      event("compassionDays","Community Compassion Day events held",1),
      count("compassionHouseholds","Compassion Day household service count","Households served at the event; no names or addresses."),
      event("familyFunDays","Community Family Fun Day events held",1),
      attendance("familyFunAttendance","Family Fun Day attendance"),
      event("schoolBlessings","Back-to-School Blessing events held",1),
      count("schoolChildrenServed","Back-to-School child service count","Aggregate children receiving supplies; no identities, school records or ages."),
      event("christmasHopeEvents","Christmas of Hope events held",1),
      count("christmasFamiliesServed","Christmas of Hope family service count","Aggregate families served; no personal information."),
      count("householdsServed","Distinct households served this month","Count each household once within the month; never sum into unique annual households."),
      count("peopleServed","Distinct people served this month","Count each person once within the month; leave blank if unknown."),
      count("activeVolunteers","Distinct active volunteers this month","Count distinct volunteers; no names."),
      count("volunteerHours","Whole volunteer hours contributed","Total whole volunteer hours across projects this month."),
      count("partnerCollaborations","Active community partner organizations","Distinct active organization partnerships this month."),
      count("supplyPackages","Supply packages distributed","Count completed packages distributed; use consistent units."),
      count("consentFollowUps","Consent-based follow-up contacts completed","Only completed contacts with permission; no contact details.")
    ],
    targets: [
      annual("outreachProjects","Community outreach projects",4),
      annual("compassionDays","Community Compassion Day",1,1),
      annual("familyFunDays","Community Family Fun Day",1,1),
      annual("schoolBlessings","Back-to-School Blessing",1,1),
      annual("christmasHopeEvents","Christmas of Hope",1,1),
      annual("volunteerHours","Total volunteer hours",null,1200000),
      annual("supplyPackages","Supply packages distributed",null,1200000),
      annual("compassionHouseholds","Compassion Day household service count",null,100000),
      annual("familyFunAttendance","Family Fun Day attendance",null,100000),
      annual("schoolChildrenServed","Back-to-School child service count",null,100000),
      annual("christmasFamiliesServed","Christmas of Hope family service count",null,100000),
      monthly("householdsServed","Distinct households served"),
      monthly("peopleServed","Distinct people served"),
      monthly("activeVolunteers","Distinct active volunteers"),
      monthly("partnerCollaborations","Active community partners"),
      monthly("consentFollowUps","Consent-based follow-up contacts")
    ],
    pairs: [["compassionDays","compassionHouseholds"],["familyFunDays","familyFunAttendance"],["schoolBlessings","schoolChildrenServed"],["christmasHopeEvents","christmasFamiliesServed"]],
    ratios: [], atMost: [["compassionDays","outreachProjects"],["familyFunDays","outreachProjects"],["schoolBlessings","outreachProjects"],["christmasHopeEvents","outreachProjects"]] },
];
export function performanceCatalog(key: unknown): PerformanceCatalog | undefined {
  return typeof key === "string" ? PERFORMANCE_CATALOGS.find(catalog => catalog.key === key) : undefined;
}
export function performancePath(key: string, api = false) {
  const root = api ? "/api/vision/performance" : "/leadership/vision/performance";
  return key === "men" ? root : root + "?ministry=" + encodeURIComponent(key);
}
export function requestedPerformanceMinistry(params: URLSearchParams): string | null {
  const values = params.getAll("ministry");
  return values.length === 0 ? "men" : values.length === 1 ? values[0] : null;
}
export function validateCatalogReport(catalog: PerformanceCatalog, values: PerformanceValues): string | null {
  for (const [count, total] of catalog.pairs) {
    if ((values[count] === undefined) !== (values[total] === undefined)) return "Enter each linked count together with its corresponding total, or leave both unknown.";
    if (values[count] === 0 && (values[total] ?? 0) > 0) return "A corresponding total cannot be positive when its activity count is zero.";
  }
  for (const [subset, total] of catalog.atMost ?? []) {
    if (values[subset] !== undefined && (values[total] === undefined || values[subset] > values[total])) return "A subset cannot exceed its corresponding total.";
  }
  if (catalog.key === "cares") {
    const named = ["compassionDays","familyFunDays","schoolBlessings","christmasHopeEvents"].reduce((sum,key)=>sum+(values[key]??0),0);
    if (named > (values.outreachProjects??0)) return "Named initiatives cannot exceed the number of outreach projects completed.";
  }
  return null;
}

export type PerformanceValues = Record<string, number>;
export type PerformanceReport = {
  month: string; values: PerformanceValues; summary: string; blockers: string; nextSteps: string;
  status: "draft" | "submitted" | "reviewed"; revision: number;
};
export type PerformanceTarget = { values: PerformanceValues; revision: number };
export type MinistryPerformance = {
  ministryKey: string; planStatus: string | null; canReport: boolean; isOwner: boolean;
  targets: PerformanceTarget; reports: PerformanceReport[]; currentMonth: string;
};

export function performanceMonth(value: unknown): value is string {
  return typeof value === "string" && /^2027-(0[1-9]|1[0-2])$/.test(value);
}
export function churchCurrentMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit" }).formatToParts(date);
  return parts.find(p => p.type === "year")!.value + "-" + parts.find(p => p.type === "month")!.value;
}
export function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(month + "-01T00:00:00Z"));
}
type Field = { key: string; max: number };
/** Omitted fields mean unknown, never zero. Reject arbitrary keys, floats, negative
 * values and coercion. No private member data is accepted in numeric fields. */
export function parsePerformanceValues(input: unknown, fields: readonly Field[]): PerformanceValues | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const entries = Object.entries(input);
  const output: PerformanceValues = {};
  for (const [key, value] of entries) {
    const f = fields.find(field => field.key === key);
    if (!f || typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > f.max) return null;
    output[key] = value;
  }
  return output;
}
export function validateMenReport(values: PerformanceValues): string | null {
  return validateCatalogReport(PERFORMANCE_CATALOGS[0], values);
}
export function monthlyActual(values: PerformanceValues, key: string, catalog = PERFORMANCE_CATALOGS[0]): number | null {
  const ratio = catalog.ratios.find(item => item.key === key);
  if (ratio) return values[ratio.denominator] > 0 && values[ratio.numerator] !== undefined
    ? values[ratio.numerator] / values[ratio.denominator] * (ratio.multiplier ?? 1) : null;
  return values[key] ?? null;
}
export function submittedReports<T extends Pick<PerformanceReport, "status">>(reports: readonly T[]) {
  return reports.filter(r => r.status === "submitted" || r.status === "reviewed");
}
export function annualActual(reports: readonly Pick<PerformanceReport, "status" | "values">[], key: string) {
  const available = submittedReports(reports).filter(report => report.values[key] !== undefined);
  return { actual: available.length ? available.reduce((sum, r) => sum + r.values[key], 0) : null, months: available.length };
}
export function targetComparison(actual: number | null, target: number | undefined) {
  if (target === undefined) return "Target not set";
  if (actual === null) return "Not reported";
  return actual >= target ? "Target reached" : "Below target";
}
export function reportActionAllowed(status: PerformanceReport["status"] | null, action: string, owner: boolean) {
  if (owner) return status === "submitted" && (action === "review" || action === "return");
  return (status === null || status === "draft") && (action === "save-draft" || action === "submit");
}
