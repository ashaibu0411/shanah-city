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
      <p className="choir-section-label">Ministry tools</p>
      <h2 className="choir-section-heading" style={{ fontSize: "1.35rem", marginTop: "0.35rem" }}>
        More
      </h2>
      <p className="worship-studio-lede">Team, academy, resources, and leadership tools.</p>

      {links.map((item) => (
        <Link key={item.id} href={item.href} className="worship-studio-tile">
          <h3>{item.title}</h3>
          <p>{item.description}</p>
        </Link>
      ))}
    </WorshipStudioShell>
  );
}
