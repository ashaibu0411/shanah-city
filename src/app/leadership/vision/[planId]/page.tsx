import { notFound, redirect } from "next/navigation";
import { getVisionActor, canReadVision } from "@/lib/vision-center-access-server";
import { VisionCenterHub } from "@/components/vision/VisionCenterHub";
import { VisionAccessGate } from "@/components/vision/VisionAccessGate";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * A dedicated private page for each ministry vision.
 * Server authorization is checked before rendering, and the API checks again
 * before returning any plan details or accepting mutations.
 */
export default async function VisionPlanPage({
  params, searchParams,
}: {
  params: Promise<{ planId: string }>;
  searchParams: Promise<{ view?: string; comment?: string; assignment?: string }>;
}) {
  const { planId } = await params;
  const query = await searchParams;
  const commentId = typeof query.comment === "string" ? query.comment.slice(0, 120) : "";
  const assignmentId = typeof query.assignment === "string" ? query.assignment.slice(0, 120) : "";
  const discussion = query.view === "discussion" || Boolean(commentId);
  const nextQuery = new URLSearchParams();
  if (discussion) nextQuery.set("view", "discussion");
  if (commentId) nextQuery.set("comment", commentId);
  if (assignmentId) nextQuery.set("assignment", assignmentId);
  const nextPath = "/leadership/vision/" + encodeURIComponent(planId) + (nextQuery.size ? "?" + nextQuery.toString() : "");
  const { user, isOwner } = await getVisionActor();
  if (!user) redirect("/sign-in?next=" + encodeURIComponent(nextPath));
  if (!planId) notFound();
  const exists = await prisma.visionPlan.findUnique({ where: { id: planId }, select: { id: true } });
  if (!exists) notFound();
  if (!(await canReadVision(planId, user.id, isOwner))) return <VisionAccessGate signedInEmail={user.email} />;
  return <VisionCenterHub owner={isOwner} planId={planId} discussion={discussion} commentId={commentId} />;
}
