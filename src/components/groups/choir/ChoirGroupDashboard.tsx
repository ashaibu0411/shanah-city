"use client";

import { useCallback, useEffect, useState } from "react";
import type { ChoirHomeDashboard } from "@/lib/choir-dashboard-types";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { ChoirHomeWelcome } from "@/components/groups/choir/ChoirHomeWelcome";
import { ChoirHomePinnedAnnouncement } from "@/components/groups/choir/ChoirHomePinnedAnnouncement";
import { ChoirHomeTeamConversation } from "@/components/groups/choir/ChoirHomeTeamConversation";
import { ChoirHomeNextMoment } from "@/components/groups/choir/ChoirHomeNextMoment";
import { ChoirHomeAssignedMusic } from "@/components/groups/choir/ChoirHomeAssignedMusic";
import { WorshipStudioToolsGrid } from "@/components/groups/choir/WorshipStudioToolsGrid";
import { choirCalendarRehearsalsHref } from "@/lib/choir-calendar-links";
import { choirHomeQuickActionLinks } from "@/lib/choir-home-links";
import { ChoirAnnouncements } from "@/components/groups/choir/ChoirAnnouncements";
import { ChoirPreparationChecklist } from "@/components/groups/choir/ChoirPreparationChecklist";
import { ChoirWordForTeam } from "@/components/groups/choir/ChoirWordForTeam";
import { WorshipStudioShell } from "@/components/groups/choir/studio-shell/WorshipStudioShell";
import { choirTeamReadinessHref } from "@/lib/choir-team-readiness-links";
import "./choir-premium.css";

type ChoirGroupDashboardProps = {
  groupId: string;
  isLeader: boolean;
  onOpenCalendar: () => void;
  onOpenManage: () => void;
};

