import Link from "next/link";
import type { ChoirAssignmentView } from "@/lib/choir-dashboard-types";
import { WorshipIconMusic } from "@/components/groups/choir/studio-shell/WorshipStudioIcons";

type ChoirHomeAssignedMusicProps = {
  assignment: ChoirAssignmentView | null;
  setlistHref: string;
  recordingsHref: string;
  rehearsalHref: string | null;
};

/** Compact assigned music + recordings entry — homepage priority #6. */
export function ChoirHomeAssignedMusic({
  assignment,
  setlistHref,
  recordingsHref,
  rehearsalHref,
}: ChoirHomeAssignedMusicProps) {
  const songCount = assignment?.songCount ?? 0;

  return (
    <section className="worship-assigned-music" aria-labelledby="worship-assigned-music-heading">
      <h2 id="worship-assigned-music-heading" className="choir-section-heading">
        Assigned music
      </h2>
      <div className="worship-assigned-music-row">
        <Link href={setlistHref} className="worship-assigned-music-card">
          <span className="worship-assigned-music-icon" aria-hidden>
            <WorshipIconMusic className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="worship-assigned-music-title">Songs &amp; setlist</span>
            <span className="worship-assigned-music-meta">
              {songCount > 0
                ? `${songCount} song${songCount === 1 ? "" : "s"} this service`
                : "Open this week’s setlist"}
            </span>
          </span>
        </Link>
        <Link href={recordingsHref} className="worship-assigned-music-card">
          <span className="worship-assigned-music-icon" aria-hidden>
            <WorshipIconMusic className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="worship-assigned-music-title">Recordings</span>
            <span className="worship-assigned-music-meta">Mixes, stems &amp; parts</span>
          </span>
        </Link>
        {rehearsalHref ? (
          <Link href={rehearsalHref} className="worship-assigned-music-card">
            <span className="worship-assigned-music-icon" aria-hidden>
              <WorshipIconMusic className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="worship-assigned-music-title">Rehearsal room</span>
              <span className="worship-assigned-music-meta">Listen &amp; practice</span>
            </span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}
