import Link from "next/link";
import { performanceActor } from "@/lib/vision-performance-server";
import { performancePath } from "@/lib/vision-performance";

/** Supplemental navigation only; the performance page and API repeat authorization. */
export async function MinistryPerformanceLink({ ministry }: { ministry: string }) {
  const actor = await performanceActor(ministry).catch(() => null);
  if (!actor?.allowed || (!actor.isOwner && !actor.plan)) return null;
  return <div className="mx-auto max-w-5xl px-4 pb-3">
    <Link className="inline-flex min-h-11 items-center rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={performancePath(ministry)}>Ministry performance &amp; monthly reporting <span aria-hidden="true" className="ml-2">→</span></Link>
  </div>;
}
