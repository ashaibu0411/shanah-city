"use client";

import { useEffect, useState } from "react";
import { useAppShell } from "@/components/app/AppShellContext";
import { BirthdayProfileReminder } from "@/components/birthday/BirthdayProfileReminder";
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
  /** From the request user agent, so a phone receives the home before JavaScript runs. */
  initialMobile?: boolean;
};

export function HomeView({
  publicPhotos = [],
  urgentAlerts,
  churchImages,
  latestSermon = null,
  upcomingEventRows = [],
  initialMobile = false,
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
  const mobile = layoutReady ? isMobileApp : initialMobile;

  if (mobile) {
    return (
      <>
        <BirthdayProfileReminder />
        <PremiumHomeMobile {...shared} latestSermon={latestSermon} />
      </>
    );
  }

  return (
    <>
      <BirthdayProfileReminder />
      <PremiumHomeDesktop publicPhotos={publicPhotos} {...shared} latestSermon={latestSermon} />
    </>
  );
}
