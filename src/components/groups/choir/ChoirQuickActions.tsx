import Link from "next/link";
import {
  ChoirIconHeadphones,
  ChoirIconMusic,
} from "@/components/groups/choir/choir-icons";

type ChoirQuickActionsProps = {
  setlistsHref: string;
  recordingsHref: string;
  rehearsalRoomHref: string | null;
};

/** Music resources only — schedule/team/connect live elsewhere (no duplicate shortcuts). */
export function ChoirQuickActions({
  setlistsHref,
  recordingsHref,
  rehearsalRoomHref,
}: ChoirQuickActionsProps) {
  const tiles = [
    {
      key: "setlists",
      title: "Setlists",
      subtitle: "Songs & arrangements",
      icon: <ChoirIconMusic />,
      href: setlistsHref,
    },
    {
      key: "recordings",
      title: "Recordings",
      subtitle: "Library & uploads",
      icon: <ChoirIconHeadphones />,
      href: recordingsHref,
    },
    {
      key: "rehearsal",
      title: "Rehearsal room",
      subtitle: rehearsalRoomHref ? "Listen & practice" : "Coming soon",
      icon: <ChoirIconHeadphones />,
      href: rehearsalRoomHref,
      disabled: !rehearsalRoomHref,
    },
  ];

  return (
    <section aria-labelledby="choir-music-resources-title" className="choir-quick-actions">
      <div className="choir-quick-actions-heading">
        <div>
          <p className="choir-quick-actions-eyebrow">MUSIC</p>
          <h2 id="choir-music-resources-title" className="choir-quick-actions-title">
            Music resources
          </h2>
        </div>
        <span className="choir-quick-actions-count">3 tools</span>
      </div>
      <div className="choir-quick-actions-grid">
        {tiles.map((tile) => {
          const className = `choir-tile ${tile.disabled ? "opacity-55" : ""}`;
          if (tile.href && !tile.disabled) {
            return (
              <Link key={tile.key} href={tile.href} className={className}>
                <span className="choir-tile-icon" aria-hidden="true">
                  {tile.icon}
                </span>
                <span className="choir-tile-copy">
                  <span className="choir-tile-title">{tile.title}</span>
                  <span className="choir-tile-sub">{tile.subtitle}</span>
                </span>
                <span className="choir-tile-arrow" aria-hidden="true">
                  ›
                </span>
              </Link>
            );
          }
          return (
            <button key={tile.key} type="button" className={className} disabled={tile.disabled}>
              <span className="choir-tile-icon" aria-hidden="true">
                {tile.icon}
              </span>
              <span className="choir-tile-copy">
                <span className="choir-tile-title">{tile.title}</span>
                <span className="choir-tile-sub">{tile.subtitle}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
