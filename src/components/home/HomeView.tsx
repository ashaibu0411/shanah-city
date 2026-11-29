"use client";

import { useEffect, useState } from "react";
import { useAppShell } from "@/components/app/AppShellContext";
import { PremiumHomeDesktop } from "@/components/home/premium/PremiumHomeDesktop";
import { PremiumHomeMobile } from "@/components/home/premium/PremiumHomeMobile";
import { useUrgentAlertHighlight } from "@/components/home/useUrgentAlertHighlight";
import type { UrgentAlert } from "@/lib/urgent-alert-types";

import type { ChurchSocialImages } from "@/lib/facebook-church-media";
import type { HomeUpcomingEventRow } from "@/lib/home-upcoming-events";
import type { SermonVideo } from "@/lib/youtube-sermons-server";

type HomeViewProps = {
  publicPhotos?: string[];
  urgentAlerts: UrgentAlert[];
  churchImages: ChurchSocialImages;
  latestSermon?: SermonVideo | null;
  upcomingEventRows?: HomeUpcomingEventRow[];
};

export function HomeView({
  publicPhotos = [],
  urgentAlerts,
  churchImages,
  latestSermon = null,
  upcomingEventRows = [],
}: HomeViewProps) {
  const { isMobileApp } = useAppShell();
  const [layoutReady, setLayoutReady] = useState(false);
  const highlightAlertId = useUrgentAlertHighlight(urgentAlerts);

  useEffect(() => {
    setLayoutReady(true);
  }, []);

  const shared = {
    urgentAlerts,
    highlightAlertId,
    churchImages,
    latestSermon,
    upcomingEventRows,
  };

  if (!layoutReady) {
    return (
      <div
        className="min-h-[40vh] bg-[#061329]"
        aria-busy="true"
        aria-label="Loading home"
      />
    );
  }

  if (isMobileApp) {
    return <PremiumHomeMobile {...shared} latestSermon={latestSermon} />;
  }

  return <PremiumHomeDesktop publicPhotos={publicPhotos} {...shared} latestSermon={latestSermon} />;
}
