import { choirAvailabilityHref, choirMyScheduleHref } from "@/lib/choir-availability-links";
import { choirAcademyHomeHref } from "@/lib/choir-academy-links";
import { choirConnectHref } from "@/lib/choir-connect-links";
import { SHANAH_WORSHIP_GROUP_ID } from "@/lib/choir-group-constants";
import { choirLeaderStudioHref } from "@/lib/choir-leader-studio-links";
import { choirTeamReadinessHref } from "@/lib/choir-team-readiness-links";
import { choirRecordingsLibraryHref } from "@/lib/choir-recordings-links";
import { choirResourcesHref } from "@/lib/choir-resource-links";
import { choirSongSuggestionsHref } from "@/lib/choir-song-suggestion-links";
import { choirWorshipEventsHref } from "@/lib/choir-events-links";

const WORSHIP_GROUP_PATH = `/groups/${SHANAH_WORSHIP_GROUP_ID}`;

/**
 * Worship Studio renders its own header + 5-tab bottom nav.
 * Hide the global Shanah City mobile chrome so Studio is not buried under
 * Home / Devotions / Media / More (MobileNav z-index sits above Studio tabs).
 */
export function worshipUsesDedicatedMobileChrome(pathname: string): boolean {
  if (!pathname) return false;
  if (pathname === WORSHIP_GROUP_PATH || pathname.startsWith(`${WORSHIP_GROUP_PATH}/`)) return true;
  if (pathname === "/worship" || pathname.startsWith("/worship/")) return true;
  return false;
}

export type WorshipStudioTabId = "home" | "music" | "schedule" | "connect" | "more";

export type WorshipStudioTab = {
  id: WorshipStudioTabId;
  label: string;
  href: string;
};

export function worshipStudioHomeHref(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return `/groups/${encodeURIComponent(groupId)}`;
}

export function worshipStudioMusicHref(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return `/groups/${encodeURIComponent(groupId)}/music`;
}

export function worshipStudioScheduleHref(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return choirMyScheduleHref(groupId);
}

export function worshipStudioConnectHref(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return choirConnectHref(groupId, "chat");
}

export function worshipStudioMoreHref(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return `/groups/${encodeURIComponent(groupId)}/more`;
}

export function worshipStudioTabs(groupId: string = SHANAH_WORSHIP_GROUP_ID): WorshipStudioTab[] {
  return [
    { id: "home", label: "Home", href: worshipStudioHomeHref(groupId) },
    { id: "music", label: "Music", href: worshipStudioMusicHref(groupId) },
    { id: "schedule", label: "Schedule", href: worshipStudioScheduleHref(groupId) },
    { id: "connect", label: "Connect", href: worshipStudioConnectHref(groupId) },
    { id: "more", label: "More", href: worshipStudioMoreHref(groupId) },
  ];
}

export function worshipStudioMusicLinks(groupId: string = SHANAH_WORSHIP_GROUP_ID) {
  return {
    overview: worshipStudioMusicHref(groupId),
    setlists: `/groups/${encodeURIComponent(groupId)}/setlists`,
    recordings: choirRecordingsLibraryHref(groupId),
    rehearsal: `/groups/${encodeURIComponent(groupId)}/rehearsal`,
  };
}

export function worshipStudioMoreLinks(
  groupId: string = SHANAH_WORSHIP_GROUP_ID,
  options?: { isLeader?: boolean },
) {
  const isLeader = options?.isLeader ?? false;
  const items = [
    {
      id: "team",
      title: "Worship team",
      description: "People and assignments",
      href: `/groups/${encodeURIComponent(groupId)}/team`,
    },
    {
      id: "calendar",
      title: "Worship calendar",
      description: "Services and rehearsals",
      href: `/groups/${encodeURIComponent(groupId)}/calendar`,
    },
    {
      id: "availability",
      title: "Availability",
      description: "Let leadership know when you can serve",
      href: choirAvailabilityHref(groupId),
    },
    {
      id: "academy",
      title: "Worship academy",
      description: "Grow your gift",
      href: choirAcademyHomeHref(groupId),
    },
    {
      id: "resources",
      title: "Ministry resources",
      description: "Handbooks, guidelines, and forms",
      href: choirResourcesHref(groupId),
    },
    {
      id: "suggestions",
      title: "Song suggestions",
      description: "Recommend songs and worship ideas",
      href: choirSongSuggestionsHref(groupId),
    },
    {
      id: "events",
      title: "Worship events",
      description: "Special gatherings and training",
      href: choirWorshipEventsHref(groupId),
    },
    {
      id: "announcements",
      title: "Announcements",
      description: "Ministry updates",
      href: `/groups/${encodeURIComponent(groupId)}/announcements`,
    },
    {
      id: "planner",
      title: "Service planner",
      description: "Worship planner workspace",
      href: "/worship",
      leadersOnly: true,
    },
    {
      id: "leader-studio",
      title: "Leader studio",
      description: "Leadership planning",
      href: choirLeaderStudioHref(groupId),
      leadersOnly: true,
    },
    {
      id: "team-readiness",
      title: "Team readiness",
      description: "Preparation overview for assigned services",
      href: choirTeamReadinessHref(groupId),
      leadersOnly: true,
    },
  ];

  return items.filter((item) => !("leadersOnly" in item && item.leadersOnly) || isLeader);
}
