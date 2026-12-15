"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CouplesCommunityFeedEmbedded } from "@/components/couples/CouplesCommunityFeedEmbedded";
import {
  CouplesFeatureCard,
  CouplesLoadingSkeleton,
  CouplesSecondaryButton,
  CouplesSectionHeading,
  CouplesShortcutTile,
} from "@/components/couples/design-system";
import {
  CouplesHomeGroupIcon,
  CouplesHomeLockHeartIcon,
} from "@/components/couples/CouplesHubHomeIcons";
import { CouplesMarriageDashboard } from "@/components/couples/CouplesMarriageDashboard";
import { CouplesHubTabRow } from "@/components/couples/CouplesHubTabRow";
import { CouplesHubTileGrid } from "@/components/couples/CouplesHubTileGrid";
import { CouplesLinkGate } from "@/components/couples/CouplesLinkGate";
import { couplesHubPremium, POWER_COUPLES_HERO_IMAGE } from "@/components/couples/couples-hub-premium";
import { couplesCommunityFeedPath } from "@/lib/couples-community-paths";
import { communityTileTarget } from "@/lib/couples-hub-paths";
import { couplesCommunityTiles, couplesMarriageTiles, type CouplesHubTile } from "@/lib/couples-hub-routes";
import type {
  CouplesHubCommunityTileId,
  CouplesHubMarriageTileId,
  CouplesHubOverview,
} from "@/lib/couples-hub-types";
import type { GroupDashboardQuickAction } from "@/lib/group-dashboard-types";
import type { PowerCouplesCommunitySection } from "@/lib/couples-hub-paths";
import { powerCouplesGroupSectionPath } from "@/lib/couples-hub-paths";
import { SHANAH_POWER_COUPLES_GROUP_ID } from "@/lib/church-groups";
import type { ChurchEvent } from "@/lib/types";

type CommunityTab = "discussions" | "events" | "resources";
export type CouplesHubDashboardView = "landing" | "modules" | "community";
type HubView = CouplesHubDashboardView;

const TAB_TILE_IDS: Record<CommunityTab, CouplesHubCommunityTileId[]> = {
  discussions: ["discussions", "prayer", "announcements"],
  events: ["events", "challenges"],
  resources: ["resources", "devotionals"],
};

const HOME_MARRIAGE_SHORTCUTS: {
  id: CouplesHubMarriageTileId;
  title: string;
  emoji: string;
  tone: "sage" | "blush" | "blue" | "lavender";
}[] = [
  { id: "calendar", title: "Our Calendar", emoji: "📅", tone: "blue" },
  { id: "date-night", title: "Date Night", emoji: "💕", tone: "blush" },
  { id: "love-notes", title: "Love Notes", emoji: "💌", tone: "lavender" },
  { id: "devotionals", title: "Devotionals", emoji: "📖", tone: "sage" },
];

