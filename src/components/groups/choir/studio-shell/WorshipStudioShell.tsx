"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  WorshipIconBack,
  WorshipIconConnect,
  WorshipIconHome,
  WorshipIconMore,
  WorshipIconMusic,
  WorshipIconSchedule,
  WorshipIconSearch,
} from "@/components/groups/choir/studio-shell/WorshipStudioIcons";
import {
  type WorshipStudioTabId,
  worshipStudioTabs,
} from "@/lib/worship-studio-nav";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import "../choir-premium.css";
import "./worship-studio-shell.css";

type WorshipStudioShellProps = {
  groupId?: string;
  activeTab: WorshipStudioTabId;
  title?: string;
  children: ReactNode;
  searchHref?: string | null;
  showSearch?: boolean;
  exitHref?: string;
  exitLabel?: string;
};

const TAB_ICONS: Record<WorshipStudioTabId, (props: { className?: string }) => ReactNode> = {
  home: WorshipIconHome,
  music: WorshipIconMusic,
  schedule: WorshipIconSchedule,
  connect: WorshipIconConnect,
  more: WorshipIconMore,
};

export function WorshipStudioShell({
  groupId = SHANAH_WORSHIP_GROUP_ID,
  activeTab,
  title = "Shanah Worship",
  children,
  searchHref = null,
  showSearch = true,
  exitHref = "/groups",
  exitLabel = "Back to Shanah City",
}: WorshipStudioShellProps) {
  const tabs = worshipStudioTabs(groupId);
  const resolvedSearch =
    searchHref ?? `/groups/${encodeURIComponent(groupId)}/search`;

  return (
    <div className="worship-studio-shell choir-group-home" data-worship-studio="true">
      <header className="worship-studio-topbar">
        <Link href={exitHref} className="worship-studio-icon-btn" aria-label={exitLabel}>
          <WorshipIconBack />
        </Link>
        <h1 className="worship-studio-title">{title}</h1>
        {showSearch ? (
          <Link href={resolvedSearch} className="worship-studio-icon-btn" aria-label="Search worship">
            <WorshipIconSearch />
          </Link>
        ) : (
          <span className="worship-studio-icon-btn worship-studio-icon-btn-spacer" aria-hidden />
        )}
      </header>

      <main className="worship-studio-main">{children}</main>

      <nav className="worship-studio-tabs" aria-label="Shanah Worship">
        {tabs.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const active = tab.id === activeTab;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              className={active ? "worship-studio-tab worship-studio-tab-active" : "worship-studio-tab"}
              aria-current={active ? "page" : undefined}
            >
              <Icon className="h-5 w-5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
