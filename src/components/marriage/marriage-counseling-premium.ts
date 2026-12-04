import { editorialPremium } from "@/components/app/editorial-premium";

export const marriagePremium = {
  /** Couple reading, lessons, journal, and hub. The app shell already supplies the 16px gutter. */
  page: "reading-page marriage-counseling-page min-w-0 w-full text-night-900 dark:text-sand-100",
  /** Counselor workspace, assignments, and other operational dashboards. */
  counselorDashboardPage:
    "directory-page marriage-c3m-dashboard min-w-0 w-full text-[#292219] dark:text-sand-100",
  counselorDashboardInset: "pb-40 sm:pb-28 pt-4 safe-bottom",
  /** Side-by-side compare and temperament snapshot. */
  comparePage:
    "directory-page marriage-counseling-page min-w-0 w-full text-night-900 dark:text-sand-100",
  inset: "pb-28 pt-2 safe-bottom",
  compareInset: "pb-28 pt-2 safe-bottom",
  hero: "min-w-0 border-b border-night-900/10 pb-4 text-night-900 dark:border-white/10 dark:text-sand-100",
  heroTitle:
    "font-display text-[clamp(1.75rem,4vw,2.15rem)] font-semibold leading-tight tracking-tight text-night-900 dark:text-sand-50",
  heroLead: "mt-2 text-base leading-[1.65] text-night-800 dark:text-sand-200",
  card: "reading-keep",
  cardMuted: "text-base leading-relaxed text-night-800 dark:text-sand-200",
  sectionLabel: "text-xs font-bold uppercase tracking-[0.2em] text-clay-700 dark:text-clay-300",
  primaryCta: `${editorialPremium.primaryButton} w-full min-h-[44px] justify-center py-3.5 text-sm font-semibold`,
  secondaryCta:
    "inline-flex w-full min-h-[44px] items-center justify-center rounded-full border border-night-900/12 bg-white px-4 py-3 text-sm font-semibold text-night-800 dark:border-white/15 dark:bg-[var(--color-bg-muted)] dark:text-sand-100",
  progressTrack: "h-2 overflow-hidden rounded-full bg-night-900/10 dark:bg-white/10",
  progressFill: "h-full rounded-full bg-clay-600",
  moduleRow:
    "flex w-full min-h-[44px] items-center gap-3 rounded-2xl border border-night-900/8 bg-white p-4 text-left transition active:scale-[0.99] dark:border-white/10 dark:bg-[var(--color-surface)]",
  questionCard: "reading-keep",
  optionBtn:
    "flex min-h-[44px] w-full items-center rounded-xl border border-night-900/10 px-4 py-3 text-left text-base leading-snug font-medium transition dark:border-white/12",
  optionActive: "border-clay-600 bg-clay-50 ring-2 ring-clay-500/30 dark:bg-clay-950/40",
  badgeAligned: "rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-900",
  badgeDifferent: "rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950",
  badgeTalk: "rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-950",
} as const;
