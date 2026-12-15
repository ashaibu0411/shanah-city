"use client";

import type { ReactNode } from "react";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";
import type { WorshipStudioTabId } from "@/lib/worship-studio-nav";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";

type WorshipStudioRouteFrameProps = {
  groupId?: string;
  activeTab: WorshipStudioTabId;
  title?: string;
  children: ReactNode;
};

/** Client frame so server route pages can wrap existing worship subpages in the Studio shell. */
export function WorshipStudioRouteFrame({
  groupId = SHANAH_WORSHIP_GROUP_ID,
  activeTab,
  title,
  children,
}: WorshipStudioRouteFrameProps) {
  return (
    <WorshipStudioShell groupId={groupId} activeTab={activeTab} title={title}>
      {children}
    </WorshipStudioShell>
  );
}
