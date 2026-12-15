import type { PublicMember } from "@/lib/auth-types";
import { canManageAsAdmin } from "@/lib/admin-access-server";
import { choirAcademyCourseHref } from "@/lib/choir-academy-links";
import { listChoirAnnouncementFeed } from "@/lib/choir-announcements-server";
import { choirConnectHref } from "@/lib/choir-connect-links";
import { choirWorshipEventDetailHref } from "@/lib/choir-events-links";
import { buildChoirWorshipEventsHomePayload } from "@/lib/choir-events-server";
import { SHANAH_WORSHIP_GROUP_ID, choirPlanKey } from "@/lib/choir-group-constants";
import { listVisibleChoirRecordings } from "@/lib/choir-rehearsal-recording-server";
import { listChoirResourceCards } from "@/lib/choir-resource-server";
import { worshipSearchMatchesAny } from "@/lib/choir-search-match";
import type {
  WorshipSearchCategory,
  WorshipSearchGroup,
  WorshipSearchHit,
  WorshipSearchPayload,
} from "@/lib/choir-search-types";
import { WORSHIP_SEARCH_CATEGORY_LABELS } from "@/lib/choir-search-types";
import { listChoirSongSuggestionCards } from "@/lib/choir-song-suggestions-server";
import { buildChoirTeamPagePayload } from "@/lib/choir-team-server";
import { getGroupDetail } from "@/lib/group-server";
import { isMemberTrainingRequired } from "@/lib/ministry-readiness-server";
import { listChoirAcademyCoursesJson } from "@/lib/stores/choir-academy-json";
import { choirRecordingsLibraryHref } from "@/lib/choir-recordings-links";
import { choirResourcesHref } from "@/lib/choir-resource-links";
import { choirSongSuggestionsHref } from "@/lib/choir-song-suggestion-links";
import { canManageWorshipPlan, canViewWorshipServicePlan } from "@/lib/worship-access-server";
import { worshipServiceDisplayTitle as displayTitle } from "@/lib/worship-display-title";
import { listWorshipPlans } from "@/lib/worship-server";
import { listWorshipLibrarySongs } from "@/lib/worship-song-library-server";
import { serviceDateTimeLabel } from "@/lib/worship-types";

const PER_CATEGORY = 8;

function takeHits(hits: WorshipSearchHit[], limit = PER_CATEGORY) {
  return hits.slice(0, limit);
}

function makeGroup(
  category: WorshipSearchCategory,
  hits: WorshipSearchHit[],
): WorshipSearchGroup | null {
  if (hits.length === 0) return null;
  return {
    category,
    label: WORSHIP_SEARCH_CATEGORY_LABELS[category],
    hits: takeHits(hits),
  };
}

export async function assertChoirSearchAccess(user: PublicMember, groupId: string) {
  if (groupId !== SHANAH_WORSHIP_GROUP_ID) return null;
  const detail = await getGroupDetail(groupId, user.id);
  const isSiteAdmin = await canManageAsAdmin(user);
  if (!detail?.isMember && !isSiteAdmin) return null;
  if (detail?.isMember && (await isMemberTrainingRequired(user.id, detail))) return null;
  return detail;
}

