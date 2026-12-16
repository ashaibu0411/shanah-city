import Link from "next/link";
import {
  WorshipIconConnect,
  WorshipIconMusic,
  WorshipIconSchedule,
} from "@/components/groups/choir/studio-shell/WorshipStudioIcons";
import { choirAcademyHomeHref } from "@/lib/choir-academy-links";
import { choirHomeQuickActionLinks } from "@/lib/choir-home-links";
import { worshipStudioMusicLinks, worshipStudioMoreHref } from "@/lib/worship-studio-nav";

type WorshipStudioToolsGridProps = {
  groupId: string;
  rehearsalHref: string | null;
};

function ToolIcon({ children }: { children: React.ReactNode }) {
  return (
    <span className="worship-studio-tool-icon" aria-hidden>
      {children}
    </span>
  );
}

export function WorshipStudioToolsGrid({ groupId, rehearsalHref }: WorshipStudioToolsGridProps) {
  const quick = choirHomeQuickActionLinks(groupId);
  const music = worshipStudioMusicLinks(groupId);

  const tools = [
    { id: "setlists", label: "Setlists", href: music.setlists, icon: <WorshipIconMusic className="h-5 w-5" /> },
    { id: "recordings", label: "Recordings", href: music.recordings, icon: <WorshipIconMusic className="h-5 w-5" /> },
    {
      id: "rehearsal",
      label: "Rehearsal",
      href: rehearsalHref ?? music.rehearsal,
      icon: <WorshipIconMusic className="h-5 w-5" />,
    },
    {
      id: "schedule",
      label: "My Schedule",
      href: quick.mySchedule,
      icon: <WorshipIconSchedule className="h-5 w-5" />,
    },
    {
      id: "academy",
      label: "Academy",
      href: choirAcademyHomeHref(groupId),
      icon: <WorshipIconConnect className="h-5 w-5" />,
    },
    {
      id: "team",
      label: "Our Team",
      href: quick.worshipTeam,
      icon: <WorshipIconConnect className="h-5 w-5" />,
    },
  ];

  return (
    <section className="worship-studio-tools" aria-labelledby="worship-studio-tools-heading">
      <div className="worship-studio-tools-heading">
        <h2 id="worship-studio-tools-heading" className="choir-section-heading">
          Your Studio
        </h2>
        <Link href={worshipStudioMoreHref(groupId)} className="worship-studio-tools-all">
          View all
        </Link>
      </div>
      <div className="worship-studio-tools-grid">
        {tools.map((tool) => (
          <Link key={tool.id} href={tool.href} className="worship-studio-tool">
            <ToolIcon>{tool.icon}</ToolIcon>
            <span>{tool.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
