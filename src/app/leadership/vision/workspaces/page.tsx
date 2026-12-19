import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getVisionActor, VISION_MINISTRIES } from "@/lib/vision-center-access-server";
import { visibleWorkspaceTasks, workspaceTaskSummary, workspaceToday, workspaceDateLabel } from "@/lib/vision-department-workspace";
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
  const raw = await prisma.visionPlan.findMany({
    where: { year: 2027, ...(isOwner ? {} : { assignments: { some: { userId: user.id } } }) },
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
  const plans = raw.filter(plan => isOwner || plan.assignments.some(assignment => assignment.userId === user.id));
  const today = workspaceToday();
  const entries = plans.map(plan => {
    const tasks = visibleWorkspaceTasks(plan.milestones, user.id, isOwner);
    return { ...plan, tasks, stats: workspaceTaskSummary(tasks, today) };
  });
  const selected = department ? entries.find(plan => plan.ministryKey === department) : undefined;
  if (department && !selected) notFound();
  const all = workspaceTaskSummary(entries.flatMap(plan => plan.tasks), today);
  const metrics = selected?.stats ?? all;
  const absent = isOwner ? VISION_MINISTRIES.filter(ministry => !entries.some(plan => plan.ministryKey === ministry.key)) : [];
  const planHref = selected ? "/leadership/vision/" + encodeURIComponent(selected.id) : "";
  return (
    <main className="directory-page dw-page pb-24">
      <Link className="dw-back" href={selected ? root : "/leadership/vision"}>← {selected ? "All departments" : "Vision Center"}</Link>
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
          <h2>Ministry resources</h2>
          <div className="dw-links">
            <Link href={planHref}>Vision document <span>→</span></Link>
            <Link href={planHref + "?view=discussion"}>Discussion & feedback <span>→</span></Link>
            {isOwner && <Link href={"/leadership/vision/meeting?ministry=" + encodeURIComponent(selected.ministryKey)}>Meeting & calendar <span>→</span></Link>}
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
