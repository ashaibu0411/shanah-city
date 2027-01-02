import type { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Synthetic stand-in used only when MARRIAGE_E2E_ISOLATED=1.
 * List queries are empty. Nothing here reads production data or opens a database connection.
 */
function fixtureId(args: unknown) {
  if (!args || typeof args !== "object") return null;
  const id = (args as { where?: { id?: unknown } }).where?.id;
  return typeof id === "string" && id.startsWith("theme-qa-") ? id : null;
}

function fixtureRow(id: string) {
  const now = "2026-12-10T18:00:00.000Z";
  return {
    id,
    name: "Synthetic Member",
    title: "Synthetic record",
    status: "active",
    userId: "theme-qa-leader",
    createdAt: now,
    updatedAt: now,
  };
}


// Synthetic read-only vision meeting data, used only by the isolated Prisma stub.
const visionFixtureDate = new Date("2026-12-10T18:00:00.000Z");
const reviewers = [
  { id: "theme-qa-reviewer-a", name: "Synthetic Reviewer A", displayName: null },
  { id: "theme-qa-reviewer-b", name: "Synthetic Reviewer B", displayName: null },
  { id: "theme-qa-reviewer-c", name: "Synthetic Reviewer C", displayName: null },
];
const meetingPlans = [
  { id: "theme-qa-vision-a", ministryKey: "young-adults", title: "2027 Young Adults Ministry", status: "draft",
    content: "January: Synthetic January young adults launch.\nJan 10, 2027 — Synthetic January young adults gathering 6 PM–8 PM.\nJune 18, 2027: Synthetic Young Adults gathering.\nMarch: Synthetic outreach.",
    assignments: [
      { id: "theme-qa-review-a", userId: reviewers[0].id, status: "submitted", submittedAt: visionFixtureDate, capacity: "Lead the welcome team.", proposal: "January 10: Synthetic January leader proposal.\nJune 18: Synthetic discussion proposal.", supportNeeds: "Two volunteers." },
      { id: "theme-qa-review-c", userId: reviewers[2].id, status: "assigned", submittedAt: null, proposal: "Unsubmitted draft must not display." },
    ],
    comments: [
      { id: "theme-qa-comment-a", authorId: reviewers[0].id, authorName: reviewers[0].name, kind: "idea", sectionKey: "general", body: "Synthetic feedback A — complete feedback for leadership discussion.", decision: "pending", createdAt: visionFixtureDate },
      { id: "theme-qa-comment-d", authorId: reviewers[0].id, authorName: reviewers[0].name, kind: "idea", sectionKey: "Mentorship", body: "Synthetic second suggestion — identify mentors before launch.", decision: "deferred", createdAt: visionFixtureDate },
      { id: "theme-qa-comment-b", authorId: reviewers[1].id, authorName: reviewers[1].name, kind: "question", sectionKey: "general", body: "Synthetic feedback B — another reviewer asks about capacity.", decision: "pending", createdAt: visionFixtureDate },
    ],
  },
  { id: "theme-qa-vision-b", ministryKey: "men", title: "2027 Men of Legacy Ministry", status: "draft",
    content: "01/10/2027: Synthetic January Men of Legacy breakfast 7 PM–9 PM.\nJune 18, 2027: Synthetic Men of Legacy activity.", assignments: [],
    comments: [{ id: "theme-qa-comment-c", authorId: reviewers[1].id, authorName: reviewers[1].name, kind: "idea", sectionKey: "general", body: "Synthetic Men-only feedback.", decision: "pending", createdAt: visionFixtureDate }],
  },
];
const meetingBooking = { id: "theme-qa-meeting-event", title: "Synthetic calendar booking", date: "June 18, 2027", time: "6 PM", startsOn: "2027-06-18", endsOn: null, recurringWeekday: null, recurringMonthDay: null, published: true };
const januaryBooking = { ...meetingBooking, id: "theme-qa-january-event", title: "Synthetic January calendar booking", date: "01/10/2027", time: "7 PM–8 PM", startsOn: "2027-01-10" };
const januaryPrivateHold = { ...januaryBooking, id: "theme-qa-january-hold", title: "Private appointment", location: "Synthetic private location must be hidden", published: false };


// Meeting confidentiality fixtures: same ministry is deliberately not sufficient for access.
const participantId = "marriage-e2e-partner-a";
const ownerId = "theme-qa-leader";
function syntheticLeadershipMeeting(key: string, day: string, ministryKey: string, createdById: string, participants: string[]) {
  const id = "theme-qa-leadership-" + key;
  const title = "Synthetic meeting " + key;
  const action = { id: id + "-draft", planId: "theme-qa-vision-a", assigneeId: participantId, title: title + " draft", description: "", dueOn: "2026-01-01", sourceRef: "", priority: "medium", status: "draft", milestoneId: null };
  return {
    id, title, ministryKey, createdById, participants, meetingOn: day,
    minutes: "- Synthetic decision " + key, transcript: "", sourcePlatform: "teams", sourceFormat: "text", sourceLabel: "",
    approvedAt: null, recordingStatus: "not_recorded", transcriptStatus: "draft", minutesStatus: "draft",
    recordings: [], transcriptDrafts: [],
    actions: [action, { ...action, id: id + "-released", title: "Synthetic outstanding " + key, status: "released", milestoneId: id + "-milestone" }],
  };
}
const leadershipMeetings = [
  syntheticLeadershipMeeting("participant", "2026-12-10", "young-adults", ownerId, [participantId]),
  syntheticLeadershipMeeting("private-a", "2026-12-09", "young-adults", ownerId, []),
  syntheticLeadershipMeeting("private-b", "2026-12-08", "young-adults", ownerId, []),
  syntheticLeadershipMeeting("private-c", "2026-12-07", "young-adults", ownerId, []),
  syntheticLeadershipMeeting("creator", "2026-12-06", "young-adults", participantId, []),
  syntheticLeadershipMeeting("care", "2026-12-05", "cares", participantId, [participantId]),
];


// Synthetic performance records are kept only inside this isolated adapter.
// No database connection or production targets are used.
const performancePlanId = "theme-qa-vision-b";
// Only the isolated browser fixture can vary this synthetic plan status.
function syntheticPerformancePlanStatus() {
  try { return readFileSync(join(process.cwd(), ".e2e-isolated", "data", "vision-performance-plan-status.txt"), "utf8") === "draft" ? "draft" : "approved"; }
  catch { return "approved"; }
}
// Each expanded test uses a new synthetic plan namespace; never reuse another ministry's records.
const expansionKeys = ["women","young-adults","worship","kids","teens","power-couples","follow-up","frontliners","cares"];
function expandedPerformanceId(key: string) {
  if (!expansionKeys.includes(key)) return null;
  try {
    const run = readFileSync(join(process.cwd(), ".e2e-isolated", "data", "vision-performance-expanded.txt"), "utf8").trim();
    return /^\d{1,20}$/.test(run) ? "theme-qa-performance-" + run + "-" + key : null;
  } catch { return null; }
}
type IsolatedPerformanceRecord = Record<string, unknown> & { planId: string; revision: number };
const syntheticPerformanceTargets = new Map<string, IsolatedPerformanceRecord>();
const syntheticPerformanceReports = new Map<string, IsolatedPerformanceRecord>();
function syntheticPerformanceRows(planId: string) {
  return [...syntheticPerformanceReports.values()].filter(row => row.planId === planId).sort((a,b)=>String(a.month).localeCompare(String(b.month)));
}
function isSyntheticPerformancePlan(planId: unknown): planId is string {
  return typeof planId === "string" && (planId === performancePlanId || expansionKeys.some(key => expandedPerformanceId(key) === planId));
}
function isolatedPerformanceModel(model: string) {
  const target = model === "visionPerformanceTarget";
  type Args = { where?: {planId?: string; planId_month?: {planId: string; month: string}; month?: string; revision?: number; status?: string}; data?: Record<string, unknown> };
  function get(args?: Args) {
    const key = args?.where?.planId_month;
    if (target) return args?.where?.planId && isSyntheticPerformancePlan(args.where.planId) ? syntheticPerformanceTargets.get(args.where.planId) ?? null : null;
    if (key && isSyntheticPerformancePlan(key.planId)) return syntheticPerformanceReports.get(key.planId + ":" + key.month) ?? null;
    return null;
  }
  return {
    findUnique: async (args: Args) => get(args),
    findMany: async (args: Args) => isSyntheticPerformancePlan(args.where?.planId) ? syntheticPerformanceRows(args.where!.planId!) : [],
    create: async (args: Args) => {
      const data = args.data ?? {};
      const planId = data.planId;
      if (!isSyntheticPerformancePlan(planId)) throw new Error("Unexpected synthetic performance plan");
      const key = planId + ":" + String(data.month);
      if (target ? syntheticPerformanceTargets.has(planId) : syntheticPerformanceReports.has(key)) throw Object.assign(new Error("Synthetic duplicate"), {code:"P2002"});
      const row: IsolatedPerformanceRecord = {...data, id: "theme-qa-performance-" + (target ? planId : key), planId, revision: 1};
      if (target) syntheticPerformanceTargets.set(planId,row); else syntheticPerformanceReports.set(key,row);
      return row;
    },
    updateMany: async (args: Args) => {
      const where = args.where;
      if (!where || !isSyntheticPerformancePlan(where.planId)) return {count:0};
      const planId = where.planId;
      const key = planId + ":" + String(where.month);
      const row = target ? syntheticPerformanceTargets.get(planId) : syntheticPerformanceReports.get(key);
      if (!row || row.revision !== where.revision || (where.status && row.status !== where.status)) return {count:0};
      const updated: IsolatedPerformanceRecord = {...row,...args.data,revision:row.revision+1};
      if(target) syntheticPerformanceTargets.set(planId,updated); else syntheticPerformanceReports.set(key,updated);
      return {count:1};
    },
  };
}

function giverMatchingFixtureEnabled() {
  try { return readFileSync(join(process.cwd(), ".e2e-isolated", "data", "giving-email-matching-fixture.txt"), "utf8") === "1"; }
  catch { return false; }
}
function isolatedModel(model: string) {
  if (model === "visionPerformanceTarget" || model === "visionPerformanceReport") return isolatedPerformanceModel(model);
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (property === "then") return undefined;
        const name = String(property);
        if (name === "findMany") return async (args?: { where?: { year?: number; id?: { in?: string[] }; archived?: boolean }; select?: Record<string, unknown>; include?: { comments?: { orderBy?: unknown }; assignments?: { orderBy?: unknown } } }) => {
          const meetingWhere = args?.where as { id?: { not?: string; in?: string[] }; ministryKey?: string | { in?: string[] }; meetingOn?: { lte?: string }; meetingId?: { in?: string[] }; userId?: string; plan?: { year?: number } } | undefined;
          // Feature-scoped, opt-in synthetic identity and permission fixtures. No real finance data.
          if (["delegatedPermission", "user", "financeContribution", "givingRecord", "financeContributionAllocation"].includes(model) && giverMatchingFixtureEnabled()) {
            if (model === "delegatedPermission") {
              const requested = args?.where as { active?: boolean; permission?: { in?: string[] }; userId?: string } | undefined;
              if (requested?.active === true && requested.permission?.in) {
                const grants = requested.userId === "marriage-e2e-partner-a" ? ["finance.reconcile_view", "finance.reconcile_preview"]
                  : requested.userId === "marriage-e2e-partner-b" ? ["finance.viewer", "finance.reconcile_view", "finance.reconcile_preview", "finance.deny.reconcile_preview"]
                  : requested.userId === "marriage-e2e-counselor" ? ["finance.entry"] : [];
                if (grants.length) return grants.filter(permission => requested.permission?.in?.includes(permission)).map(permission => ({ permission }));
              }
            }
            if (model === "user" && (args as { take?: number } | undefined)?.take === 5001 && args?.select?.name && args.select?.displayName && args.select?.email && args.select?.phone && !args.select?.avatarUrl) {
              return [{ id: "synthetic-giving-member", name: "Synthetic Giving Member", displayName: null, email: "synthetic-giving@example.test", phone: "3035550199" }];
            }
            if (model === "financeContribution" && (args as { take?: number } | undefined)?.take === 5001 && args?.select?.donorPhone) {
              return [{ id: "synthetic-giving-guest", donorName: "Synthetic Giving Guest", donorEmail: "synthetic-guest@example.test", donorPhone: null }];
            }
            if (model === "financeContribution" && (args as { take?: number } | undefined)?.take === 5001 && args?.select?.reference) {
              return [{ reference: "1234567890", method: "zelle", amountCents: 5000, givenOn: "2026-12-31", donorName: "Synthetic Giving Member", userId: "synthetic-giving-member" }];
            }
            if (model === "givingRecord" && (args as { take?: number } | undefined)?.take === 5001 && args?.select?.amountCents) {
              return [{ id: "synthetic-legacy-linked", method: "cashapp", amount: 30, amountCents: 3000, givenOn: "2027-01-01", donorName: "Synthetic Giving Guest", userId: null },
                { id: "synthetic-legacy-independent", method: "cashapp", amount: 30, amountCents: 3000, givenOn: "2027-01-01", donorName: "Synthetic Giving Guest", userId: null }];
            }
            if (model === "financeContributionAllocation" && (args as { take?: number } | undefined)?.take === 5001 && args?.select?.givingRecordId) {
              return [{ givingRecordId: "synthetic-legacy-linked" }];
            }
          }
          // Test-only delegated role; the isolated adapter is never a production finance roster.
          if (model === "delegatedPermission" && meetingWhere?.userId === "theme-qa-finance-guide-counter") {
            const where = args?.where as { active?: boolean; permission?: { in?: string[] } } | undefined;
            if (where?.active === true && where.permission?.in?.includes("finance.counter")) return [{ permission: "finance.counter" }];
          }
          if (model === "visionLeadershipMeeting") {
            const rows = leadershipMeetings.filter(row =>
              row.id !== meetingWhere?.id?.not &&
              (!meetingWhere?.ministryKey || (typeof meetingWhere.ministryKey === "string" ? row.ministryKey === meetingWhere.ministryKey : meetingWhere.ministryKey.in?.includes(row.ministryKey))) &&
              (!meetingWhere?.meetingOn?.lte || row.meetingOn <= meetingWhere.meetingOn.lte));
            const take = (args as { take?: number } | undefined)?.take;
            return take === undefined ? rows : rows.slice(0, take);
          }
          if (model === "visionMeetingActionDraft" && meetingWhere?.meetingId?.in) {
            return leadershipMeetings.filter(row => meetingWhere.meetingId?.in?.includes(row.id)).flatMap(row => row.actions.filter(action => action.milestoneId !== null));
          }
          if (model === "visionMilestone" && args?.where?.id?.in) return args.where.id.in.map(id => ({ id, status: "pending" }));
          if (model === "visionAssignment" && meetingWhere?.plan?.year === 2027) return meetingWhere.userId === "theme-qa-workspace-leader" ? [{ plan: { ministryKey: "young-adults" } }, { plan: { ministryKey: "men" } }] : meetingWhere.userId === participantId ? [{ plan: { ministryKey: "young-adults" } }] : [];
          if (model === "visionPlan" && args?.where?.year === 2027 && args?.select?.performanceReports) {
            return ["men", ...expansionKeys].flatMap(ministryKey => {
              const id = ministryKey === "men" ? performancePlanId : expandedPerformanceId(ministryKey);
              if (!id) return [];
              return [{ ministryKey, status: ministryKey === "men" ? syntheticPerformancePlanStatus() : "approved",
                performanceTarget: syntheticPerformanceTargets.get(id) ?? null,
                performanceReports: syntheticPerformanceRows(id).filter(row => row.status === "submitted" || row.status === "reviewed") }];
            });
          }
          // Workspace-specific projection: synthetic assignments and milestones only.
          const workspaceSelect = args?.select?.milestones as { where?: { assigneeId?: string } } | undefined;
          if (model === "visionPlan" && args?.where?.year === 2027 && workspaceSelect?.where) {
            const assignedUser = (args?.where as { assignments?: { some?: { userId?: string } } } | undefined)?.assignments?.some?.userId;
            // A separate synthetic Kids vision, explicitly assigned to this actor. Teens must never resolve it.
            if (!expandedPerformanceId("kids") && assignedUser === "theme-qa-workspace-leader" && meetingWhere?.ministryKey === "kids") {
              return [{ id: "theme-qa-vision-kids", ministryKey: "kids", title: "Synthetic Kids vision", status: "draft", assignments: [{ userId: assignedUser }], milestones: [] }];
            }
            if (typeof meetingWhere?.ministryKey === "string" && expandedPerformanceId(meetingWhere.ministryKey)) {
              const id = expandedPerformanceId(meetingWhere.ministryKey)!;
              if (assignedUser && assignedUser !== "theme-qa-workspace-leader") return [];
              return [{ id, ministryKey: meetingWhere.ministryKey, title: "Synthetic ministry vision", status: "approved", assignments: [{ userId: "theme-qa-workspace-leader" }], milestones: [] }];
            }
            return meetingPlans.map(plan => {
              const assignments = [...plan.assignments, ...(plan.id === "theme-qa-vision-a" ? [{userId: "marriage-e2e-partner-a"}, {userId: "theme-qa-workspace-leader"}] : plan.id === "theme-qa-vision-b" ? [{userId: "theme-qa-workspace-leader"}] : [])];
              const tasks = plan.id === "theme-qa-vision-a" ? [
                {id:"theme-qa-workspace-a",assigneeId:"marriage-e2e-partner-a",title:"Synthetic welcome team task",status:"pending",dueOn:"2027-01-10"},
                {id:"theme-qa-workspace-b",assigneeId:"theme-qa-reviewer-a",title:"Synthetic other leader task",status:"complete",dueOn:"2027-01-05"},
              ] : plan.id === "theme-qa-vision-b" ? [
                {id:"theme-qa-workspace-men",assigneeId:"theme-qa-workspace-leader",title:"Synthetic monthly men's prayer",status:"pending",dueOn:"2027-01-10"},
                {id:"theme-qa-workspace-men-private",assigneeId:"theme-qa-reviewer-a",title:"Synthetic other leader men's task",status:"pending",dueOn:"2027-01-10"},
              ] : [];
              return {id:plan.id,title:plan.title,ministryKey:plan.ministryKey,status:plan.id === "theme-qa-vision-a" ? "approved" : plan.status,
                 assignments: assignments.filter(row => !assignedUser || row.userId === assignedUser),
                 milestones: tasks.filter(task => !workspaceSelect.where?.assigneeId || task.assigneeId === workspaceSelect.where.assigneeId)};
            }).filter(plan => (!assignedUser || plan.assignments.length) && (typeof meetingWhere?.ministryKey !== "string" || plan.ministryKey === meetingWhere.ministryKey));
          }
          if (model === "visionPlan" && args?.where?.year === 2027 && args?.select?.ministryKey && !args?.select?.milestones) {
            return meetingPlans.map(plan => ({ ...plan, assignments: [...plan.assignments, ...(plan.id === "theme-qa-vision-a" ? [{ userId: participantId }] : [])] }));
          }
          if (model === "visionComment" && args?.select?.plan) return meetingPlans.flatMap(plan => plan.comments.map(comment => ({ ...comment, planId: plan.id, plan: { title: plan.title } })));
          if (model === "visionPlan" && args?.where?.year === 2027 && Array.isArray(args?.include?.comments?.orderBy) && args?.include?.assignments?.orderBy) return meetingPlans;
          // Exact Finance directory projection fixtures; no real accounts or contributions.
          if (model === "covenantPartnership" && (args as { orderBy?: { inviteName?: string } } | undefined)?.orderBy?.inviteName === "asc") {
            return [{ id: "synthetic-roster-partner", userId: "marriage-e2e-partner-a", inviteName: "E2E Partner A", inviteEmail: "marriage-e2e-partner-a@test.local", invitePhone: null, status: "active", kind: "individual", startDate: "2025-01-01", preferredDay: 5, followUp: false, commitments: [{ amountCents: 25000, effectiveOn: "2025-01-01" }], allocations: [] }];
          }
          if (model === "user" && args?.select?.email && args?.where?.id?.in?.includes("marriage-e2e-counselor")) {
            return [
              { id: "marriage-e2e-partner-a", name: "E2E Partner A", email: "marriage-e2e-partner-a@test.local", displayName: null, phone: null },
              { id: "marriage-e2e-counselor", name: "E2E Counselor", email: "marriage-e2e-counselor@test.local", displayName: null, phone: null },
            ].filter(row => args.where?.id?.in?.includes(row.id));
          }
          if (model === "user" && Array.isArray(args?.where?.id?.in) && args?.select?.displayName) return reviewers.filter(r => args.where?.id?.in?.includes(r.id));
          if (model === "churchEvent" && args?.where?.archived === false && args?.select?.startsOn && args?.select?.published) return [meetingBooking, januaryBooking, januaryPrivateHold];
          return [];
        };
        if (name === "groupBy") return async () => [];
        if (name === "findFirst" || name === "findUnique") {
          return async (args?: unknown) => {
            const performanceQuery = args as { where?: { year_ministryKey?: { year: number; ministryKey: string } }; select?: { assignments?: { where?: {userId?: string} } } } | undefined;
            if (model === "visionPlan" && performanceQuery?.where?.year_ministryKey?.year === 2027 && performanceQuery.where.year_ministryKey.ministryKey === "men") {
              const userId = performanceQuery.select?.assignments?.where?.userId;
              return { id: performancePlanId, status: syntheticPerformancePlanStatus(), assignments: userId === "theme-qa-workspace-leader" ? [{userId}] : [] };
            }
            if (model === "visionPlan" && performanceQuery?.where?.year_ministryKey?.year === 2027) {
              const id = expandedPerformanceId(performanceQuery.where.year_ministryKey.ministryKey);
              const userId = performanceQuery.select?.assignments?.where?.userId;
              if (id) return { id, status: "approved", assignments: userId === "theme-qa-workspace-leader" ? [{userId}] : [] };
            }
            const id = fixtureId(args);
            const rosterQuery = args as { where?: { id?: string }; select?: { memberIds?: boolean } } | undefined;
            if (model === "group" && rosterQuery?.where?.id === "group-covenant-partners" && rosterQuery.select?.memberIds) return { memberIds: ["marriage-e2e-partner-a", "marriage-e2e-counselor", "marriage-e2e-counselor"] };
            // Synthetic Covenant Partner accounts and aggregate snapshot. No real giving data.
            const covenantQuery = args as { where?: { userId?: string; key?: { startsWith?: string; lte?: string } } } | undefined;
            if (model === "covenantPartnership") {
              const userId = covenantQuery?.where?.userId;
              if (userId !== "marriage-e2e-partner-a" && userId !== "marriage-e2e-partner-b") return null;
              const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
              const periodKey = date.slice(0, 7);
              const ownA = userId.endsWith("-a");
              return {
                id: ownA ? "synthetic-covenant-a" : "synthetic-covenant-b", userId,
                inviteName: ownA ? "Synthetic Covenant A" : "Synthetic Covenant B", status: "active",
                startDate: "2025-01-01", preferredDay: 5, kind: "individual", recurringStatus: "none",
                communityOptIn: false, remindersPaused: false, preferredChannel: "none",
                commitments: [{ amountCents: ownA ? 25000 : 50000, effectiveOn: "2025-01-01" }],
                allocations: [{ id: ownA ? "synthetic-allocation-a" : "synthetic-allocation-b", periodKey, amountCents: ownA ? 25000 : 30000, status: "applied", source: "cash" }],
                messages: [],
              };
            }
            if (model === "financeSetting" && covenantQuery?.where?.key?.startsWith?.startsWith("covenant.group-progress.v1.")) {
              const asOf = covenantQuery.where.key.lte?.slice(-10) || "";
              return { value: JSON.stringify({ asOf, periodKey: asOf.slice(0,7), targetCents: 1250000, receivedCents: 1000000, privateField: "synthetic internal field" }) };
            }
            if (model === "visionLeadershipMeeting") return leadershipMeetings.find(row => row.id === id) ?? null;
            const query = args as { where?: { planId_userId?: { planId?: string; userId?: string } }; include?: { assignments?: boolean | { where?: { userId?: string } }; comments?: unknown } } | undefined;
            const assignedReviewer = "marriage-e2e-partner-a";
            const assignment = { id: "theme-qa-vision-partner-a", userId: assignedReviewer, status: "assigned" };
            if (model === "visionAssignment" && query?.where?.planId_userId) {
              const key = query.where.planId_userId;
              return ["theme-qa-vision-a", "theme-qa-vision-couples"].includes(key.planId ?? "") && key.userId === assignedReviewer ? assignment : null;
            }
            const couples = { id: "theme-qa-vision-couples", ministryKey: "power-couples", title: "Synthetic Power Couples Vision", status: "draft",
              content: "01 · Synthetic Couples direction\nGatherings: Synthetic proposal.\n02 · Retreat\nSynthetic final paragraph.", assignments: [], comments: [] };
            const plan = model === "visionPlan" ? (id === couples.id ? couples : meetingPlans.find(row => row.id === id)) : undefined;
            if (plan) {
              const assignments = [...plan.assignments, ...(["theme-qa-vision-a", "theme-qa-vision-couples"].includes(plan.id) ? [assignment] : [])];
              const ownUser = typeof query?.include?.assignments === "object" ? query.include.assignments.where?.userId : undefined;
              return { ...plan, summary: "Synthetic ministry direction for isolated discussion QA.", version: 1, assignments: ownUser ? assignments.filter(row => row.userId === ownUser) : assignments, audits: [] };
            }
            return id ? fixtureRow(id) : null;
          };
        }
        if (name === "findFirstOrThrow" || name === "findUniqueOrThrow") {
          return async () => {
            throw new Error("Synthetic isolated record was not found.");
          };
        }
        if (name === "count") return async () => 0;
        if (name === "aggregate") {
          return async () => ({ _count: { _all: 0 }, _sum: {}, _avg: {}, _min: {}, _max: {} });
        }
        if (name === "create" || name === "update" || name === "upsert") {
          return async (args?: { data?: Record<string, unknown> }) => ({
            id: "theme-qa-synthetic",
            ...(args?.data ?? {}),
          });
        }
        if (name === "createMany" || name === "updateMany" || name === "deleteMany") return async () => ({ count: 0 });
        if (name === "delete") return async () => ({ id: "theme-qa-synthetic" });
        return async () => undefined;
      },
    },
  );
}

export function createIsolatedPrismaStub() {
  const stub = new Proxy({} as PrismaClient, {
    get(_target, property) {
      if (property === "then") return undefined;
      const name = String(property);
      if (name === "$disconnect" || name === "$connect" || name === "$on" || name === "$use" || name === "$extends") {
        return async () => undefined;
      }
      if (name === "$transaction") {
        return async (input: unknown) => {
          if (typeof input === "function") return (input as (client: PrismaClient) => unknown)(stub);
          if (Array.isArray(input)) return Promise.all(input);
          return [];
        };
      }
      if (name === "$queryRaw" || name === "$queryRawUnsafe" || name === "$executeRaw" || name === "$executeRawUnsafe") {
        return async () => [];
      }
      return isolatedModel(name);
    },
  });
  return stub;
}
