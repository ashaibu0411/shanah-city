import Link from "next/link";

/** Shared entry into the public church profile for app and web homepages. */
export function AboutShanahHomeLink({ compact = false }: { compact?: boolean }) {
  return (
      <section aria-label="Discover Shanah City" className={compact ? "home-about-banner" : "mx-auto my-8 w-full max-w-[1250px] px-5"}>
      <Link href="/about" style={{ background: "var(--sc-warm-surface, #fffdfb)", borderColor: "var(--sc-warm-border, #e8e2d8)", boxShadow: "none" }} className={`group flex min-w-0 flex-col border border-[#decdb0] bg-[#fffaf0] shadow-[0_8px_18px_rgba(23,41,65,0.08)] transition hover:border-[#c4a575] dark:border-white/10 dark:bg-[#0c1e37] sm:flex-row sm:items-center sm:justify-between ${compact ? "gap-3 rounded-2xl p-3.5" : "gap-4 rounded-2xl p-6 sm:p-7"}`}>
        <div className="min-w-0">
          <p style={{ color: "var(--sc-warm-accent, #c35b3d)" }} className="!text-[var(--sc-warm-accent)] text-xs font-bold uppercase tracking-[0.14em] text-[#84663e] dark:text-blue-200">Discover Shanah City</p>
          <h2 style={{ color: "var(--sc-warm-ink, #2d2418)", fontFamily: "var(--sc-brand-font, sans-serif)" }} className="!text-[var(--sc-warm-ink)] mt-2 font-display text-[22px] font-bold leading-[1.3] text-[#102f55] dark:text-white sm:text-2xl">Our Story, Our Faith, Our Purpose</h2>
          <p style={{ color: "var(--sc-warm-muted, #4a3d2e)" }} className="!text-[var(--sc-warm-muted)] mt-2 max-w-2xl text-[15px] leading-[1.65] text-[#42556b] dark:text-slate-200">Discover the faith that founded our church, the values that unite us, and our heart to serve our community.</p>
        </div>
        <span style={{ background: "var(--sc-warm-action, #a94b30)", color: "#fffdfb" }} className={`!bg-[var(--sc-warm-action)] !text-white inline-flex min-h-11 shrink-0 items-center justify-center bg-[#123d72] text-sm font-semibold text-white transition group-hover:bg-blue-800 ${compact ? "rounded-xl px-4 py-2" : "rounded-xl px-6 py-3"}`}>
          About us <span aria-hidden className="ml-2">→</span>
        </span>
      </Link>
    </section>
  );
}
