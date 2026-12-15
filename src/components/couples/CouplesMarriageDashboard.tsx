"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { MemberAvatarLink } from "@/components/auth/MemberAvatarLink";
import { CouplesLinkGate } from "@/components/couples/CouplesLinkGate";
import { CouplesActivityRow, CouplesLoadingSkeleton, CouplesPageHeader } from "@/components/couples/design-system";
import { CouplesSharedPortrait } from "@/components/couples/CouplesSharedPortrait";
import {
  CouplesIconChallenge,
  CouplesIconMemories,
  CouplesIconMilestones,
  CouplesIconStory,
} from "@/components/couples/CouplesHubHomeIcons";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import { powerCouplesGroupHubPath } from "@/lib/couples-hub-paths";
import { DASHBOARD_SECTIONS, type DashboardSectionId } from "@/lib/couple-dashboard-sections";
import { getMemberAvatarApiUrl } from "@/lib/avatar-utils";
import { getPublicDisplayName } from "@/lib/member-display-name";

type Activity = { id: string; label: string; href: string };
type Dashboard = {
  linked: boolean;
  pendingIncoming: boolean;
  partnerName: string;
  anniversaryDate: string | null;
  marriedLabel: string | null;
  countdownDays: number | null;
  activities: Activity[];
  loveSpace: { notes: number; studio: number; games: string; calendar: string };
  challenge: { title: string; prompt: string; mineCompleted: boolean; partnerCompleted: boolean; href: string } | null;
  nextPlan: { title: string; when: string; href: string; canAccept: boolean } | null;
  devotion: { title: string; href: string } | null;
  academy: { preparing: boolean; message: string; continueHref: string; continueTitle: string };
  layout: { order: DashboardSectionId[]; hidden: DashboardSectionId[] };
  isPowerCouplesMember: boolean;
};

function CoupleAvatarBubble({ userId, name, avatarUrl, updatedAt, className = "" }: { userId: string; name: string; avatarUrl?: string | null; updatedAt?: string | null; className?: string }) {
  const src = getMemberAvatarApiUrl(userId, avatarUrl ?? undefined, updatedAt ?? undefined);
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span className={`relative inline-flex h-11 w-11 shrink-0 overflow-hidden rounded-full ring-2 ring-[var(--couples-surface)] ${className}`}>
      {src && !failed ? (
        <Image src={src} alt="" fill className="object-cover" sizes="44px" onError={() => setFailed(true)} />
      ) : (
        <span className="flex h-full w-full items-center justify-center bg-[var(--couples-mocha)] text-sm font-semibold text-white">{initial}</span>
      )}
    </span>
  );
}

function whenLabel(value: string) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function SectionTitle({ children }: { children: string }) {
  return (
    <h3 className="couples-editorial-heading text-[1.25rem] leading-snug text-[var(--couples-text)]">
      {children}
    </h3>
  );
}

function challengeActionLabel(challenge: NonNullable<Dashboard["challenge"]>) {
  if (challenge.mineCompleted && challenge.partnerCompleted) return "Complete";
  if (challenge.mineCompleted) return "Continue";
  return "Begin";
}

