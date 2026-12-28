import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { performanceActor, readPerformance } from "@/lib/vision-performance-server";
import { performancePath } from "@/lib/vision-performance";
import { MinistryPerformancePanel } from "@/components/vision/MinistryPerformancePanel";
import "../workspaces/department-workspace.css";
import "./performance.css";

export const dynamic = "force-dynamic";
export default async function VisionPerformancePage({ searchParams }: { searchParams: Promise<{ ministry?: string | string[] }> }) {
  const { ministry } = await searchParams;
  const actor = await performanceActor(ministry === undefined ? "men" : ministry);
  if (!actor.user) redirect("/sign-in?next=" + encodeURIComponent(performancePath(typeof ministry === "string" ? ministry : "men")));
  if (!actor.allowed || !actor.catalog) notFound();
  const catalog = actor.catalog;
  const data = await readPerformance(actor).catch(() => null);
  return <main className="directory-page dw-page pb-24">
    <Link className="dw-back" href={actor.isOwner ? "/leadership/vision/workspaces" : (catalog.workspacePath ?? "/leadership/vision/workspaces?group=" + encodeURIComponent(catalog.groupId))}>← {actor.isOwner ? "All departments" : catalog.title + " workspace"}</Link>
    <header className="dw-header"><p className="dw-muted">{actor.isOwner ? "Pastoral oversight" : "Leadership workspace"}</p><h1>{catalog.title} performance</h1><p>2027 · Year of Expansion</p></header>
    {data ? <MinistryPerformancePanel key={catalog.key} initial={data}/> : <section className="dw-panel"><h2>Performance records unavailable</h2><p role="status">Please refresh to try again. No results have been assumed.</p></section>}
  </main>;
}
