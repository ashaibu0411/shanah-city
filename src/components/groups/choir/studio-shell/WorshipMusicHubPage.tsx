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
      <p className="worship-studio-lede">Setlists, recordings, and rehearsal room.</p>

      <Link href={"/groups/"+groupId+"/notes?contextType=song"} className="worship-studio-tile">My notes for a song or arrangement</Link>
      <div className="worship-music-hub-grid" role="list">
        <Link href={links.setlists} className="worship-studio-tile" role="listitem">
          <h3>Setlists</h3>
          <p>Songs, favorites, and library</p>
        </Link>
        <Link href={links.recordings} className="worship-studio-tile" role="listitem">
          <h3>Recordings</h3>
          <p>Mixes and part stems</p>
        </Link>
        <Link href={links.rehearsal} className="worship-studio-tile" role="listitem">
          <h3>Rehearsal Room</h3>
          <p>Practice segments and takes</p>
        </Link>
      </div>
    </WorshipStudioShell>
  );
}