export function CouplesMarriageDashboard({ backHref, onBack, embedded = false }: { backHref?: string; onBack?: () => void; embedded?: boolean }) {
  const { user, loading: authLoading } = useAuth();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerAvatarUrl, setPartnerAvatarUrl] = useState<string | null>(null);
  const [partnerUpdatedAt, setPartnerUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [arranging, setArranging] = useState(false);

  useEffect(() => {
    void fetch("/api/couples/dashboard", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not open Our Marriage.");
        setDashboard(data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open Our Marriage."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!dashboard?.linked) return;
    void fetch("/api/couple-link")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.link?.partnerId) return;
        setPartnerId(data.link.partnerId);
        setPartnerAvatarUrl(data.link.partnerAvatarUrl ?? null);
        setPartnerUpdatedAt(data.link.partnerUpdatedAt ?? null);
      })
      .catch(() => undefined);
  }, [dashboard?.linked]);

  async function saveLayout(next: { order: DashboardSectionId[]; hidden: DashboardSectionId[] } | { restore: true }) {
    const response = await fetch("/api/couples/dashboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not save this layout.");
      return;
    }
    setDashboard((current) => (current ? { ...current, layout: data.layout } : current));
  }

  const shellClass = embedded ? "couples-marriage-dashboard pb-28" : `${couplesHubPremium.page} couples-hub-typography min-h-full`;
  const order = dashboard?.layout.order ?? DASHBOARD_SECTIONS.map((item) => item.id);
  const hidden = new Set(dashboard?.layout.hidden ?? []);
  const partnerName = dashboard?.partnerName || "Spouse";

  const sections: Record<DashboardSectionId, ReactNode> = {
    challenge: dashboard?.challenge ? (
      <section className="rounded-[1.125rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] p-4">
        <div className="flex items-start gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--couples-blush)_12%,var(--couples-surface))] text-[var(--couples-midnight)]"
            aria-hidden
          >
            <CouplesIconChallenge />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-[var(--couples-blush)]">
              Today’s Love Challenge
            </p>
            <p className="couples-editorial-heading mt-1 text-[1.25rem] leading-snug">{dashboard.challenge.title}</p>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-[var(--couples-muted)]">{dashboard.challenge.prompt}</p>
            <p className="mt-2 text-sm text-[var(--couples-text)]">
              {dashboard.challenge.mineCompleted ? "You finished today’s practice." : "Yours is still open."}
              {dashboard.challenge.partnerCompleted ? " Your spouse has finished too." : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href={dashboard.challenge.href}
                className="inline-flex min-h-11 items-center rounded-full bg-[var(--couples-midnight)] px-5 text-sm font-semibold text-white"
              >
                {challengeActionLabel(dashboard.challenge)}
              </Link>
              <Link href={dashboard.challenge.href} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-[var(--couples-blush)]">
                Invite spouse
              </Link>
            </div>
          </div>
        </div>
      </section>
    ) : (
      <section className="rounded-[1.125rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] p-4">
        <SectionTitle>Today’s Love Challenge</SectionTitle>
        <p className="mt-2 text-sm text-[var(--couples-muted)]">Today’s practice will appear here when one is ready.</p>
        <Link href="/couples/marriage/daily" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--couples-midnight)]">
          Open Daily
        </Link>
      </section>
    ),
    "love-space": (
      <section>
        <SectionTitle>Your Love Space</SectionTitle>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[
            { href: "/couples/marriage/love-notes", title: "Love Notes", status: dashboard?.loveSpace.notes ? `${dashboard.loveSpace.notes} unread` : "" },
            { href: "/couples/marriage/love-studio", title: "Love Studio", status: dashboard?.loveSpace.studio ? `${dashboard.loveSpace.studio} new` : "" },
            { href: "/couples/marriage/games", title: "Couples Games", status: dashboard?.loveSpace.games ?? "" },
            { href: "/couples/marriage/calendar", title: "Shared Calendar", status: dashboard?.loveSpace.calendar ?? "" },
          ].map((tile) => (
            <Link key={tile.href} href={tile.href} className="flex min-h-[4.5rem] flex-col justify-center rounded-2xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 py-2">
              <span className="text-sm font-semibold text-[var(--couples-text)]">{tile.title}</span>
              {tile.status ? <span className="mt-1 text-xs text-[var(--couples-muted)]">{tile.status}</span> : null}
            </Link>
          ))}
        </div>
      </section>
    ),
    "make-time": (
      <section>
        <SectionTitle>Make Time for Love</SectionTitle>
        {dashboard?.nextPlan ? (
          <div className="mt-3">
            <p className="font-semibold text-[var(--couples-text)]">{dashboard.nextPlan.title}</p>
            {dashboard.nextPlan.when ? <p className="mt-1 text-sm text-[var(--couples-muted)]">{whenLabel(dashboard.nextPlan.when)}</p> : null}
            {dashboard.nextPlan.when && !Number.isNaN(new Date(dashboard.nextPlan.when).getTime()) ? (
              <p className="mt-1 text-sm text-[var(--couples-text)]">
                {Math.max(0, Math.ceil((new Date(dashboard.nextPlan.when).getTime() - Date.now()) / 86_400_000))} days away
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={dashboard.nextPlan.href} className="inline-flex min-h-11 items-center text-sm font-semibold">View plan</Link>
              {dashboard.nextPlan.canAccept ? <Link href={dashboard.nextPlan.href} className="inline-flex min-h-11 items-center text-sm font-semibold">Accept invitation</Link> : null}
              <Link href="/couples/marriage/date-night" className="inline-flex min-h-11 items-center text-sm font-semibold">Plan a new date</Link>
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <p className="text-sm leading-relaxed text-[var(--couples-muted)]">No date is on the calendar yet. Choose one together when you are ready.</p>
            <Link href="/couples/marriage/date-night" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold">Plan a Date</Link>
          </div>
        )}
      </section>
    ),
    grow: (
      <section>
        <SectionTitle>Grow Together in God</SectionTitle>
        <ul className="mt-2 divide-y divide-[var(--couples-border)]">
          <li>
            <Link href="/couples/marriage/growing" className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span>
                <span className="block text-sm font-semibold">Growing Together</span>
                <span className="block text-xs text-[var(--couples-muted)]">
                  One marriage. One altar. One purpose.
                </span>
              </span>
              <span aria-hidden>›</span>
            </Link>
          </li>
          <li>
            <Link href={dashboard?.devotion?.href ?? "/couples/marriage/devotionals"} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span>
                <span className="block text-sm font-semibold">Marriage Devotional</span>
                <span className="block text-xs text-[var(--couples-muted)]">{dashboard?.devotion ? dashboard.devotion.title : "A marriage devotional has not been published yet."}</span>
              </span>
              <span aria-hidden>›</span>
            </Link>
          </li>
          <li>
            <Link href={dashboard?.academy.continueHref || "/couples/marriage/academy"} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span>
                <span className="block text-sm font-semibold">Marriage Academy</span>
                <span className="block text-xs text-[var(--couples-muted)]">
                  {dashboard?.academy.preparing ? dashboard.academy.message : dashboard?.academy.continueTitle ? `Continue ${dashboard.academy.continueTitle}` : "Open the courses that are published."}
                </span>
              </span>
              <span aria-hidden>›</span>
            </Link>
          </li>
          <li>
            <Link href="/couples/marriage/prayer" className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span className="text-sm font-semibold">Our Prayer Altar</span>
              <span aria-hidden>›</span>
            </Link>
          </li>
        </ul>
      </section>
    ),
    future: (
      <section>
        <SectionTitle>Building Our Future</SectionTitle>
        <ul className="mt-2 grid grid-cols-2 gap-x-3">
          {[
            ["Shared Goals", "/couples/marriage/goals"],
            ["Marriage Check-ins", "/couples/marriage/check-in"],
            ["Gratitude Journal", "/couples/marriage/gratitude"],
            ["Love Language Profiles", "/couples/marriage/love-language"],
            ["Shared Memories", "/couples/marriage/memories"],
            ["Milestones", "/couples/marriage/memories"],
          ].map(([title, href]) => (
            <li key={title}>
              <Link href={href} className="flex min-h-11 items-center text-sm font-semibold">{title}</Link>
            </li>
          ))}
        </ul>
        <p className="text-xs leading-relaxed text-[var(--couples-muted)]">Private journal entries and reflections stay with the person who wrote them.</p>
      </section>
    ),
    stories: (
      <section>
        <SectionTitle>Our Love Stories</SectionTitle>
        <p className="mt-2 text-sm leading-relaxed text-[var(--couples-muted)]">A community of married couples. Your private marriage space stays private.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Link href="/couples/community/stories" className="inline-flex min-h-11 items-center text-sm font-semibold">Browse stories</Link>
          <Link href="/couples/community/stories/edit" className="inline-flex min-h-11 items-center text-sm font-semibold">Create or manage our profile</Link>
        </div>
      </section>
    ),
  };

  const content = (
    <>
      <CouplesPageHeader
        title="Our Marriage"
        backHref={onBack ? undefined : (backHref ?? powerCouplesGroupHubPath())}
        onBack={onBack}
        backLabel="Back to Power Couples"
        rightSlot={<MemberAvatarLink user={user} loading={authLoading} size="sm" className="!h-10 !w-10 ring-white/20" />}
      />
      <div className="mx-auto w-full max-w-lg px-[var(--couples-page-padding)] pt-4">
        <section className="rounded-[1.125rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] p-3 shadow-[var(--couples-shadow-card)]">
          <div className="flex items-start gap-3 px-1 pt-1">
            <div className="min-w-0 flex-1">
              <h2 className="couples-editorial-heading text-[1.375rem] leading-tight text-[var(--couples-text)]">
                Growing Together
              </h2>
              {dashboard?.linked && user ? (
                <p className="mt-1 text-[0.9375rem] font-medium leading-snug text-[var(--couples-text)]">
                  {getPublicDisplayName(user)} and {partnerName}
                </p>
              ) : (
                <p className="mt-1 text-sm leading-relaxed text-[var(--couples-muted)]">
                  Every day is another opportunity to love intentionally.
                </p>
              )}
              {dashboard?.marriedLabel ? (
                <p className="mt-1 text-[0.8125rem] text-[var(--couples-muted)]">Married {dashboard.marriedLabel}</p>
              ) : null}
              {dashboard?.countdownDays === 0 ? (
                <p className="mt-0.5 text-sm font-semibold text-[var(--couples-midnight)]">Today is your anniversary.</p>
              ) : null}
              {dashboard?.countdownDays != null && dashboard.countdownDays > 0 ? (
                <p className="mt-0.5 text-[0.8125rem] text-[var(--couples-muted)]">
                  Anniversary in {dashboard.countdownDays} {dashboard.countdownDays === 1 ? "day" : "days"}
                </p>
              ) : null}
              {dashboard?.linked && !dashboard.anniversaryDate ? (
                <Link href="/profile#spouse-account" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--couples-midnight)]">
                  Add your wedding date
                </Link>
              ) : null}
            </div>
            {dashboard?.linked && user && partnerId ? (
              <div className="flex shrink-0 items-center" aria-label={`You and ${partnerName}`}>
                <CoupleAvatarBubble userId={user.id} name={getPublicDisplayName(user)} avatarUrl={user.avatarUrl} updatedAt={user.updatedAt} className="z-10 !h-9 !w-9" />
                <CoupleAvatarBubble userId={partnerId} name={partnerName} avatarUrl={partnerAvatarUrl} updatedAt={partnerUpdatedAt} className="z-0 -ml-2 !h-9 !w-9" />
              </div>
            ) : null}
          </div>
          {dashboard?.linked ? (
            <div className="mt-3">
              <CouplesSharedPortrait />
            </div>
          ) : null}
          {dashboard?.linked ? (
            <div className="mt-2 grid grid-cols-3 gap-1">
              <Link href="/couples/marriage/memories" className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[0.75rem] font-semibold text-[var(--couples-midnight)]">
                <CouplesIconMemories className="h-4 w-4" />
                Memories
              </Link>
              <Link href="/couples/marriage/memories" className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[0.75rem] font-semibold text-[var(--couples-midnight)]">
                <CouplesIconMilestones className="h-4 w-4" />
                Milestones
              </Link>
              <Link href="/couples/community/stories/edit" className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-[0.75rem] font-semibold text-[var(--couples-midnight)]">
                <CouplesIconStory className="h-4 w-4" />
                Our Story
              </Link>
            </div>
          ) : null}
        </section>
        {error ? <p className="mt-4 text-sm" role="alert">{error}</p> : null}
        {loading ? <div className="mt-8"><CouplesLoadingSkeleton rows={4} /></div> : null}
        {!loading && dashboard && !dashboard.linked ? (
          <div className="mt-6"><CouplesLinkGate tone="sheet" pendingIncoming={dashboard.pendingIncoming} /></div>
        ) : null}
        {!loading && dashboard?.linked ? (
          <>
            {dashboard.activities.length > 0 ? (
              <section className="mt-7">
                <SectionTitle>For you now</SectionTitle>
                <div className="mt-2">
                  {dashboard.activities.map((item) => (
                    <CouplesActivityRow
                      key={item.id}
                      href={item.href}
                      title={item.label}
                      description="Open this next step together"
                    />
                  ))}
                </div>
              </section>
            ) : null}
            <div className="mt-8 space-y-8">
              {order.filter((id) => !hidden.has(id)).map((id) => (
                <div key={id}>{sections[id]}</div>
              ))}
            </div>
            <section className="mt-10 border-t border-[var(--couples-border)] pt-4">
              <button type="button" className="min-h-11 text-sm font-semibold" onClick={() => setArranging((open) => !open)}>
                {arranging ? "Close layout" : "Arrange this page"}
              </button>
              {arranging ? (
                <div className="mt-3 space-y-2">
                  <p className="text-sm text-[var(--couples-muted)]">These choices stay on your account. Your spouse keeps a separate layout. Pending actions stay visible.</p>
                  {order.map((id, index) => {
                    const label = DASHBOARD_SECTIONS.find((item) => item.id === id)?.label ?? id;
                    const isHidden = hidden.has(id);
                    return (
                      <div key={id} className="flex min-h-11 items-center gap-2">
                        <span className="min-w-0 flex-1 text-sm">{label}</span>
                        <button type="button" className="min-h-11 px-2 text-sm" disabled={index === 0} onClick={() => {
                          const next = [...order];
                          [next[index - 1], next[index]] = [next[index], next[index - 1]];
                          void saveLayout({ order: next, hidden: [...hidden] });
                        }}>Up</button>
                        <button type="button" className="min-h-11 px-2 text-sm" onClick={() => {
                          const nextHidden = isHidden ? [...hidden].filter((item) => item !== id) : [...hidden, id];
                          void saveLayout({ order, hidden: nextHidden });
                        }}>{isHidden ? "Show" : "Hide"}</button>
                      </div>
                    );
                  })}
                  <button type="button" className="min-h-11 text-sm font-semibold" onClick={() => void saveLayout({ restore: true })}>Restore the default layout</button>
                </div>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </>
  );

  if (embedded) return <div className={shellClass}>{content}</div>;
  return <div className={shellClass}><div className="mx-auto w-full max-w-lg">{content}</div></div>;
}
