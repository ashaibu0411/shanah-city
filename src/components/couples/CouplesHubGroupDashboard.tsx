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
  CouplesIconCalendar,
  CouplesIconDateNight,
  CouplesIconDevotional,
  CouplesIconLoveNotes,
  CouplesIconStories,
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
  tone: "sage" | "blush" | "blue" | "lavender";
  icon: "calendar" | "date-night" | "love-notes" | "devotionals";
}[] = [
  { id: "calendar", title: "Our Calendar", tone: "blue", icon: "calendar" },
  { id: "date-night", title: "Date Night", tone: "blush", icon: "date-night" },
  { id: "love-notes", title: "Love Notes", tone: "lavender", icon: "love-notes" },
  { id: "devotionals", title: "Devotionals", tone: "sage", icon: "devotionals" },
];

function shortcutIcon(kind: (typeof HOME_MARRIAGE_SHORTCUTS)[number]["icon"]) {
  if (kind === "calendar") return <CouplesIconCalendar />;
  if (kind === "date-night") return <CouplesIconDateNight />;
  if (kind === "love-notes") return <CouplesIconLoveNotes />;
  return <CouplesIconDevotional />;
}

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
    }).filter(Boolean) as Array<(typeof HOME_MARRIAGE_SHORTCUTS)[number] & { href: string }>;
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
            className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-semibold text-[var(--couples-blush)] transition active:opacity-80"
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
    <div className="couples-hub-landing">
      <div className="px-[var(--couples-page-padding)] pt-4">
        <div className="mx-auto w-full max-w-[32rem] overflow-hidden rounded-[1.125rem] bg-[var(--couples-midnight)]">
          <div className="relative aspect-[16/10] w-full">
            <Image
              src={POWER_COUPLES_HERO_IMAGE}
              alt="Shanah City Power Couples"
              fill
              priority
              className="object-cover object-[center_28%]"
              sizes="(max-width: 32rem) 100vw, 32rem"
            />
          </div>
        </div>
        <h2 className="couples-editorial-heading mt-5 text-[1.875rem] leading-tight sm:text-[2rem]">
          Power Couples
        </h2>
        <p className="mt-1.5 max-w-[28rem] text-[0.9375rem] leading-relaxed text-[var(--couples-muted)]">
          Grow in faith. Love intentionally. Build together.
        </p>
        {overview?.hasActiveLink && overview.partnerName ? (
          <p className="mt-2 text-sm font-medium text-[var(--couples-blush)]">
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

      <div className="mt-6 flex flex-col gap-3 px-[var(--couples-page-padding)]">
        <CouplesFeatureCard
          variant="marriage"
          icon={<CouplesHomeLockHeartIcon />}
          title="Our Marriage"
          subtitle="Your private space to grow together"
          onClick={() => setHubView("modules")}
        />
        <section className="mt-1">
          <h3 className="font-[family-name:var(--font-couples-ui)] text-[0.8125rem] font-semibold uppercase tracking-[0.14em] text-[var(--couples-muted)]">
            Marriage shortcuts
          </h3>
          <div
            className="couples-hub-landing-scroll -mx-[var(--couples-page-padding)] mt-3 flex gap-3 overflow-x-auto px-[var(--couples-page-padding)] pb-1"
            role="list"
          >
            {marriageShortcutTiles.map((shortcut) => (
              <CouplesShortcutTile
                key={shortcut.id}
                title={shortcut.title}
                icon={shortcutIcon(shortcut.icon)}
                href={shortcut.href}
                tone={shortcut.tone}
              />
            ))}
          </div>
        </section>
      </div>

      <section className="mt-8 px-[var(--couples-page-padding)]">
        <Link
          href="/couples/community/stories"
          className="block overflow-hidden rounded-[1.125rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] shadow-[var(--couples-shadow-card)] transition active:scale-[0.99] motion-reduce:transition-none"
        >
          <div className="flex items-start gap-3 p-4">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--couples-blush)_12%,var(--couples-surface))] text-[var(--couples-midnight)]"
              aria-hidden
            >
              <CouplesIconStories className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-[family-name:var(--font-couples-display)] text-[1.25rem] font-semibold leading-snug text-[var(--couples-text)]">
                Our Love Stories
              </span>
              <span className="mt-1 block text-[0.875rem] leading-relaxed text-[var(--couples-muted)]">
                Celebrate marriages in the Power Couples community with shared photographs and stories both spouses approve.
              </span>
              <span className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--couples-midnight)]">
                Browse stories ›
              </span>
            </span>
          </div>
        </Link>
      </section>

      <div className="mt-6 px-[var(--couples-page-padding)]">
        <CouplesFeatureCard
          variant="community"
          icon={<CouplesHomeGroupIcon />}
          title="Couples Community"
          subtitle="Connect, encourage, and grow together"
          onClick={() => setHubView("community")}
        />
      </div>

      <section className="mt-8 px-[var(--couples-page-padding)]">
        <div className="flex items-end justify-between gap-3">
          <h2 className="couples-editorial-heading text-[1.375rem] leading-snug">
            Upcoming events
          </h2>
          <button
            type="button"
            className="shrink-0 pb-0.5 text-[0.8125rem] font-semibold text-[var(--couples-blush)] transition hover:text-[var(--couples-midnight)]"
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
              className="flex gap-3 rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] p-4 transition active:scale-[0.99] motion-reduce:transition-none"
            >
              <span
                className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[var(--couples-gold-light)] text-center"
                aria-hidden
              >
                <span className="text-[0.625rem] font-bold uppercase tracking-wide text-[var(--couples-midnight)]">
                  {parseEventDay(nextEvent)?.toLocaleDateString(undefined, { month: "short" })}
                </span>
                <span className="text-lg font-semibold leading-none text-[var(--couples-midnight)]">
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
            <div className="rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 py-6 text-center text-sm text-[var(--couples-muted)]">
              No upcoming events on the calendar yet.
              <button
                type="button"
                className="mt-2 block w-full text-sm font-semibold text-[var(--couples-midnight)]"
                onClick={() => onCommunityNavigate("calendar")}
              >
                Open group calendar
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="mt-8 px-[var(--couples-page-padding)]">
        <CouplesSectionHeading
          title="Marriage enrichment"
          description="Devotionals, Academy lessons, and Love Studio cards stay private to your marriage unless you choose to share."
        />
        <div className="mt-1 flex flex-col gap-2">
          <Link href="/couples/marriage/devotionals" className="flex min-h-11 items-center justify-between rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 text-sm font-semibold text-[var(--couples-text)]">
            Marriage devotionals <span aria-hidden>›</span>
          </Link>
          <Link href="/couples/marriage/academy" className="flex min-h-11 items-center justify-between rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 text-sm font-semibold text-[var(--couples-text)]">
            Marriage Academy <span aria-hidden>›</span>
          </Link>
          <Link href="/couples/marriage/love-studio" className="flex min-h-11 items-center justify-between rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 text-sm font-semibold text-[var(--couples-text)]">
            Love Studio <span aria-hidden>›</span>
          </Link>
        </div>
      </section>

      {onManage ? (
        <section className="mt-10 mb-2 px-[var(--couples-page-padding)]">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-[var(--couples-muted)]">
            Ministry management
          </p>
          <button
            type="button"
            onClick={onManage}
            className="mt-2 flex min-h-11 w-full items-center justify-between rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] px-4 py-3 text-left text-sm font-semibold text-[var(--couples-text)]"
          >
            Manage Power Couples
            <span aria-hidden>›</span>
          </button>
        </section>
      ) : null}

      {overview?.canManageMarriageMinistry ? (
        <section className="mx-[var(--couples-page-padding)] mt-4 mb-4 rounded-[1rem] border border-[var(--couples-border)] bg-[var(--couples-surface)] p-4">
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
