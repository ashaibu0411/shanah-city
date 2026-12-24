import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { performanceActor, readPerformance } from "@/lib/vision-performance-server";
import { MinistryPerformancePanel } from "@/components/vision/MinistryPerformancePanel";
import "../workspaces/department-workspace.css";
import "./performance.css";

export const dynamic = "force-dynamic";
export default async function VisionPerformancePage() {
  const actor = await performanceActor();
  if (!actor.user) redirect("/sign-in?next=%2Fleadership%2Fvision%2Fperformance");
  if (!actor.allowed) notFound();
  const data = await readPerformance(actor).catch(() => null);
  return <main className="directory-page dw-page pb-24">
    <Link className="dw-back" href={actor.isOwner ? "/leadership/vision/workspaces" : "/leadership/vision/workspaces?group=group-men-legacy"}>← {actor.isOwner ? "All departments" : "Men of Legacy workspace"}</Link>
    <header className="dw-header"><p className="dw-muted">{actor.isOwner ? "Pastoral oversight" : "Leadership workspace"}</p><h1>Men of Legacy performance</h1><p>2027 · Year of Expansion</p></header>
    {data ? <MinistryPerformancePanel initial={data}/> : <section className="dw-panel"><h2>Performance records unavailable</h2><p role="status">Please refresh to try again. No results have been assumed.</p></section>}
  </main>;
}