function parseEventDay(event: ChurchEvent): Date | null {
  const raw = event.startsOn?.trim() || event.date?.trim();
  if (!raw) return null;
  const parsed = new Date(`${raw}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatEventPreview(event: ChurchEvent) {
  const day = parseEventDay(event);
  const dateLabel = day
    ? day.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
    : event.date || "Date TBA";
  const meta = [dateLabel, event.time].filter(Boolean).join(" · ");
  return { meta, location: event.location?.trim() };
}

export function CouplesHubGroupDashboard({
  joinSlot,
  onQuickAction,
  onCommunityNavigate,
  onHubViewChange,
  onManage,
}: {
  joinSlot?: React.ReactNode;
  onQuickAction?: (action: GroupDashboardQuickAction) => void;
  onCommunityNavigate: (target: PowerCouplesCommunitySection) => void;
  onHubViewChange?: (view: CouplesHubDashboardView) => void;
  onManage?: () => void;
}) {
  const [overview, setOverview] = useState<CouplesHubOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [communityTab, setCommunityTab] = useState<CommunityTab>("discussions");
  const [hubView, setHubViewState] = useState<HubView>("landing");

  function setHubView(view: HubView) {
    setHubViewState(view);
    onHubViewChange?.(view);
  }

  const [nextEvent, setNextEvent] = useState<ChurchEvent | null>(null);
  const [eventsLoading, setEventsLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/couples/hub")
      .then(async (response) => {
        const data = await response.json();
        if (response.ok) setOverview(data.overview ?? null);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    void fetch(`/api/events?groupId=${encodeURIComponent(SHANAH_POWER_COUPLES_GROUP_ID)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) return;
        const events = (data.events ?? []) as ChurchEvent[];
        const upcoming = events
          .filter((event) => event.published !== false)
          .map((event) => ({ event, day: parseEventDay(event) }))
          .filter((entry) => entry.day && entry.day >= today)
          .sort((a, b) => a.day!.getTime() - b.day!.getTime());
        setNextEvent(upcoming[0]?.event ?? null);
      })
      .catch(() => undefined)
      .finally(() => setEventsLoading(false));
  }, []);

  const locked = !overview?.hasActiveLink;

  const marriageShortcutTiles = useMemo(() => {
    const byId = new Map(couplesMarriageTiles.map((tile) => [tile.id, tile]));
    return HOME_MARRIAGE_SHORTCUTS.map((shortcut) => {
      const tile = byId.get(shortcut.id);
      return tile ? { ...shortcut, href: tile.href } : null;
    }).filter(Boolean) as Array<{
      id: CouplesHubMarriageTileId;
      title: string;
      emoji: string;
      tone: "sage" | "blush" | "blue" | "lavender";
      href: string;
    }>;
  }, []);

  const communityTiles = useMemo(() => {
    const ids = new Set(TAB_TILE_IDS[communityTab]);
    return couplesCommunityTiles
      .filter((tile) => ids.has(tile.id as CouplesHubCommunityTileId))
      .map((tile) => ({ ...tile, tone: "community" as const }));
  }, [communityTab]);

  function activateCommunityTile(tile: CouplesHubTile) {
    const target = communityTileTarget(tile.id as CouplesHubCommunityTileId);
    if (target === "overview") return;
    onCommunityNavigate(target);
  }

  if (hubView === "modules") {
    return <CouplesMarriageDashboard embedded onBack={() => setHubView("landing")} />;
  }

  if (hubView !== "landing") {
    const subTitle = "Couples Community";
    const subDescription = "Discussions, events, and resources with other couples.";

    return (
      <div className="couples-hub-subpage pb-28">
        <div className="px-[var(--couples-page-padding)] pt-1">
          <button
            type="button"
            className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-semibold text-[var(--couples-gold)] transition active:opacity-80"
            onClick={() => setHubView("landing")}
          >
            <span className="text-lg font-light" aria-hidden>‹</span>
            Power Couples home
          </button>
          <CouplesSectionHeading title={subTitle} description={subDescription} />
        </div>

        <section className="mt-1 pb-8">
            <div className="px-[var(--couples-page-padding)]">
              <CouplesHubTabRow
                variant="sheet"
                tabs={[
                  { id: "discussions", label: "Discussions" },
                  { id: "events", label: "Events" },
                  { id: "resources", label: "Resources" },
                ]}
                active={communityTab}
                onChange={setCommunityTab}
              />
            </div>
            {communityTab === "discussions" ? (
              <CouplesCommunityFeedEmbedded mode="discussions" onBack={() => setHubView("landing")} />
            ) : (
              <div className="mt-4 px-[var(--couples-page-padding)]">
                <CouplesHubTileGrid
                  tiles={communityTiles}
                  variant="community-light"
                  onActivateTile={activateCommunityTile}
                />
              </div>
            )}
            {communityTab === "discussions" ? (
              <div className="mt-4 flex flex-col gap-2 px-[var(--couples-page-padding)]">
                <CouplesSecondaryButton href={couplesCommunityFeedPath("prayer")}>
                  Prayer community
                </CouplesSecondaryButton>
                <CouplesSecondaryButton href={couplesCommunityFeedPath("announcements")}>
                  Announcements
                </CouplesSecondaryButton>
              </div>
            ) : null}
        </section>
      </div>
    );
  }

  const eventPreview = nextEvent ? formatEventPreview(nextEvent) : null;

  return (
    <div className="couples-hub-landing pb-28">
      <div className="px-[var(--couples-page-padding)] pt-3">
        <div className="mx-auto w-full max-w-[32rem] overflow-hidden rounded-[1.375rem] bg-[var(--couples-midnight)]">
          <Image
            src={POWER_COUPLES_HERO_IMAGE}
            alt="Shanah City Power Couples"
            width={935}
            height={1024}
            priority
            className="h-auto w-full"
            sizes="(max-width: 32rem) 100vw, 32rem"
          />
        </div>
        <h2 className="mt-4 font-[family-name:var(--font-couples-display)] text-[1.75rem] font-semibold leading-tight text-[var(--couples-text)]">
          Power Couples <span aria-hidden>♡</span>
        </h2>
        <p className="mt-1 text-[0.9375rem] leading-relaxed text-[var(--couples-muted)]">
          Grow in faith. Love intentionally. Build together.
        </p>
        {overview?.hasActiveLink && overview.partnerName ? (
          <p className="mt-2 text-sm font-medium text-[var(--couples-mocha)]">
            Linked with {overview.partnerName}
          </p>
        ) : null}
      </div>

      {joinSlot ? <div className="mt-4 px-[var(--couples-page-padding)]">{joinSlot}</div> : null}

      {!loading && locked ? (
        <div className="mt-4 px-[var(--couples-page-padding)]">
          <CouplesLinkGate tone="sheet" pendingIncoming={overview?.pendingIncomingInvite} />
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-3 px-[var(--couples-page-padding)]">
        {onManage ? (
          <button
            type="button"
            onClick={onManage}
            className="flex min-h-[4.25rem] w-full items-center gap-3 rounded-[1.25rem] border border-[var(--couples-gold)] bg-[var(--couples-surface)] px-4 py-3 text-left"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--couples-gold-light)] text-[var(--couples-mocha)]" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
                <circle cx="8" cy="9" r="2.2" stroke="currentColor" strokeWidth="1.75" />
                <circle cx="16" cy="9" r="2.2" stroke="currentColor" strokeWidth="1.75" />
                <path d="M4.5 17.5c.6-2 2.2-3 3.5-3s2.9 1 3.5 3M12.5 17.5c.6-2 2.2-3 3.5-3s2.9 1 3.5 3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-[family-name:var(--font-couples-display)] text-base font-semibold text-[var(--couples-mocha)]">
                Manage Power Couples
              </span>
              <span className="mt-0.5 block text-sm text-[var(--couples-muted)]">
                Members, leaders, announcements, and ministry settings
              </span>
            </span>
            <span className="text-[var(--couples-mocha)]" aria-hidden>›</span>
          </button>
        ) : null}
        <CouplesFeatureCard
          variant="marriage"
          icon={<CouplesHomeLockHeartIcon />}
          title="Our Marriage"
          subtitle="Your private space to grow together"
          onClick={() => setHubView("modules")}
        />
        <CouplesFeatureCard
          variant="community"
          icon={<CouplesHomeGroupIcon />}
          title="Couples Community"
          subtitle="Connect, encourage & grow together"
          onClick={() => setHubView("community")}
        />
        <Link href="/couples/community/stories" className="mt-3 flex min-h-11 items-center px-1 text-sm font-semibold text-[var(--couples-text)]">
          Our Love Stories
        </Link>
      </div>

      <section className="mt-5 px-[var(--couples-page-padding)]">
        <h2 className="font-[family-name:var(--font-couples-display)] text-[1.25rem] font-semibold text-[var(--couples-text)]">
          For Your Marriage
        </h2>
        <div
          className="couples-hub-landing-scroll -mx-[var(--couples-page-padding)] mt-4 flex gap-3 overflow-x-auto px-[var(--couples-page-padding)] pb-1"
          role="list"
        >
          {marriageShortcutTiles.map((shortcut) => (
            <CouplesShortcutTile
              key={shortcut.id}
              title={shortcut.title}
              icon={shortcut.emoji}
              href={shortcut.href}
              tone={shortcut.tone}
            />
          ))}
        </div>
      </section>

      <section className="mt-5 px-[var(--couples-page-padding)]">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-[family-name:var(--font-couples-display)] text-[1.25rem] font-semibold text-[var(--couples-text)]">
            Upcoming Couples Events
          </h2>
          <button
            type="button"
            className="shrink-0 pb-0.5 text-[0.8125rem] font-semibold text-[var(--couples-gold)] transition hover:text-[var(--couples-mocha)]"
            onClick={() => onCommunityNavigate("calendar")}
          >
            View all
          </button>
        </div>
        <div className="mt-3">
          {eventsLoading ? (
            <CouplesLoadingSkeleton rows={1} />
          ) : nextEvent && eventPreview ? (
            <Link
              href={powerCouplesGroupSectionPath("calendar")}
              className="flex gap-3 rounded-[var(--couples-radius-card)] bg-[var(--couples-surface)] p-4 transition active:scale-[0.99] motion-reduce:transition-none"
            >
              <span
                className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[var(--couples-gold-light)] text-center"
                aria-hidden
              >
                <span className="text-[0.625rem] font-bold uppercase tracking-wide text-[var(--couples-mocha)]">
                  {parseEventDay(nextEvent)?.toLocaleDateString(undefined, { month: "short" })}
                </span>
                <span className="text-lg font-semibold leading-none text-[var(--couples-mocha)]">
                  {parseEventDay(nextEvent)?.getDate()}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] font-semibold text-[var(--couples-text)]">
                  {nextEvent.title}
                </span>
                <span className="mt-0.5 block text-[0.8125rem] text-[var(--couples-muted)]">
                  {eventPreview.meta}
                </span>
                {eventPreview.location ? (
                  <span className="mt-0.5 block truncate text-xs text-[var(--couples-muted)]">
                    {eventPreview.location}
                  </span>
                ) : null}
              </span>
              <span className="self-center text-[var(--couples-muted)]" aria-hidden>›</span>
            </Link>
          ) : (
            <div className="rounded-[var(--couples-radius-card)] bg-[var(--couples-surface)] px-4 py-6 text-center text-sm text-[var(--couples-muted)]">
              No upcoming events on the calendar yet.
              <button
                type="button"
                className="mt-2 block w-full text-sm font-semibold text-[var(--couples-gold)]"
                onClick={() => onCommunityNavigate("calendar")}
              >
                Open group calendar
              </button>
            </div>
          )}
        </div>
      </section>

      {overview?.canManageMarriageMinistry ? (
        <section className="mx-[var(--couples-page-padding)] mt-8 mb-4 rounded-[var(--couples-radius-card)] bg-[var(--couples-surface)] p-4">
          <CouplesSectionHeading
            eyebrow="Ministry leaders"
            title="Marriage ministry tools"
            description="Publish marriage devotionals from the devotionals module or Manage."
          />
        </section>
      ) : null}
    </div>
  );
}
