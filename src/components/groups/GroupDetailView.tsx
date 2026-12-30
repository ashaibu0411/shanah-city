"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAppShell } from "@/components/app/AppShellContext";
import { GroupBandHeader } from "@/components/groups/GroupBandHeader";
import { GroupBandTabs } from "@/components/groups/GroupBandTabs";
import { GroupPremiumStackCard, GroupPremiumSectionLabel } from "@/components/groups/GroupPremiumUI";
import { groupsPremium } from "@/components/groups/groups-premium";
import { GroupDashboardPanel } from "@/components/groups/GroupDashboardPanel";
import { GroupInfoPanel } from "@/components/groups/GroupInfoPanel";
import { GroupManagePanel } from "@/components/groups/GroupManagePanel";
import { GroupChatPanel } from "@/components/groups/GroupChatPanel";
import { GroupPollsPanel } from "@/components/groups/GroupPollsPanel";
import { GroupCalendarPanel } from "@/components/calendar/GroupCalendarPanel";
import { LeaderReportForm } from "@/components/ministry-reports/LeaderReportForm";
import {
  CouplesHubGroupDashboard,
  type CouplesHubDashboardView,
} from "@/components/couples/CouplesHubGroupDashboard";
import { CouplesHubChrome } from "@/components/couples/CouplesHubDock";
import { CouplesHubGroupHeader } from "@/components/couples/CouplesHubGroupHeader";
import { CouplesHubHomeHeader } from "@/components/couples/CouplesHubHomeHeader";
import { CouplesHubTabRow } from "@/components/couples/CouplesHubTabRow";
import { couplesHubPremium } from "@/components/couples/couples-hub-premium";
import { CoupleEnrichmentPanel } from "@/components/groups/CoupleEnrichmentPanel";
import { CoupleMentorPanel } from "@/components/groups/CoupleMentorPanel";
import { CouplePrayerPanel } from "@/components/groups/CouplePrayerPanel";
import { GroupResourcesPanel } from "@/components/groups/GroupResourcesPanel";
import { Button, Card } from "@/components/ui";
import {
  groupHasEmbeddedCalendar,
  CARES_GROUP_ID,
  FOLLOW_UP_GROUP_ID,
  SHANAH_POWER_COUPLES_GROUP_ID,
  unavailabilityCalendarGroupForId,
} from "@/lib/church-groups";
import { groupHasMinistryHub } from "@/lib/group-ministry-hub-types";
import { YoungAdultsHubDashboard } from "@/components/groups/YoungAdultsHubDashboard";
import { GroupMinistryPrayerPanel } from "@/components/groups/GroupMinistryPrayerPanel";
import { isReportableMinistryGroup } from "@/lib/ministry-report-types";
import type { GroupDetail } from "@/lib/group-types";
import { isPrivateCaresGroup } from "@/lib/cares-workspace";
import type { GroupDashboardQuickAction } from "@/lib/group-dashboard-types";
import type { MinistryReadinessPublicPack } from "@/lib/ministry-readiness-types";
import { MinistryReadinessFlow } from "@/components/groups/MinistryReadinessFlow";
import { ChoirGroupDashboard } from "@/components/groups/choir/ChoirGroupDashboard";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import "@/components/groups/choir/choir-premium.css";

type DetailSection =
  | "overview"
  | "info"
  | "manage"
  | "chat"
  | "polls"
  | "report"
  | "calendar"
  | "resources"
  | "prayer"
  | "mentors"
  | "growth"
  | "guests";

type ManageScrollTarget = "members" | "invite" | "roster" | null;

