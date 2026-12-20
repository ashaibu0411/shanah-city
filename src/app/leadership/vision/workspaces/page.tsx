import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getVisionActor, VISION_MINISTRIES } from "@/lib/vision-center-access-server";
import { visibleWorkspaceTasks, workspaceTaskSummary, workspaceToday, workspaceDateLabel } from "@/lib/vision-department-workspace";
import { VisionLeadershipNav } from "@/components/vision/VisionLeadershipNav";
import "./department-workspace.css";

export const dynamic = "force-dynamic";

const names: Record<string, string> = {
  churchwide: "Churchwide", worship: "Shanah Worship", "young-adults": "Young Adults",
  kids: "Shanah Kids & Teens", men: "Men of Legacy", women: "Transformed Women",
  "power-couples": "Power Couples", shift: "SHIFT Conference", "hail-the-king": "Hail the King",
  cares: "Shanah Cares", operations: "Operations & Creative",
};
const root = "/leadership/vision/workspaces";
const nameFor = (key: string, fallback: string) => names[key] ?? fallback;
const titleStatus = (status: string) => status.replace(/[-_]/g, " ");

export default async function DepartmentWorkspaces({ searchParams }: { searchParams: Promise<{ department?: string }> }) {
  const { department } = await searchParams;
  const { user, isOwner } = await getVisionActor();
  if (!user) redirect("/sign-in?next=" + encodeURIComponent(root + (department ? "?department=" + encodeURIComponent(department) : "")));
  // Filter at the database and again at the response boundary. Review access is not elevated to ministry management.
  const where = {
    year: 2027,
    ...(isOwner ? {} : { assignments: { some: { userId: user.id } }, ministryKey: { not: "cares" } }),
  };
  const raw = await prisma.visionPlan.findMany({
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
  const plans = raw.filter(plan => isOwner || plan.assignments.some(assignment => assignment.userId === user.id));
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
  const selected = department ? entries.find(plan => plan.ministryKey === department) : undefined;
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
  const planHref = selected ? "/leadership/vision/" + encodeURIComponent(selected.id) : "";
  return (
    <main className="directory-page dw-page pb-24">
      <Link className="dw-back" href={selected ? root : "/leadership/vision"}>← {selected ? "All departments" : "Vision Center"}</Link>
      <VisionLeadershipNav
        active="workspaces"
        metrics={{
          ministries: entries.length,
          overdue: metrics.overdue,
          pendingApprovals: entries.filter((plan) => plan.status !== "approved").length,
          openActions: metrics.open,
        }}
      />
      <header className="dw-header">
        <p className="dw-muted">Shanah City / Leadership / 2027</p>
        <h1>{selected ? nameFor(selected.ministryKey, selected.title) : "Ministry workspaces"}</h1>
        <p>{isOwner ? "Pastoral oversight" : "My assigned responsibilities"} · Year of Expansion</p>
      </header>
      <section className="dw-metrics" aria-label="Task summary">
        {[[ "Assigned tasks", metrics.total ], [ "Completed", metrics.completed ], [ "Open", metrics.open ], [ "Overdue", metrics.overdue ]].map(([label, value]) => (
          <div key={label}><span>{label}</span><strong className={label === "Overdue" && value ? "dw-overdue" : ""}>{value}</strong></div>
        ))}
      </section>
      {isOwner && <section className="dw-metrics" aria-label="Executive workspace summary">
        {[
          ["Objectives", totalObjectives],
          ["Objectives complete", completeObjectives],
          ["Approved reports", approvedQuarterReports],
          ["Open support requests", openSupportRequests],
        ].map(([label, value]) => (
          <div key={label}><span>{label}</span><strong>{value}</strong></div>
        ))}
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
          <p className="dw-note">Create and manage objectives in the ministry workspace API while leadership UX is finalized.</p>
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
      </> : <>
        <section className="dw-panel">
          <h2>{isOwner ? "Departments & initiatives" : "Your ministries"}</h2>
          {entries.length === 0 && <p className="dw-empty">No ministry visions assigned yet.</p>}
          <ul className="dw-list dw-departments">{entries.map(plan => <li key={plan.id}>
            <Link href={root + "?department=" + encodeURIComponent(plan.ministryKey)}>
              <div><strong>{nameFor(plan.ministryKey, plan.title)}</strong><p className="dw-muted">{titleStatus(plan.status)} · {plan.stats.open} open{plan.stats.overdue ? " · " + plan.stats.overdue + " overdue" : ""}</p></div>
              <span className="dw-metric">{plan.stats.percent === null ? "—" : plan.stats.percent + "%"} <span aria-hidden="true">→</span></span>
            </Link>
          </li>)}</ul>
          {absent.length > 0 && <details className="dw-unconfigured"><summary>Not configured ({absent.length})</summary><ul>{absent.map(ministry => <li key={ministry.key}>{nameFor(ministry.key, ministry.title)}</li>)}</ul><Link className="dw-back" href="/leadership/vision">Set up ministry vision →</Link></details>}
        </section>
        {isOwner && <Link href="/leadership/vision/meeting?view=calendar" className="dw-action">Consolidated ministry calendar →</Link>}
      </>}
      <p className="dw-muted dw-foot">Completion reflects assigned tasks, not ministry growth or attendance.</p>
    </main>
  );
}