export async function searchChoirWorkspace(
  user: PublicMember,
  groupId: string,
  rawQuery: string,
): Promise<WorshipSearchPayload | null> {
  const group = await assertChoirSearchAccess(user, groupId);
  if (!group) return null;

  const query = rawQuery.trim().slice(0, 40);
  if (!query) {
    return { query: "", groups: [], total: 0 };
  }

  const canManage = await canManageWorshipPlan(user);
  const base = `/groups/${encodeURIComponent(groupId)}`;

  const [
    plans,
    songs,
    recordingsResult,
    announcements,
    courses,
    resources,
    teamPayload,
    eventsPayload,
    suggestions,
  ] = await Promise.all([
    listWorshipPlans({ since: "2024-01-01" }),
    listWorshipLibrarySongs(),
    listVisibleChoirRecordings(user, { groupId, limit: 80 }),
    listChoirAnnouncementFeed(groupId, 40),
    listChoirAcademyCoursesJson(groupId),
    listChoirResourceCards(user, groupId),
    buildChoirTeamPagePayload(user, groupId),
    buildChoirWorshipEventsHomePayload(user, groupId),
    listChoirSongSuggestionCards(user, groupId, "home"),
  ]);

  const serviceHits: WorshipSearchHit[] = plans
    .filter((plan) => canViewWorshipServicePlan(canManage, plan))
    .filter((plan) =>
      worshipSearchMatchesAny([plan.title, plan.serviceType, plan.serviceDate, displayTitle(plan)], query),
    )
    .map((plan) => ({
      id: `service-${choirPlanKey(plan.serviceDate, plan.serviceTime)}`,
      category: "services",
      title: displayTitle(plan),
      subtitle: serviceDateTimeLabel(plan.serviceDate, plan.serviceTime),
      href: `${base}/setlists?date=${encodeURIComponent(plan.serviceDate)}&time=${encodeURIComponent(plan.serviceTime)}`,
    }));

  const songHits: WorshipSearchHit[] = songs
    .filter((song) => worshipSearchMatchesAny([song.title, song.artist, ...(song.tags ?? [])], query))
    .map((song) => ({
      id: `song-${song.id}`,
      category: "songs",
      title: song.title,
      subtitle: song.artist?.trim() || "Song library",
      href: `${base}/setlists?tab=library&song=${encodeURIComponent(song.id)}`,
    }));

  const recordingHits: WorshipSearchHit[] =
    recordingsResult && "recordings" in recordingsResult
      ? recordingsResult.recordings
          .filter((row) =>
            worshipSearchMatchesAny(
              [row.title, row.recordedByName, row.description, row.category, row.vocalPart],
              query,
            ),
          )
          .map((row) => ({
            id: `recording-${row.id}`,
            category: "recordings" as const,
            title: row.title?.trim() || "Recording",
            subtitle: row.vocalPart?.trim() || row.category,
            href: `${choirRecordingsLibraryHref(groupId)}&recording=${encodeURIComponent(row.id)}`,
          }))
      : [];

  const announcementHits: WorshipSearchHit[] = announcements
    .filter((row) => worshipSearchMatchesAny([row.title, row.excerpt, row.body], query))
    .map((row) => ({
      id: `announcement-${row.id}`,
      category: "announcements",
      title: row.title,
      subtitle: row.authorName,
      href: `${choirConnectHref(groupId, "announcements")}#announcement-${encodeURIComponent(row.id)}`,
    }));

  const academyHits: WorshipSearchHit[] = courses
    .filter((course) => course.status === "published" || canManage)
    .filter((course) =>
      worshipSearchMatchesAny([course.title, course.description, course.pathId, course.instructorName], query),
    )
    .map((course) => ({
      id: `academy-${course.id}`,
      category: "academy",
      title: course.title,
      subtitle: "Worship Academy",
      href: choirAcademyCourseHref(groupId, course.id),
    }));

  const resourceHits: WorshipSearchHit[] = (resources ?? [])
    .filter((row) => worshipSearchMatchesAny([row.title, row.description, row.category], query))
    .map((row) => ({
      id: `resource-${row.id}`,
      category: "resources",
      title: row.title,
      subtitle: row.category,
      href: `${choirResourcesHref(groupId)}#resource-${encodeURIComponent(row.id)}`,
    }));

  const teamHits: WorshipSearchHit[] = (teamPayload?.teamMembers ?? [])
    .filter((member) => worshipSearchMatchesAny([member.name, member.roleLabel, member.sectionLabel], query))
    .map((member) => ({
      id: `team-${member.userId}`,
      category: "team",
      title: member.name,
      subtitle: member.roleLabel,
      href: `${base}/team?tab=members`,
    }));

  const eventHits: WorshipSearchHit[] = (eventsPayload?.upcoming ?? [])
    .filter((event) =>
      worshipSearchMatchesAny(
        [event.title, event.location, event.categoryLabel, event.shortDescription],
        query,
      ),
    )
    .map((event) => ({
      id: `event-${event.id}`,
      category: "events",
      title: event.title,
      subtitle: `${event.weekdayLabel} · ${event.monthLabel} ${event.dayLabel}`,
      href: choirWorshipEventDetailHref(groupId, event.id),
    }));

  const suggestionHits: WorshipSearchHit[] = (suggestions ?? [])
    .filter((row) => worshipSearchMatchesAny([row.title, row.artist, row.statusLabel], query))
    .map((row) => ({
      id: `suggestion-${row.id}`,
      category: "suggestions",
      title: row.title,
      subtitle: row.artist || row.statusLabel,
      href: `${choirSongSuggestionsHref(groupId)}/${encodeURIComponent(row.id)}`,
    }));

  const scheduleHits: WorshipSearchHit[] = (teamPayload?.upcoming ?? [])
    .filter((assignment) =>
      worshipSearchMatchesAny([assignment.title, assignment.roleLabel, assignment.dateTimeLabel], query),
    )
    .map((assignment) => ({
      id: `assignment-${assignment.id}`,
      category: "schedule",
      title: assignment.title,
      subtitle: `${assignment.dateTimeLabel} · ${assignment.roleLabel}`,
      href: `${base}/my-schedule`,
    }));

  const groups = [
    makeGroup("services", serviceHits),
    makeGroup("songs", songHits),
    makeGroup("recordings", recordingHits),
    makeGroup("schedule", scheduleHits),
    makeGroup("announcements", announcementHits),
    makeGroup("academy", academyHits),
    makeGroup("resources", resourceHits),
    makeGroup("team", teamHits),
    makeGroup("events", eventHits),
    makeGroup("suggestions", suggestionHits),
  ].filter((entry): entry is WorshipSearchGroup => Boolean(entry));

  return {
    query,
    groups,
    total: groups.reduce((sum, entry) => sum + entry.hits.length, 0),
  };
}
