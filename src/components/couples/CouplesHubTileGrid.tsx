"use client";

import Link from "next/link";
import type { CouplesHubTile } from "@/lib/couples-hub-routes";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import {
  CouplesHomeGroupIcon,
  CouplesIconCalendar,
  CouplesIconChallenge,
  CouplesIconDateNight,
  CouplesIconDevotional,
  CouplesIconLoveNotes,
  CouplesIconMemories,
} from "@/components/couples/CouplesHubHomeIcons";

function toneClass(tone?: CouplesHubTile["tone"]) {
  return tone ? `couples-tile-tone-${tone}` : "";
}

function tileIcon(id: CouplesHubTile["id"]) {
  switch (id) {
    case "calendar":
      return <CouplesIconCalendar />;
    case "date-night":
      return <CouplesIconDateNight />;
    case "love-notes":
      return <CouplesIconLoveNotes />;
    case "devotionals":
      return <CouplesIconDevotional />;
    case "games":
      return <CouplesIconChallenge />;
    case "events":
    case "challenges":
      return <CouplesIconCalendar />;
    case "discussions":
    case "prayer":
    case "announcements":
    case "community":
      return <CouplesHomeGroupIcon className="h-5 w-5" />;
    case "resources":
      return <CouplesIconMemories />;
    default:
      return <CouplesIconDevotional />;
  }
}

export function CouplesHubTileGrid({
  tiles,
  locked,
  variant = "default",
  onActivateTile,
}: {
  tiles: CouplesHubTile[];
  locked?: boolean;
  variant?: "default" | "marriage" | "community-light";
  /** When set, tiles render as buttons and skip navigation (group hub community tiles). */
  onActivateTile?: (tile: CouplesHubTile) => void;
}) {
  const marriage = variant === "marriage";
  const communityLight = variant === "community-light";

  return (
    <div className={couplesHubPremium.tileGrid}>
      {tiles.map((tile) => {
        const disabled = locked && tile.requiresLink;
        const baseClass = marriage
          ? couplesHubPremium.tileMarriage
          : communityLight
            ? couplesHubPremium.tileCommunityLight
            : couplesHubPremium.tile;
        const className = `${baseClass} ${toneClass(tile.tone)} ${disabled ? "pointer-events-none opacity-50" : ""}`;

        const icon = (
          <span
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--couples-blush)_12%,var(--couples-surface))] text-[var(--couples-midnight)]"
            aria-hidden
          >
            {tileIcon(tile.id)}
          </span>
        );

        const inner = marriage ? (
          <>
            {icon}
            <p className={couplesHubPremium.tileTitleMarriage}>{tile.title}</p>
          </>
        ) : (
          <>
            {icon}
            <div>
              <p className={communityLight ? couplesHubPremium.tileTitleLight : couplesHubPremium.tileTitle}>
                {tile.title}
              </p>
              <p className={communityLight ? couplesHubPremium.tileSubtitleLight : couplesHubPremium.tileSubtitle}>
                {tile.subtitle}
              </p>
            </div>
          </>
        );

        if (disabled) {
          return (
            <div key={tile.id} className={className} aria-disabled="true">
              {inner}
            </div>
          );
        }

        if (onActivateTile) {
          return (
            <button
              key={tile.id}
              type="button"
              className={className}
              onClick={() => onActivateTile(tile)}
            >
              {inner}
            </button>
          );
        }

        return (
          <Link key={tile.id} href={tile.href} className={className}>
            {inner}
          </Link>
        );
      })}
    </div>
  );
}
