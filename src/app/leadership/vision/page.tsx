import Link from "next/link";
import { redirect } from "next/navigation";
import { getVisionActor } from "@/lib/vision-center-access-server";
import { VisionCenterHub, type VisionCenterView } from "@/components/vision/VisionCenterHub";
import { VisionLeadershipNav } from "@/components/vision/VisionLeadershipNav";

export const dynamic = "force-dynamic";

export default async function VisionCenterPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; view?: string; comment?: string; assignment?: string }>;
}) {
  // Preserve links sent before dedicated pages existed, including existing push notifications.
  const { plan, view, comment, assignment } = await searchParams;
  if (plan) {
    const query = new URLSearchParams();
    if (typeof comment === "string") query.set("comment", comment);
    if (typeof assignment === "string") query.set("assignment", assignment);
    if (view === "discussion") query.set("view", view);
    redirect("/leadership/vision/" + encodeURIComponent(plan) + (query.size ? "?" + query.toString() : ""));
  }

  const { user, isOwner } = await getVisionActor();
  if (!user) redirect("/sign-in?next=/leadership/vision");
  const selectedView: VisionCenterView = view === "feedback" || view === "accountability" || view === "reports" ? view : "visions";
  const navView = selectedView === "reports" ? "reports" : "overview";
  return <>
    <div className="mx-auto max-w-5xl px-4 pt-4">
      <VisionLeadershipNav active={navView} />
      {isOwner && <div className="pt-3"><Link href="/leadership/vision/recordings" className="inline-flex rounded-lg border px-4 py-3 text-sm font-semibold">Meetings &amp; action steps →</Link></div>}
    </div>
    <VisionCenterHub owner={isOwner} view={selectedView} />
  </>;
}
