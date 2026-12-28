import Link from "next/link";
import { performanceActor } from "@/lib/vision-performance-server";
import { performancePath } from "@/lib/vision-performance";

/** Supplemental navigation only; the performance page and API repeat authorization. */
export async function MinistryPerformanceLink({ ministry, variant = "default" }: { ministry: string; variant?: "default" | "kids" }) {
  const actor = await performanceActor(ministry).catch(() => null);
  if (!actor?.allowed || (!actor.isOwner && !actor.plan)) return null;
  // Kids uses its own fixed, scrollable shell. Render within that shell using
  // its existing secondary action tokens, not behind the full-screen surface.
  if (variant === "kids") return (
    <Link className="kids-secondary-link inline-flex items-center justify-center" href={performancePath(ministry)}>Ministry performance &amp; monthly reporting <span aria-hidden="true" className="ml-2">→</span></Link>
  );
  return <div className="mx-auto max-w-5xl px-4 pb-3">
    <Link className="inline-flex min-h-11 items-center rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={performancePath(ministry)}>Ministry performance &amp; monthly reporting <span aria-hidden="true" className="ml-2">→</span></Link>
  </div>;
}