export function GroupDetailView({
  initialGroup,
  initialSection = "overview",
  autoStartTraining = false,
  rosterDate,
  rosterTime,
}: {
  initialGroup: GroupDetail;
  initialSection?: DetailSection;
  autoStartTraining?: boolean;
  rosterDate?: string;
  rosterTime?: string;
}) {
  const router = useRouter();
  const { user, refresh, permissions } = useAuth();
  const { setMessagesImmersive, isMobileApp } = useAppShell();
  const [detail, setDetail] = useState(initialGroup);
  const [detailSection, setDetailSection] = useState<DetailSection>(initialSection);
  const [manageScrollTarget, setManageScrollTarget] = useState<ManageScrollTarget>(
    rosterDate || rosterTime ? "roster" : null,
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);
  const [readinessPack, setReadinessPack] = useState<MinistryReadinessPublicPack | null>(null);
  const [showReadinessFlow, setShowReadinessFlow] = useState(false);
  const [couplesHubView, setCouplesHubView] = useState<CouplesHubDashboardView>("landing");
  const hasMemberAccess = detail.isMember && !detail.trainingPending;

  useEffect(() => {
    setDetail(initialGroup);
  }, [initialGroup]);

  useEffect(() => {
    if (detailSection !== "overview") {
      setCouplesHubView("landing");
    }
  }, [detailSection]);

  useEffect(() => {
    setDetailSection(initialSection);
    if (initialSection === "manage" && (rosterDate || rosterTime)) {
      setManageScrollTarget("roster");
    }
  }, [initialSection, initialGroup.id, rosterDate, rosterTime]);

  useEffect(() => {
    const immersive = isMobileApp && detailSection === "chat" && hasMemberAccess && Boolean(user);
    setMessagesImmersive(immersive);
    if (immersive) {
      document.body.dataset.messagesImmersive = "true";
    } else {
      delete document.body.dataset.messagesImmersive;
    }
    return () => {
      setMessagesImmersive(false);
      delete document.body.dataset.messagesImmersive;
    };
  }, [detailSection, hasMemberAccess, user, isMobileApp, setMessagesImmersive]);

  useEffect(() => {
    if (!user || (detail.isMember && !detail.trainingPending)) {
      setReadinessPack(null);
      setShowReadinessFlow(false);
      return;
    }

    fetch(`/api/groups/readiness?groupId=${encodeURIComponent(detail.id)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        const pack = data?.pack ?? null;
        setReadinessPack(pack);
        if (detail.trainingPending && (pack?.requiredForRetraining || autoStartTraining)) {
          setShowReadinessFlow(true);
        }
      })
      .catch(() => {
        setReadinessPack(null);
      });
  }, [detail.id, detail.isMember, detail.trainingPending, user, autoStartTraining]);

  async function loadDetail(groupId: string) {
    const response = await fetch(`/api/groups?id=${encodeURIComponent(groupId)}`);
    const data = await response.json();
    if (response.ok) {
      setDetail(data.group ?? initialGroup);
    } else {
      setStatus(data.error ?? "Could not load group.");
    }
  }

  async function runAction(body: Record<string, unknown>) {
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok) {
      setStatus(data.error ?? "Something went wrong.");
      setStatusIsError(true);
      return false;
    }

    setStatusIsError(false);

    if (
      body.action === "join" ||
      body.action === "remove-member" ||
      body.action === "add-member" ||
      body.action === "require-training"
    ) {
      await refresh();
    }

    const groupId = body.groupId ? String(body.groupId) : detail.id;
    await loadDetail(groupId);
    router.refresh();
    return true;
  }

  const showEmbeddedCalendar =
    hasMemberAccess && groupHasEmbeddedCalendar(detail);
  const showLeaderReport =
    (detail.isAdmin || detail.isAssistantLeader) &&
    isReportableMinistryGroup({ id: detail.id, name: detail.name, category: detail.category });
  const isPowerCouplesGroup = detail.id === SHANAH_POWER_COUPLES_GROUP_ID;
  const isYoungAdultsHubGroup = groupHasMinistryHub(detail.id);
  const isFollowUpGroup = detail.id === FOLLOW_UP_GROUP_ID;
  const isChoirGroup = detail.id === SHANAH_WORSHIP_GROUP_ID;
  const showChoirHome =
    isChoirGroup && hasMemberAccess && detailSection === "overview" && !detail.trainingPending;
  const groupLeaders = useMemo(
    () =>
      detail.members.filter(
        (member) => member.isAdmin || member.isCreator || member.isAssistantLeader,
      ),
    [detail.members],
  );
  const leaderNames = groupLeaders.map((leader) => leader.name);

  const isCaresGroup = detail.id === CARES_GROUP_ID;
  // Cares oversight is independent of joining the roster. Keep the existing
  // non-member override for every other group, and do not elevate assistants
  // to leader-assignment authority merely because they can manage members.
  const privateCares = isPrivateCaresGroup(detail);
  const caresOverseerOverride = privateCares && detail.canOverseeCares === true;
  const siteAdminGroupOverride =
    !detail.isMember &&
    (privateCares ? caresOverseerOverride : (permissions.canManageAdmin || Boolean(detail.canAdminister)));
  const canManageMembers =
    Boolean(user) &&
    (detail.isAdmin || detail.isAssistantLeader || siteAdminGroupOverride || caresOverseerOverride);
  const canManageLeadership =
    Boolean(user) && (detail.isAdmin || siteAdminGroupOverride || caresOverseerOverride);
  const caresNeedsOnboarding = isCaresGroup && (detail.members.length === 0 || !detail.members.some((member) => member.isAdmin));
  const isSiteAdminManaging = siteAdminGroupOverride;
  const showManageTab =
    (canManageMembers || isSiteAdminManaging) && !detail.trainingPending;
  const showInfoTab = hasMemberAccess || (isFollowUpGroup && permissions.canManageAdmin);

  const detailTabs = useMemo(() => {
    const tabs: { id: DetailSection; label: string }[] = [];

    if (detail.trainingPending) {
      tabs.push({ id: "overview", label: "Training" });
      return tabs;
    }

    if (isPowerCouplesGroup && user) {
      tabs.push({ id: "overview", label: "Home" });
    } else if (hasMemberAccess || (isFollowUpGroup && permissions.canManageAdmin)) {
      tabs.push({ id: "overview", label: "Dashboard" });
    }
    if (showInfoTab) {
      tabs.push({ id: "info", label: "Info" });
    }
    if (showManageTab) {
      tabs.push({ id: "manage", label: "Manage" });
    }
    if (showLeaderReport) tabs.push({ id: "report", label: "Report" });
    if (showEmbeddedCalendar) tabs.push({ id: "calendar", label: "Events" });
    if (isYoungAdultsHubGroup && hasMemberAccess) {
      tabs.push({ id: "prayer", label: "Prayer" });
    }
    if (isPowerCouplesGroup && hasMemberAccess) {
      tabs.push(
        { id: "resources", label: "Resources" },
        { id: "prayer", label: "Prayer" },
        { id: "mentors", label: "Mentors" },
        { id: "growth", label: "Growth" },
      );
    }
    if (hasMemberAccess) {
      tabs.push({ id: "polls", label: "Polls" });
    }

    return tabs;
  }, [
    showEmbeddedCalendar,
    showLeaderReport,
    isPowerCouplesGroup,
    isYoungAdultsHubGroup,
    hasMemberAccess,
    detail.trainingPending,
    showInfoTab,
    showManageTab,
    user,
  ]);

  const powerCouplesNavTabs = useMemo(() => {
    if (!isPowerCouplesGroup) return [];
    const allowed = new Set<DetailSection>([
      "overview",
      "resources",
      "prayer",
      "mentors",
      "growth",
      "manage",
    ]);
    return detailTabs
      .filter((tab) => allowed.has(tab.id))
      .map((tab) => ({
        id: tab.id,
        label: tab.id === "overview" ? "Couples Hub" : tab.label,
      }));
  }, [detailTabs, isPowerCouplesGroup]);

  useEffect(() => {
    if (detailTabs.length === 0) return;
    // Chat is opened from the header / dashboard, not the tab bar.
    if (detailSection === "chat") return;
    if (!detailTabs.some((tab) => tab.id === detailSection)) {
      setDetailSection(detailTabs[0].id);
    }
  }, [detailTabs, detailSection]);

  function openManageSection(target: ManageScrollTarget = "members") {
    setManageScrollTarget(target);
    setDetailSection("manage");
  }

  function openInfoSection() {
    setDetailSection("info");
  }

  function handleDashboardQuickAction(action: GroupDashboardQuickAction) {
    if (action.action === "chat") {
      setDetailSection("chat");
      return;
    }
    if (action.action === "calendar") {
      setDetailSection("calendar");
      return;
    }
    if (action.action === "report") {
      setDetailSection("report");
      return;
    }
    if (action.action === "guests") {
      router.push("/follow-up");
      return;
    }
    if (action.action === "invite") {
      openManageSection("invite");
      return;
    }
    if (action.action === "roster") {
      openManageSection("roster");
      return;
    }
    if (action.action === "prayer") {
      setDetailSection("prayer");
    }
  }

  function handleReadinessCompleted(requiresLeaderApproval: boolean) {
    setShowReadinessFlow(false);
    if (readinessPack) {
      setReadinessPack({
        ...readinessPack,
        completed: true,
        completedAt: new Date().toISOString(),
        requiredForRetraining: false,
      });
    }

    if (detail.trainingPending) {
      void refresh();
      void loadDetail(detail.id).then(() => {
        setStatus(`Training complete. You now have full access to ${detail.name}.`);
      });
      return;
    }

    runAction({ action: "join", groupId: detail.id }).then((ok) => {
      if (!ok) return;
      if (requiresLeaderApproval) {
        setStatus(`Readiness complete. Your request to join ${detail.name} is pending leader approval.`);
      } else {
        setStatus(`You joined ${detail.name}.`);
      }
    });
  }

  function handleJoinClick() {
    if (readinessPack?.requiredForSelfJoin) {
      setShowReadinessFlow(true);
      return;
    }
    runAction({ action: "join", groupId: detail.id }).then((ok) => {
      if (ok) setStatus(`You joined ${detail.name}.`);
    });
  }

  if (detailSection === "chat" && hasMemberAccess && user) {
    return (
      <>
        {isPowerCouplesGroup ? <CouplesHubChrome /> : null}
        <GroupChatPanel
        groupId={detail.id}
        groupName={detail.name}
        groupCategory={detail.category}
        groupIconUrl={detail.iconUrl}
        groupUpdatedAt={detail.updatedAt}
        userId={user.id}
        memberCount={detail.members.length}
        participants={detail.members.map((member) => ({
          id: member.id,
          name: member.name,
          isLeader: member.isAdmin || member.isAssistantLeader,
          subtitle: member.isAdmin
            ? "Leader"
            : member.isAssistantLeader
              ? "Assistant leader"
              : undefined,
        }))}
        onBack={() => setDetailSection("overview")}
      />
      </>
    );
  }

  const joinSlot = !user ? (
    <Button href={`/sign-in?next=/groups/${detail.id}`} className="w-full">
      Sign in to join
    </Button>
  ) : !detail.isMember ? (
    isSiteAdminManaging ? (
      <div className="space-y-3">
        {isFollowUpGroup && <Button href="/follow-up" className="w-full">Open Follow-Up Ministry</Button>}
        {isPowerCouplesGroup ? null : (
          <div className="space-y-2">
            <p className="rounded-xl bg-sand-100 px-3 py-2 text-sm text-night-800 dark:bg-[var(--color-bg-muted)] dark:text-sand-200">
              {caresNeedsOnboarding
                ? "No leadership or membership has been assigned. Open Manage to add the first member, then assign a leader. Shanah Cares stays private and hidden from signup."
                : "Open Manage to add members and assign a group leader."}
            </p>
            {isCaresGroup ? (
              <Button className="w-full" onClick={() => openManageSection("members")}>
                Open Manage
              </Button>
            ) : null}
          </div>
        )}
      </div>
    ) : (
      <div className="space-y-2">
        <Button
          className="w-full"
          disabled={busy}
          onClick={handleJoinClick}
        >
          {readinessPack?.requiredForSelfJoin
            ? "Before you serve"
            : readinessPack?.requiresLeaderApproval && readinessPack.completed
              ? "Request to join"
              : "Join group"}
        </Button>
        {readinessPack ? (
          <p className="text-center text-xs leading-relaxed text-night-500">
            Already on this team? Ask your leader to add you — no training required.
          </p>
        ) : null}
      </div>
    )
  ) : null;

  const defaultSectionForTabs =
    detailTabs.find((tab) => tab.id === detailSection)?.id ??
    detailTabs[0]?.id ??
    "overview";

  const powerCouplesHubHome = isPowerCouplesGroup && detailSection === "overview";
  const showPowerCouplesHomeHeader =
    powerCouplesHubHome && couplesHubView === "landing";

  const powerCouplesPageClass = `${couplesHubPremium.page} couples-hub-typography min-h-full overflow-x-hidden`;
  const standardGroupPageClass = showChoirHome ? "min-w-0" : [
    groupsPremium.page,
    "overflow-hidden",
    // Cares keeps a bounded, consistent group card on both SSR and mobile.
    // The mobile shell's initial client value may differ from the server;
    // negative margins also exceed the phone shell's 14px horizontal inset.
    isCaresGroup
      ? "max-w-full rounded-[1.5rem] border border-night-900/8 shadow-[0_8px_32px_rgba(15,23,42,0.06)]"
      : isMobileApp
        ? "-mx-4 -mt-4"
        : "rounded-[1.5rem] border border-night-900/8 shadow-[0_8px_32px_rgba(15,23,42,0.06)]",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={isPowerCouplesGroup ? powerCouplesPageClass : standardGroupPageClass}>
      {isChoirGroup && !showChoirHome ? <Button href="/groups">Back to groups</Button> : null}
      {isPowerCouplesGroup ? <CouplesHubChrome /> : null}
      {isPowerCouplesGroup ? (
        showPowerCouplesHomeHeader ? (
          <CouplesHubHomeHeader />
        ) : powerCouplesHubHome ? null : (
          <CouplesHubGroupHeader
            showChat={Boolean(hasMemberAccess && user)}
            onChatClick={() => setDetailSection("chat")}
            onInfoClick={showInfoTab ? openInfoSection : undefined}
            showManage={showManageTab}
            onManageClick={() => setDetailSection("manage")}
            onHubClick={() => setDetailSection("overview")}
            hubIsActive={detailSection === "overview"}
          />
        )
      ) : showChoirHome ? null : (
        <GroupBandHeader
          group={detail}
          showChatAction={Boolean(hasMemberAccess && user)}
          onMembersClick={showInfoTab ? openInfoSection : () => openManageSection("members")}
          onInviteClick={canManageMembers ? () => openManageSection("invite") : undefined}
          onChatClick={() => setDetailSection("chat")}
          joinSlot={joinSlot}
        />
      )}

      {user &&
      detailTabs.length > 0 &&
      isPowerCouplesGroup &&
      detailSection !== "chat" &&
      !powerCouplesHubHome ? (
        <div className="px-2 pb-2">
          <CouplesHubTabRow
            tabs={powerCouplesNavTabs}
            active={defaultSectionForTabs}
            onChange={(id) => {
              setDetailSection(id as DetailSection);
              if (id !== "manage") {
                setManageScrollTarget(null);
              }
            }}
          />
        </div>
      ) : null}

      {user && detailTabs.length > 0 && !isPowerCouplesGroup && !showChoirHome ? (
        <GroupBandTabs
          tabs={detailTabs}
          activeId={defaultSectionForTabs}
          onChange={(id) => {
            setDetailSection(id as DetailSection);
            if (id !== "manage") {
              setManageScrollTarget(null);
            }
          }}
        />
      ) : null}

      {!isPowerCouplesGroup && !detail.isMember && user && !isSiteAdminManaging ? (
        <div className={groupsPremium.pageInset}>
          <GroupPremiumStackCard>
            <GroupPremiumSectionLabel>About</GroupPremiumSectionLabel>
            <p className="mt-3 text-sm leading-relaxed text-night-700">{detail.description}</p>
          </GroupPremiumStackCard>
        </div>
      ) : null}

      <div
        className={`${
          isPowerCouplesGroup
            ? powerCouplesHubHome
              ? ""
              : couplesHubPremium.inset
            : showChoirHome
              ? "px-0 pb-0 pt-0"
              : groupsPremium.pageInset
        } ${showChoirHome ? "" : "space-y-4"}`}
      >
        {isPowerCouplesGroup && !powerCouplesHubHome && user ? (
          <button
            type="button"
            className={`${couplesHubPremium.sheetPrimaryCta} mb-4 !py-3`}
            onClick={() => setDetailSection("overview")}
          >
            ← Back to Couples Hub home
          </button>
        ) : null}
        {isCaresGroup && isSiteAdminManaging && !hasMemberAccess && user && detailSection === "overview" ? (
          <GroupPremiumStackCard>
            <GroupPremiumSectionLabel>Shanah Cares onboarding</GroupPremiumSectionLabel>
            <p className="mt-3 text-sm leading-relaxed text-night-700 dark:text-sand-200">
              {caresNeedsOnboarding
                ? "This private outreach team has no assigned leadership yet. Add the first member, then promote a leader or assistant. Do not add beneficiary records here."
                : "You can administer this private group without joining it. Membership stays hidden from signup."}
            </p>
            <Button className="mt-4 w-full" onClick={() => openManageSection("members")}>
              Open Manage
            </Button>
          </GroupPremiumStackCard>
        ) : null}

        {detail.trainingPending && user && !showReadinessFlow ? (
          <GroupPremiumStackCard>
            <GroupPremiumSectionLabel>Before you serve</GroupPremiumSectionLabel>
            <p className="mt-3 text-sm leading-relaxed text-night-700">
              Your leader assigned you to complete Before You Serve training. Group chat, rosters,
              polls, and other team tools unlock after you pass the quiz.
            </p>
            <Button className="mt-4 w-full" onClick={() => setShowReadinessFlow(true)}>
              Start training
            </Button>
            <p className="mt-3 text-xs text-night-500">
              Open Groups → {detail.name} anytime to finish this training.
            </p>
          </GroupPremiumStackCard>
        ) : null}

        {user && showReadinessFlow && readinessPack && (!detail.isMember || detail.trainingPending) ? (
          <MinistryReadinessFlow
            groupId={detail.id}
            pack={readinessPack}
            onCompleted={handleReadinessCompleted}
            onCancel={() => setShowReadinessFlow(false)}
          />
        ) : null}

        {detailSection === "polls" && hasMemberAccess && user ? (
          <GroupPollsPanel groupId={detail.id} groupName={detail.name} isAdmin={detail.isAdmin} />
        ) : detailSection === "report" && showLeaderReport && user ? (
          <LeaderReportForm embedded groupId={detail.id} groupName={detail.name} />
        ) : detailSection === "calendar" && showEmbeddedCalendar && user ? (
          <GroupCalendarPanel
            groupId={detail.id}
            groupLabel={detail.name}
            signInNextUrl={`/groups/${detail.id}?calendar=1`}
            showWorshipPlanner={permissions.canAccessWorshipPlanner}
            unavailabilityGroup={unavailabilityCalendarGroupForId(detail.id)}
          />
        ) : detailSection === "resources" && isPowerCouplesGroup && hasMemberAccess && user ? (
          <GroupResourcesPanel
            groupId={detail.id}
            isLeader={detail.isAdmin || detail.isAssistantLeader || siteAdminGroupOverride}
          />
        ) : detailSection === "prayer" && isYoungAdultsHubGroup && hasMemberAccess && user ? (
          <GroupMinistryPrayerPanel groupId={detail.id} groupLabel={detail.name} />
        ) : detailSection === "prayer" && isPowerCouplesGroup && hasMemberAccess && user ? (
          <CouplePrayerPanel />
        ) : detailSection === "mentors" && isPowerCouplesGroup && hasMemberAccess && user ? (
          <CoupleMentorPanel groupId={detail.id} />
        ) : detailSection === "growth" && isPowerCouplesGroup && hasMemberAccess && user ? (
          <CoupleEnrichmentPanel groupId={detail.id} />
        ) : detailSection === "overview" && user ? (
          isPowerCouplesGroup ? (
            <CouplesHubGroupDashboard
              joinSlot={!hasMemberAccess ? joinSlot : undefined}
              onQuickAction={hasMemberAccess ? handleDashboardQuickAction : undefined}
              onHubViewChange={setCouplesHubView}
              onManage={showManageTab ? () => openManageSection("members") : undefined}
              onCommunityNavigate={(target) => {
                if (target === "devotions") {
                  router.push("/devotions");
                  return;
                }
                if (target === "community-feed") {
                  router.push("/couples/community/discussions");
                  return;
                }
                if (target === "community-discussions") {
                  router.push("/couples/community/discussions");
                  return;
                }
                if (target === "community-prayer") {
                  router.push("/couples/community/prayer");
                  return;
                }
                if (target === "community-announcements") {
                  router.push("/couples/community/announcements");
                  return;
                }
                setDetailSection(target);
              }}
            />
          ) : hasMemberAccess && isYoungAdultsHubGroup ? (
            <YoungAdultsHubDashboard
              groupId={detail.id}
              groupName={detail.name}
              memberCount={detail.members.length}
              leaderNames={leaderNames}
              members={detail.members.map((member) => ({ id: member.id, name: member.name }))}
              onQuickAction={handleDashboardQuickAction}
              onSetupRoster={() => openManageSection("roster")}
            />
          ) : hasMemberAccess && isChoirGroup ? (
            <ChoirGroupDashboard
              groupId={detail.id}
              isLeader={detail.isAdmin || detail.isAssistantLeader}
              onOpenCalendar={() => setDetailSection("calendar")}
              onOpenManage={() => openManageSection("members")}
            />
          ) : hasMemberAccess ? (
            <GroupDashboardPanel
              groupId={detail.id}
              groupName={detail.name}
              memberCount={detail.members.length}
              leaderNames={leaderNames}
              onQuickAction={handleDashboardQuickAction}
              onSetupRoster={() => openManageSection("roster")}
            />
          ) : null
        ) : detailSection === "info" && showInfoTab && user ? (
          <GroupInfoPanel
            detail={detail}
            leaderNames={leaderNames}
            userId={user.id}
            showMessageActions
          />
        ) : detailSection === "manage" && showManageTab && user ? (
          <GroupManagePanel
            detail={detail}
            userId={user.id}
            busy={busy}
            canManageMembers={canManageMembers}
            canManageLeadership={canManageLeadership}
            showLeaderReport={showLeaderReport}
            rosterDate={rosterDate}
            rosterTime={rosterTime}
            scrollToMembers={manageScrollTarget === "members"}
            scrollToInvite={manageScrollTarget === "invite"}
            scrollToRoster={manageScrollTarget === "roster"}
            onDetailChange={setDetail}
            onStatus={(message, isError) => {
              setStatus(message);
              setStatusIsError(Boolean(isError));
            }}
            onRefresh={async () => {
              await refresh();
              await loadDetail(detail.id);
              router.refresh();
            }}
            runAction={runAction}
          />
        ) : null}

        {status ? (
          <p
            className={`rounded-xl px-3 py-2 text-sm ${
              statusIsError ||
              status.includes("wrong") ||
              status.includes("Could not") ||
              status.includes("must")
                ? "bg-red-50 text-red-700"
                : "bg-emerald-50 text-emerald-800"
            }`}
          >
            {status}
          </p>
        ) : null}
      </div>
    </div>
  );
}
