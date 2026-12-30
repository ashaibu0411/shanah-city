import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getVisionActor, VISION_MINISTRIES } from "@/lib/vision-center-access-server";
import { visibleWorkspaceTasks, workspaceTaskSummary, workspaceToday, workspaceDateLabel } from "@/lib/vision-department-workspace";
import { VisionLeadershipNav } from "@/components/vision/VisionLeadershipNav";
import { canOpenWorkspaceAppGuide, getAssignedMinistryWorkspace, ministryWorkspacePath, visionKeyForMinistryGroup } from "@/lib/home-workspaces-server";
import { withReadOnlyNavigation } from "@/lib/read-only-navigation";
import { groupHasEmbeddedCalendar, SHANAH_POWER_COUPLES_GROUP_ID } from "@/lib/church-groups";
import { isReportableMinistryGroup } from "@/lib/ministry-report-types";
import { isPrivateCaresGroup } from "@/lib/cares-workspace";
import { performanceActor, readExecutivePerformance } from "@/lib/vision-performance-server";
import { annualActual, submittedReports, PERFORMANCE_CATALOGS, performanceCatalog, performancePath } from "@/lib/vision-performance";
import "./department-workspace.css";

export const dynamic = "force-dynamic";

const names: Record<string, string> = {
  churchwide: "Churchwide", worship: "Shanah Worship", "young-adults": "Young Adults",
  kids: "Shanah Kids", teens: "Shanah Teens", men: "Men of Legacy", women: "Transformed Women",
  "power-couples": "Power Couples", "follow-up": "Follow-Up Ministry", frontliners: "FrontLiners", shift: "SHIFT Conference", "hail-the-king": "Hail the King",
  cares: "Shanah Cares", operations: "Operations & Creative",
};
const root = "/leadership/vision/workspaces";
const nameFor = (key: string, fallback: string) => names[key] ?? fallback;
const titleStatus = (status: string) => status.replace(/[-_]/g, " ");