export function ChoirGroupDashboard({
  groupId,
  isLeader,
}: ChoirGroupDashboardProps) {
  const [home, setHome] = useState<ChoirHomeDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);

  const applyHomePayload = useCallback((homePayload: ChoirHomeDashboard) => {
    setHome(homePayload);
    setChecked(homePayload.preparationChecked ?? []);
    setError(null);
  }, []);

  const load = useCallback(
    (options?: { quiet?: boolean }) => {
      if (!options?.quiet) setLoading(true);
      fetch(`/api/groups/choir-home?groupId=${encodeURIComponent(groupId)}`, { credentials: "include" })
        .then(async (response) => {
          const data = await response.json();
          if (!response.ok || !data.home) {
            if (!options?.quiet) {
              setError(data.error ?? "Could not load choir home.");
              setHome(null);
            }
          } else {
            applyHomePayload(data.home);
          }
          if (!options?.quiet) setLoading(false);
        })
        .catch(() => {
          if (!options?.quiet) {
            setError("Could not load choir home.");
            setLoading(false);
          }
        });
    },
    [applyHomePayload, groupId],
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.location.hash.includes("weekly-preparation")) return;
    const el = document.getElementById("weekly-preparation");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [home]);

  useEffect(() => {
    function refreshQuietly() {
      if (document.visibilityState !== "visible") return;
      load({ quiet: true });
    }

    function onAvailabilityUpdated(event: Event) {
      const detail = (event as CustomEvent<{ groupId?: string }>).detail;
      if (detail?.groupId && detail.groupId !== groupId) return;
      refreshQuietly();
    }

    window.addEventListener("pageshow", refreshQuietly);
    window.addEventListener("focus", refreshQuietly);
    document.addEventListener("visibilitychange", refreshQuietly);
    window.addEventListener("shanah:choir-availability-updated", onAvailabilityUpdated);
    return () => {
      window.removeEventListener("pageshow", refreshQuietly);
      window.removeEventListener("focus", refreshQuietly);
      document.removeEventListener("visibilitychange", refreshQuietly);
      window.removeEventListener("shanah:choir-availability-updated", onAvailabilityUpdated);
    };
  }, [groupId, load]);

  async function updatePreparation(itemId: string, isChecked: boolean) {
    if (!home?.preparationPlanKey) return;
    const previous = checked;
    setChecked((current) =>
      isChecked
        ? current.includes(itemId)
          ? current
          : [...current, itemId]
        : current.filter((id) => id !== itemId),
    );
    const response = await fetch("/api/groups/choir-home", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "preparation",
        groupId: SHANAH_WORSHIP_GROUP_ID,
        planKey: home.preparationPlanKey,
        itemId,
        checked: isChecked,
      }),
    });
    const data = await response.json();
    if (response.ok) {
      setChecked(data.checked ?? []);
    } else {
      setChecked(previous);
    }
  }

  const quickLinks = choirHomeQuickActionLinks(groupId);
  const rehearsalsSeeAllHref = choirCalendarRehearsalsHref(groupId);
  const serviceCard = home?.assignment ?? home?.upcomingServicePreview ?? null;
  const setlistHref = serviceCard
    ? `/groups/${SHANAH_WORSHIP_GROUP_ID}/setlists?date=${encodeURIComponent(serviceCard.serviceDate)}&time=${encodeURIComponent(serviceCard.serviceTime)}`
    : quickLinks.setlists;

  if (loading) {
    return (
      <WorshipStudioShell groupId={groupId} activeTab="home" showSearchField>
        <p className="text-sm text-[var(--choir-muted)]">Loading worship home…</p>
      </WorshipStudioShell>
    );
  }

  if (error || !home) {
    return (
      <WorshipStudioShell groupId={groupId} activeTab="home" showSearchField>
        <p className="text-sm text-red-700">{error ?? "Unavailable."}</p>
        <button type="button" className="choir-setlist-manage-link mt-3" onClick={() => load()}>
          Retry
        </button>
      </WorshipStudioShell>
    );
  }

  return (
    <WorshipStudioShell groupId={groupId} activeTab="home" showSearchField>
      <div className="worship-studio-home space-y-4 pb-2" data-worship-home="studio-v2">
        {/* 3. Premium worship hero */}
        <ChoirHomeWelcome />

        {home.pinnedLeadershipAnnouncement ? (
          <ChoirHomePinnedAnnouncement announcement={home.pinnedLeadershipAnnouncement} />
        ) : null}

        {/* 4. Next rehearsal or service */}
        <ChoirHomeNextMoment
          rehearsal={home.rehearsal}
          assignment={home.assignment}
          upcomingPreview={home.upcomingServicePreview}
          calendarHref={rehearsalsSeeAllHref}
          setlistHref={setlistHref}
        />

        {/* 5. My Preparation */}
        <ChoirPreparationChecklist
          planKey={home.preparationPlanKey}
          checked={checked}
          needsAssistance={home.preparationNeedsAssistance}
          assistanceNote={home.preparationAssistanceNote}
          assistanceFocus={home.preparationAssistanceFocus}
          status={home.preparationStatus}
          setlistHref={quickLinks.setlists}
          recordingsHref={quickLinks.recordings}
          rehearsalHref={home.rehearsalRoomHref}
          compact
          onChange={updatePreparation}
          onAssistanceChange={async (input) => {
            if (!home.preparationPlanKey) return;
            await fetch("/api/groups/choir-home", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                action: "preparation_assistance",
                groupId: SHANAH_WORSHIP_GROUP_ID,
                planKey: home.preparationPlanKey,
                ...input,
              }),
            });
            load({ quiet: true });
          }}
        />

        {/* 6. Assigned music and recordings */}
        <ChoirHomeAssignedMusic
          assignment={home.assignment}
          setlistHref={setlistHref}
          recordingsHref={quickLinks.recordings}
          rehearsalHref={home.rehearsalRoomHref}
        />

        {/* 7. Compact Studio tools */}
        <WorshipStudioToolsGrid groupId={groupId} rehearsalHref={home.rehearsalRoomHref} />

        {/* 8. Team Readiness for authorized leaders */}
        {isLeader ? (
          <a
            href={choirTeamReadinessHref(groupId)}
            className="worship-leader-readiness-card block w-full px-4 py-3 text-left"
          >
            <p className="choir-section-label">Leadership</p>
            <p className="mt-1 text-base font-bold text-[var(--choir-heading)]">Team Readiness</p>
            <p className="mt-1 text-sm text-[var(--choir-muted)]">
              Preparation progress and pending members.
            </p>
          </a>
        ) : null}

        {/* 9. Compact Team Connect preview */}
        {home.canAccessTeamChat && home.chatContext ? (
          <ChoirHomeTeamConversation
            chatContext={home.chatContext}
            fullConversationHref={home.teamConnectChatHref}
            unreadCount={home.chatUnreadCount}
          />
        ) : null}

        {/* 10. Announcements */}
        <ChoirAnnouncements items={home.announcements} />

        {/* 11. Word for the Team */}
        <ChoirWordForTeam />
      </div>
    </WorshipStudioShell>
  );
}
