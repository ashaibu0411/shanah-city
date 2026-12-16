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
  subtitle?: string;
  children: ReactNode;
  searchHref?: string | null;
  showSearch?: boolean;
  /** Full-width search entry shown under the top bar (homepage). */
  showSearchField?: boolean;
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
  subtitle = "Worship Studio",
  children,
  searchHref = null,
  showSearch = true,
  showSearchField = false,
  exitHref = "/groups",
  exitLabel = "Back to Shanah City",
}: WorshipStudioShellProps) {
  const tabs = worshipStudioTabs(groupId);
  const resolvedSearch =
    searchHref ?? `/groups/${encodeURIComponent(groupId)}/search`;

  return (
    <div
      className="worship-studio-shell choir-group-home"
      data-worship-studio="true"
      data-worship-studio-revision="2"
    >
      <header className="worship-studio-topbar">
        <Link href={exitHref} className="worship-studio-icon-btn" aria-label={exitLabel}>
          <WorshipIconBack />
        </Link>
        <div className="worship-studio-title-block">
          <h1 className="worship-studio-title">{title}</h1>
          {subtitle ? <p className="worship-studio-subtitle">{subtitle}</p> : null}
        </div>
        {showSearch && !showSearchField ? (
          <Link href={resolvedSearch} className="worship-studio-icon-btn" aria-label="Search worship">
            <WorshipIconSearch />
          </Link>
        ) : (
          <span className="worship-studio-icon-btn worship-studio-icon-btn-spacer" aria-hidden />
        )}
      </header>

      {showSearchField ? (
        <div className="worship-studio-search-field-wrap">
          <Link href={resolvedSearch} className="worship-studio-search-field" aria-label="Search worship">
            <WorshipIconSearch className="h-4 w-4 shrink-0 opacity-70" />
            <span>Find songs, recordings, schedules…</span>
          </Link>
        </div>
      ) : null}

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