export default async function DepartmentWorkspaces({ searchParams }: { searchParams: Promise<{ department?: string; group?: string }> }) {
  const { department, group: groupId } = await searchParams;
  const groupMode = groupId !== undefined;
  if (groupMode && (typeof groupId !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(groupId) || department !== undefined)) notFound();
  const { user, isOwner } = await (groupMode ? withReadOnlyNavigation(getVisionActor) : getVisionActor());
  if (!user) redirect("/sign-in?next=" + encodeURIComponent(groupId ? ministryWorkspacePath(groupId) : root + (department ? "?department=" + encodeURIComponent(department) : "")));
  const group = groupId ? await withReadOnlyNavigation(() => getAssignedMinistryWorkspace(user, groupId)) : null;
  if (groupMode && !group) notFound();
  // Do not read or expose existing private care objectives, support records,
  // milestones or quarter reports to the new outreach leadership team.
  if (group && isPrivateCaresGroup(group)) {
    const actor = await performanceActor("cares");
    const groupHref = "/groups/" + encodeURIComponent(group.id);
    const hasLeader = group.adminIds.length > 0;
    const hasMembers = group.memberIds.length > 0;
    const assignmentCount = actor.plan
      ? await prisma.visionAssignment.count({ where: { planId: actor.plan.id } }).catch(() => 0)
      : 0;
    const target = actor.plan
      ? await prisma.visionPerformanceTarget.findUnique({ where: { planId: actor.plan.id }, select: { values: true } }).catch(() => null)
      : null;
    const targetValues = target?.values && typeof target.values === "object" && !Array.isArray(target.values)
      ? Object.keys(target.values as Record<string, unknown>)
      : [];
    const missingOnboarding = [
      !hasMembers ? "No members have been added yet." : null,
      !hasLeader ? "No Shanah Cares leader is assigned yet." : null,
      !actor.plan ? "The 2027 Shanah Cares vision plan is not available yet." : null,
      actor.plan && assignmentCount === 0 ? "No Shanah Cares vision assignment has been made yet." : null,
      actor.plan && targetValues.length === 0 ? "Community impact targets have not been set yet." : null,
    ].filter((item): item is string => Boolean(item));
    return <main className="directory-page dw-page dw-ministry-home pb-24">
      <Link className="dw-back" href="/">← My Workspaces</Link>
      <header className="dw-header"><p className="dw-muted">Leadership workspace</p><h1>Shanah Cares</h1><p>2027 · Year of Expansion</p></header>
      {isOwner && missingOnboarding.length > 0 ? <section className="dw-panel" aria-label="Shanah Cares onboarding">
        <h2>Onboarding still needed</h2>
        <p className="dw-muted">Assign leadership through the existing group and vision tools. Nothing is assigned automatically.</p>
        <ul className="dw-list">{missingOnboarding.map(item => <li key={item}><div><strong>{item}</strong></div></li>)}</ul>
        <div className="dw-links dw-ministry-links">
          <Link href={groupHref+"?manage=1"}><div><strong>Assign members and leaders</strong><p className="dw-muted">Open the private group Manage tab</p></div><span aria-hidden="true">→</span></Link>
          {actor.plan ? <Link href={"/leadership/vision/"+encodeURIComponent(actor.plan.id)}><div><strong>Vision assignment</strong><p className="dw-muted">Use the existing Shanah Cares vision workflow</p></div><span aria-hidden="true">→</span></Link> : null}
          <Link href={performancePath("cares")}><div><strong>Community impact targets</strong><p className="dw-muted">Set numeric outreach targets after assignment</p></div><span aria-hidden="true">→</span></Link>
        </div>
      </section> : null}
      <section className="dw-panel dw-ministry-vision" aria-label="Ministry performance">
        <h2>Community outreach &amp; impact</h2>
        <p className="dw-muted">Report anonymous service totals, volunteer hours, initiatives and supplies. No beneficiary records, private care notes or financial transactions belong here.</p>
        {!actor.allowed || !actor.plan ? <p className="dw-note">Ask the Senior Pastor for a separate Shanah Cares vision assignment.</p> : <>
          {actor.plan.status !== "approved" && <p className="dw-note">Vision approval is required before reporting actual results.</p>}
          <Link className="dw-action" href={performancePath("cares")}>Open performance tracker <span aria-hidden="true">→</span></Link>
        </>}
      </section>
      <section className="dw-panel" aria-label="Proposed outreach initiatives">
        <h2>Proposed 2027 initiatives</h2>
        <p className="dw-muted">Dates and impact targets require pastoral approval.</p>
        <ul className="dw-list">
          <li><div><strong>March — Community Compassion Day</strong><p className="dw-muted">Groceries and hygiene supplies for 30–50 households.</p></div></li>
          <li><div><strong>July — Community Family Fun Day</strong><p className="dw-muted">Free activities and resources for 150–250 participants.</p></div></li>
          <li><div><strong>August — Back-to-School Blessing</strong><p className="dw-muted">Supplies for 50–100 children.</p></div></li>
          <li><div><strong>December — Christmas of Hope</strong><p className="dw-muted">Practical assistance for 25–40 families.</p></div></li>
        </ul>
      </section>
      <section className="dw-panel" aria-label="Ministry tools">
        <h2>Ministry tools</h2>
        <div className="dw-links dw-ministry-links">
          <Link href={groupHref+"?manage=1"}><div><strong>Membership &amp; team</strong><p className="dw-muted">Authorized volunteer team management</p></div><span aria-hidden="true">→</span></Link>
          <Link href={groupHref+"?calendar=1"}><div><strong>Ministry calendar</strong><p className="dw-muted">Plan approved outreach activities</p></div><span aria-hidden="true">→</span></Link>
          <Link href={groupHref}><div><strong>Ministry group</strong><p className="dw-muted">Team coordination</p></div><span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </main>;
  }
  const visionKey = group ? visionKeyForMinistryGroup(group.id) : undefined;
  const groupHref = group ? "/groups/" + encodeURIComponent(group.id) : "";
  const appGuide = group ? await withReadOnlyNavigation(() => canOpenWorkspaceAppGuide(user)) : false;
  // Filter at the database and again at the response boundary. Review access is not elevated to ministry management.
  const where = {
    year: 2027,
    ...(isOwner ? {} : { assignments: { some: { userId: user.id } }, ministryKey: { not: "cares" } }),
    ...(group && visionKey ? { ministryKey: visionKey } : {}),
  };
  const raw = group && !visionKey ? [] : await prisma.visionPlan.findMany({
    where,
    select: {
      id: true, title: true, ministryKey: true, status: true,
      assignments: { where: isOwner ? {} : { userId: user.id }, select: { userId: true } },
      objectives: {
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          dueOn: true,
          targetQuarter: true,
          progressPercent: true,
        },
      },
      quarterReports: {
        orderBy: [{ quarter: "desc" }],
        select: { id: true, quarter: true, status: true, summary: true, approvedAt: true, submittedAt: true },
      },
      supportRequests: {
        where: isOwner ? {} : { confidential: false },
        orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "desc" }],
        select: { id: true, category: true, status: true, priority: true, summary: true, confidential: true, neededBy: true },
      },
      milestones: {
        where: isOwner ? {} : { assigneeId: user.id },
        select: { id: true, assigneeId: true, status: true, dueOn: true, title: true },
        orderBy: { dueOn: "asc" },
      },
    },
    orderBy: { title: "asc" },
  }).catch(async () => {
    const fallback = await prisma.visionPlan.findMany({
      where,
      select: {
        id: true, title: true, ministryKey: true, status: true,
        assignments: { where: isOwner ? {} : { userId: user.id }, select: { userId: true } },
        milestones: {
          where: isOwner ? {} : { assigneeId: user.id },
          select: { id: true, assigneeId: true, status: true, dueOn: true, title: true },
          orderBy: { dueOn: "asc" },
        },
      },
      orderBy: { title: "asc" },
    });
    return fallback.map((plan) => ({
      ...plan,
      objectives: [],
      quarterReports: [],
      supportRequests: [],
    }));
  });
  const plans = raw.filter(plan =>
    (!group || plan.ministryKey === visionKey) &&
    (isOwner || plan.assignments.some(assignment => assignment.userId === user.id)));
  const today = workspaceToday();
  const entries = plans.map(plan => {
    const tasks = visibleWorkspaceTasks(plan.milestones, user.id, isOwner);
    const objectives = Array.isArray(plan.objectives) ? plan.objectives : [];
    const quarterReports = Array.isArray(plan.quarterReports) ? plan.quarterReports : [];
    const supportRequests = Array.isArray(plan.supportRequests) ? plan.supportRequests : [];
    const completedObjectives = objectives.filter(objective => objective.status === "complete").length;
    const openSupport = supportRequests.filter(request => request.status !== "resolved").length;
    return {
      ...plan,
      objectives,
      quarterReports,
      supportRequests,
      tasks,
      completedObjectives,
      openSupport,
      stats: workspaceTaskSummary(tasks, today),
    };
  });
  const selected = group ? entries.find(plan => plan.ministryKey === visionKey) : department ? entries.find(plan => plan.ministryKey === department) : undefined;
  if (department && !selected) notFound();
  const all = workspaceTaskSummary(entries.flatMap(plan => plan.tasks), today);
  const totalObjectives = entries.reduce((sum, plan) => sum + plan.objectives.length, 0);
  const completeObjectives = entries.reduce((sum, plan) => sum + plan.completedObjectives, 0);
  const openSupportRequests = entries.reduce((sum, plan) => sum + plan.openSupport, 0);
  const approvedQuarterReports = entries.reduce((sum, plan) => sum + plan.quarterReports.filter(report => report.status === "approved").length, 0);
  const metrics = selected?.stats ?? all;
  const absent = isOwner
    ? VISION_MINISTRIES.filter(ministry => !entries.some(plan => plan.ministryKey === ministry.key))
    : [];
  const catalog = performanceCatalog(selected?.ministryKey);
  const performanceAccess = catalog ? (isOwner || Boolean(group?.id === catalog.groupId || await withReadOnlyNavigation(() => getAssignedMinistryWorkspace(user, catalog.groupId)))) : false;
  const executivePerformance = isOwner && !group && !selected ? await readExecutivePerformance().catch(() => null) : null;
  const planHref = selected ? "/leadership/vision/" + encodeURIComponent(selected.id) : "";
  return (
    <main className={"directory-page dw-page pb-24" + (group ? " dw-ministry-home" : "")}>
      <Link className="dw-back" href={group ? "/" : selected ? root : "/leadership/vision"}>← {group ? "My Workspaces" : selected ? "All departments" : "Vision Center"}</Link>
      {!group && <VisionLeadershipNav
        active="workspaces"
        metrics={{
          ministries: entries.length,
          overdue: metrics.overdue,
          pendingApprovals: entries.filter((plan) => plan.status !== "approved").length,
          openActions: metrics.open,
        }}
      />}
      <header className="dw-header">
        <p className="dw-muted">{group ? "Leadership workspace" : "Shanah City / Leadership / 2027"}</p>
        <h1>{group ? (group.id === "group-teens" ? "Shanah Teens" : group.name) : selected ? nameFor(selected.ministryKey, selected.title) : "Ministry workspaces"}</h1>
        <p>{group ? "2027 · Year of Expansion" : (isOwner ? "Pastoral oversight" : "My assigned responsibilities") + " · Year of Expansion"}</p>
      </header>
      {group && <section className="dw-panel dw-ministry-vision">
        <h2>Ministry vision & annual goals</h2>
        {selected ? <>
          <p className="dw-muted">{selected.completedObjectives} of {selected.objectives.length} objectives complete.</p>
          <Link className="dw-action" href={planHref}>Open vision document <span aria-hidden="true">→</span></Link>
        </> : <p className="dw-note">A 2027 ministry vision is not available to your account. Contact the Senior Pastor for a vision assignment. Your ministry tools remain available below.</p>}
      </section>}
      {(!group || selected) && <section className="dw-metrics" aria-label="Task summary">
        {[[ "Assigned tasks", metrics.total ], [ "Completed", metrics.completed ], [ "Open", metrics.open ], [ "Overdue", metrics.overdue ]].map(([label, value]) => (
          <div key={label}><span>{label}</span><strong className={label === "Overdue" && value ? "dw-overdue" : ""}>{value}</strong></div>
        ))}
      </section>}
      {isOwner && !group && <section className="dw-metrics" aria-label="Executive workspace summary">
        {[
          ["Objectives", totalObjectives],
          ["Objectives complete", completeObjectives],
          ["Approved reports", approvedQuarterReports],
          ["Open support requests", openSupportRequests],
        ].map(([label, value]) => (
          <div key={label}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </section>}
      {isOwner && !group && !selected && <section className="dw-panel dw-ministry-vision" aria-label="Executive performance">
        <div className="dw-heading-row"><h2>Executive performance</h2><span className="dw-muted">2027</span></div>
        <p className="dw-muted">{PERFORMANCE_CATALOGS.length} ministry-specific trackers. Reports and annual activity are distinct from task completion. Targets are set by the Senior Pastor; missing results are not counted as zero.</p>
        {!executivePerformance && <p className="dw-note">Performance records unavailable. No results have been assumed.</p>}
        <ul className="dw-list dw-departments">
          {PERFORMANCE_CATALOGS.map(item => {
            const record = executivePerformance?.find(row => row.ministryKey === item.key);
            const submitted = record ? submittedReports(record.reports) : [];
            const annual = item.targets.find(metric => metric.period === "annual");
            const actual = record && annual ? annualActual(record.reports, annual.key).actual : null;
            const goal = record && annual ? record.targets[annual.key] : undefined;
            return <li key={item.key}>
              <Link href={performancePath(item.key)}>
                <div><strong>{item.title} performance &amp; targets</strong>
                  {!record ? <p className="dw-muted">Records unavailable</p> : !record.planStatus ? <p className="dw-muted">Vision plan not created</p> : <>
                    <p className="dw-muted">{record.planStatus === "approved" ? "Reporting enabled" : "Vision approval required"} · {submitted.length} / 12 months reported</p>
                    <p className="dw-muted">{submitted.filter(report => report.status === "submitted").length} awaiting review · {submitted.filter(report => report.status === "reviewed").length} reviewed</p>
                    {annual && <p className="dw-muted">{annual.label}: {actual ?? "Not reported"}{goal !== undefined ? " / " + goal : " (no target set)"}</p>}
                  </>}
                </div><span aria-hidden="true">→</span>
              </Link>
            </li>;
          })}
        </ul>
      </section>}
      {performanceAccess && catalog && <section className="dw-panel dw-ministry-vision" aria-label="Ministry performance">
        <h2>Ministry performance</h2><p className="dw-muted">{catalog.description}</p>
        <Link className="dw-action" href={performancePath(catalog.key)}>Open performance tracker <span aria-hidden="true">→</span></Link>
      </section>}
      {group && <section className="dw-panel" aria-label="Ministry tools">
        <div className="dw-heading-row"><h2>Ministry tools</h2><span className="dw-muted">{group.memberIds.length} {group.memberIds.length === 1 ? "member" : "members"}</span></div>
        <div className="dw-links dw-ministry-links">
          <Link href={groupHref + (group.id === SHANAH_POWER_COUPLES_GROUP_ID ? "?info=1" : "?manage=1")}><div><strong>Membership & team</strong><p className="dw-muted">View your roster and authorized member tools</p></div><span aria-hidden="true">→</span></Link>
          {isReportableMinistryGroup(group) && <Link href={groupHref + "?report=1"}><div><strong>Ministry reports & attendance</strong><p className="dw-muted">Submit ministry updates and participation reports</p></div><span aria-hidden="true">→</span></Link>}
          {groupHasEmbeddedCalendar(group) && <Link href={groupHref + "?calendar=1"}><div><strong>Ministry calendar</strong><p className="dw-muted">View and manage ministry events</p></div><span aria-hidden="true">→</span></Link>}
          {appGuide && <Link href="/leadership/ask-shepherd"><div><strong>Ask Shepherd</strong><p className="dw-muted">Step-by-step workspace guidance</p></div><span aria-hidden="true">→</span></Link>}
          <Link href={groupHref}><div><strong>Ministry group</strong><p className="dw-muted">Group dashboard, chat and polls</p></div><span aria-hidden="true">→</span></Link>
        </div>
      </section>}
      {selected ? <>
        <section className="dw-panel">
          <div className="dw-heading-row"><h2>Ministry action steps</h2><span className="dw-status">{titleStatus(selected.status)}</span></div>
          <p className="dw-muted">{isOwner ? "All assigned tasks" : "Your assigned tasks"}{metrics.percent === null ? " · No tasks assigned" : " · " + metrics.percent + "% complete"}</p>
          {selected.status !== "approved" && <p className="dw-note">Task management becomes available after pastoral approval of the vision.</p>}
          {selected.tasks.length === 0 ? <p className="dw-empty">No responsibilities assigned yet.</p> : <ul className="dw-list">
            {[...selected.tasks].sort((a,b) => a.dueOn.localeCompare(b.dueOn)).map(task => <li key={task.id}>
              <div><strong>{task.title}</strong><p className="dw-muted">Due {workspaceDateLabel(task.dueOn)}</p></div>
              <span className={task.status !== "complete" && task.dueOn < today ? "dw-status dw-overdue" : "dw-status"}>{task.status === "complete" ? "Complete" : task.dueOn < today ? "Overdue" : "Open"}</span>
            </li>)}
          </ul>}
          {selected.status === "approved" && <Link className="dw-action" href={planHref + "#vision-accountability"}>Manage responsibilities →</Link>}
        </section>
        <section className="dw-panel">
          <h2>Annual objectives</h2>
          <p className="dw-muted">Track ministry outcomes with priorities, quarter targets and progress.</p>
          {selected.objectives.length === 0 ? <p className="dw-empty">No objectives documented yet.</p> : <ul className="dw-list">
            {selected.objectives.map(objective => <li key={objective.id}>
              <div>
                <strong>{objective.title}</strong>
                <p className="dw-muted">
                  {objective.priority} priority · {objective.targetQuarter || "No quarter target"} · {objective.progressPercent}% complete
                  {objective.dueOn ? " · Due " + workspaceDateLabel(objective.dueOn) : ""}
                </p>
              </div>
              <span className={"dw-status" + (objective.status !== "complete" && objective.dueOn && objective.dueOn < today ? " dw-overdue" : "")}>{titleStatus(objective.status)}</span>
            </li>)}
          </ul>}
          {!group && <p className="dw-note">Create and manage objectives in the ministry workspace API while leadership UX is finalized.</p>}
        </section>
        <section className="dw-panel">
          <h2>Quarterly performance reports</h2>
          {selected.quarterReports.length === 0 ? <p className="dw-empty">No quarterly reports submitted yet.</p> : <ul className="dw-list">
            {selected.quarterReports.map(report => <li key={report.id}>
              <div>
                <strong>{report.quarter}</strong>
                <p className="dw-muted">{report.summary.slice(0, 160)}{report.summary.length > 160 ? "…" : ""}</p>
              </div>
              <span className="dw-status">{titleStatus(report.status)}</span>
            </li>)}
          </ul>}
        </section>
        <section className="dw-panel">
          <h2>Pastoral support requests</h2>
          {selected.supportRequests.length === 0 ? <p className="dw-empty">No support requests logged.</p> : <ul className="dw-list">
            {selected.supportRequests.map(request => <li key={request.id}>
              <div>
                <strong>{request.summary}</strong>
                <p className="dw-muted">
                  {request.category} · {request.priority}
                  {request.neededBy ? " · Needed by " + workspaceDateLabel(request.neededBy) : ""}
                  {request.confidential ? " · confidential" : ""}
                </p>
              </div>
              <span className="dw-status">{titleStatus(request.status)}</span>
            </li>)}
          </ul>}
          {selected.ministryKey === "cares" && <p className="dw-note">Protect personal member case details. Use this stream only for leadership support decisions and operational requests.</p>}
        </section>
        <section className="dw-panel">
          <h2>Ministry resources</h2>
          <div className="dw-links">
            <Link href={planHref}>Vision document <span>→</span></Link>
            <Link href={planHref + "?view=discussion"}>Discussion & feedback <span>→</span></Link>
            <Link href={"/leadership/vision/meeting?ministry=" + encodeURIComponent(selected.ministryKey)}>Meeting & calendar <span>→</span></Link>
            <Link href="/leadership/vision/recordings">Meeting assistant <span>→</span></Link>
          </div>
          {selected.ministryKey === "cares" && <p className="dw-note">This is for ministry initiatives and operational responsibilities only. Do not enter confidential pastoral care, counseling or member case details here.</p>}
        </section>
      </> : group ? null : <>
        <section className="dw-panel">
          <h2>{isOwner ? "Departments & initiatives" : "Your ministries"}</h2>
          {entries.length === 0 && <p className="dw-empty">No ministry visions assigned yet.</p>}
          <ul className="dw-list dw-departments">{entries.map(plan => <li key={plan.id}>
            <Link href={root + "?department=" + encodeURIComponent(plan.ministryKey)}>
              <div><strong>{nameFor(plan.ministryKey, plan.title)}</strong><p className="dw-muted">{titleStatus(plan.status)} · {plan.stats.open} open{plan.stats.overdue ? " · " + plan.stats.overdue + " overdue" : ""}</p>{isOwner && <p className="dw-muted">{performanceCatalog(plan.ministryKey) ? "Performance tracking configured" : "Performance measures not configured"}</p>}</div>
              <span className="dw-metric">{plan.stats.percent === null ? "—" : plan.stats.percent + "%"} <span aria-hidden="true">→</span></span>
            </Link>
          </li>)}</ul>
          {absent.length > 0 && <details className="dw-unconfigured"><summary>Not configured ({absent.length})</summary><ul>{absent.map(ministry => <li key={ministry.key}>{nameFor(ministry.key, ministry.title)}</li>)}</ul><Link className="dw-back" href="/leadership/vision">Set up ministry vision →</Link></details>}
        </section>
        {isOwner && <Link href="/leadership/vision/meeting?view=calendar" className="dw-action">Consolidated ministry calendar →</Link>}
      </>}
      {(!group || selected) && <p className="dw-muted dw-foot">Completion reflects assigned tasks, not ministry growth or attendance.</p>}
    </main>
  );
}
