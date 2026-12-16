"use client";

import Link from "next/link";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";
import { worshipStudioMoreLinks } from "@/lib/worship-studio-nav";

type WorshipMoreHubPageProps = {
  groupId: string;
  isLeader: boolean;
};

export function WorshipMoreHubPage({ groupId, isLeader }: WorshipMoreHubPageProps) {
  const links = worshipStudioMoreLinks(groupId, { isLeader });

  return (
    <WorshipStudioShell groupId={groupId} activeTab="more" title="More">
      <p className="worship-studio-lede">Team, academy, resources, and leadership tools.</p>

      <Link href={"/groups/"+groupId+"/notes"} className="worship-studio-tile"><h3>My Worship Notes</h3><p>Your private song, rehearsal, service, and reflection notebook</p></Link>
      <div className="worship-more-hub-list">
        {links.map((item) => (
          <Link key={item.id} href={item.href} className="worship-studio-tile">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
          </Link>
        ))}
      </div>
    </WorshipStudioShell>
  );
}
