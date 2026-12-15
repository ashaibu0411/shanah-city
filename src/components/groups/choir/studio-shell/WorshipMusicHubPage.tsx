"use client";

import Link from "next/link";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";
import { worshipStudioMusicLinks } from "@/lib/worship-studio-nav";

type WorshipMusicHubPageProps = {
  groupId: string;
};

export function WorshipMusicHubPage({ groupId }: WorshipMusicHubPageProps) {
  const links = worshipStudioMusicLinks(groupId);

  return (
    <WorshipStudioShell groupId={groupId} activeTab="music" title="Music">
      <p className="choir-section-label">Practice &amp; repertoire</p>
      <h2 className="choir-section-heading" style={{ fontSize: "1.35rem", marginTop: "0.35rem" }}>
        Music
      </h2>
      <p className="worship-studio-lede">Setlists, recordings, and rehearsal room in one place.</p>

      <div className="worship-studio-seg" role="tablist" aria-label="Music sections">
        <Link href={links.overview} aria-current="page">
          Overview
        </Link>
        <Link href={links.setlists}>Setlists</Link>
        <Link href={links.recordings}>Recordings</Link>
        <Link href={links.rehearsal}>Rehearsal</Link>
      </div>

      <Link href={links.setlists} className="worship-studio-tile">
        <h3>Setlists</h3>
        <p>Current week · favorites · library</p>
      </Link>
      <Link href={links.recordings} className="worship-studio-tile">
        <h3>Recordings</h3>
        <p>Full mixes and vocal / instrumental parts</p>
      </Link>
      <Link href={links.rehearsal} className="worship-studio-tile">
        <h3>Rehearsal Room</h3>
        <p>Part practice, segments, and takes</p>
      </Link>
    </WorshipStudioShell>
  );
}
