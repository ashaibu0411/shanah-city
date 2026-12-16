import { CALENDAR_GROUP_TABS } from "@/lib/church-groups";

export const WORSHIP_GROUP_ID = CALENDAR_GROUP_TABS.choir;

/** Lakewood-style multi-service schedule — edit times here as Shanah grows. */
export const WORSHIP_SERVICE_SCHEDULE = [
  { value: "09:00", label: "9:00 AM", serviceType: "sunday", kind: "Sunday service" },
  { value: "10:00", label: "10:00 AM", serviceType: "sunday", kind: "Sunday service" },
  { value: "11:30", label: "11:30 AM", serviceType: "sunday", kind: "Sunday service" },
  { value: "19:00", label: "7:00 PM", serviceType: "friday", kind: "Friday worship" },
] as const;

export const WORSHIP_SERVICE_TIMES = WORSHIP_SERVICE_SCHEDULE.map((slot) => ({
  value: slot.value,
  label: slot.label,
}));

export const WORSHIP_SONG_SEGMENTS = [
  { value: "opener", label: "Opener / intro" },
  { value: "worship", label: "Worship set" },
  { value: "response", label: "Response" },
  { value: "offering", label: "Offering" },
  { value: "communion", label: "Communion" },
  { value: "closing", label: "Closing" },
] as const;

export const WORSHIP_SET_NUMBERS = [1, 2, 3, 4, 5, 6] as const;

export const WORSHIP_ROLES = [
  { value: "worship-leader", label: "Worship leader" },
  { value: "singer", label: "Singer" },
  { value: "musician", label: "Musician" },
  { value: "tech", label: "Tech / media" },
  { value: "other", label: "Other" },
] as const;

/** Vocal / instrument parts for choir workspace and “My part” view. */
export const WORSHIP_PART_ROLES = [
  { value: "soprano", label: "Soprano", kind: "vocal" as const },
  { value: "alto", label: "Alto", kind: "vocal" as const },
  { value: "tenor", label: "Tenor", kind: "vocal" as const },
  { value: "bass", label: "Bass", kind: "vocal" as const },
  { value: "drums", label: "Drums", kind: "instrument" as const },
  { value: "bass-guitar", label: "Bass guitar", kind: "instrument" as const },
  { value: "electric-guitar", label: "Electric guitar", kind: "instrument" as const },
  { value: "acoustic-guitar", label: "Acoustic guitar", kind: "instrument" as const },
  { value: "keys", label: "Keys / piano", kind: "instrument" as const },
  { value: "other", label: "Other", kind: "instrument" as const },
] as const;

/** Practice / stem tracks leaders upload so each part can listen in isolation. */
export const WORSHIP_PRACTICE_REFERENCE_STEMS = [
  { value: "full", label: "Full mix" },
  { value: "vocals", label: "All vocals / choir" },
  { value: "instrumental", label: "Instrumental (minus vocals)" },
] as const;

export type WorshipPracticeStemRole =
  | WorshipPartRole
  | (typeof WORSHIP_PRACTICE_REFERENCE_STEMS)[number]["value"];

export type WorshipServiceTime = (typeof WORSHIP_SERVICE_SCHEDULE)[number]["value"];
export type WorshipServiceType = "sunday" | "friday" | "special";
export type WorshipRole = (typeof WORSHIP_ROLES)[number]["value"];
export type WorshipPartRole = (typeof WORSHIP_PART_ROLES)[number]["value"];
export type WorshipSongSegment = (typeof WORSHIP_SONG_SEGMENTS)[number]["value"];

export type WorshipSongPart = {
  role: WorshipPartRole | string;
  notes: string;
};

export type WorshipPracticeStem = {
  role: WorshipPracticeStemRole | string;
  audioUrl: string;
  fileName: string;
  uploadedAt?: string;
  uploadedBy?: string;
  uploadedByName?: string;
  /** Leader uploads are approved immediately; member uploads await review. */
  status?: "approved" | "pending";
};

export type WorshipSong = {
  id: string;
  librarySongId?: string;
  title: string;
  key: string;
  originalKey?: string;
  bpm?: number;
  notes?: string;
  lyrics?: string;
  parts?: WorshipSongPart[];
  practiceStems?: WorshipPracticeStem[];
  youtubeVideoId?: string;
  youtubeUrl?: string;
  /** Start/end markers when one YouTube video covers multiple songs (medley). Seconds from start. */
  youtubeStartSeconds?: number;
  youtubeEndSeconds?: number;
  chartUrl?: string;
  chartFileName?: string;
  leaderUserId?: string;
  leaderName?: string;
  segment?: WorshipSongSegment;
  /** Worship block label (Set 1, Set 2, …) when segment is worship. */
  setNumber?: number;
  order?: number;
  preparedBy: string[];
};

export type WorshipMemberSuggestion = {
  id: string;
  userId: string;
  userName: string;
  songId?: string;
  songTitle?: string;
  partRole?: string;
  notes: string;
  status: "pending" | "approved" | "dismissed";
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
};

export type WorshipRotationPoolMember = {
  userId: string;
  name: string;
};

export type WorshipScheduleRotationConfig = {
  id: string;
  pool: WorshipRotationPoolMember[];
  serviceTime: string;
  serviceKind: "sunday" | "friday";
  rotationIndex: number;
  skipDates: string[];
  weeksAhead: number;
  uploadDutyLeadDays: number;
  status: "draft" | "published";
  publishedAt?: string | null;
  scheduleNotifiedAt?: string | null;
  updatedBy?: string | null;
  updatedByName?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorshipTeamMember = {
  /** App account id, or `guest:…` for unlinked musicians without accounts. */
  userId: string;
  name: string;
  role: WorshipRole;
  partRole?: WorshipPartRole | string;
  ready: boolean;
  /** False for guests / unlinked schedule names. Defaults true for real account ids. */
  linked?: boolean;
  photoUrl?: string | null;
};

export type WorshipRehearsalRecording = {
  id: string;
  serviceDate: string;
  serviceTime: string;
  title: string;
  audioUrl: string;
  fileName: string;
  durationSeconds?: number;
  recordedBy: string;
  recordedByName: string;
  createdAt: string;
};

export type WorshipServicePlan = {
  id: string;
  serviceDate: string;
  serviceTime: WorshipServiceTime | string;
  serviceType: WorshipServiceType;
  title?: string | null;
  status: "draft" | "published";
  songs: WorshipSong[];
  team: WorshipTeamMember[];
  rehearsalNotes?: string | null;
  rehearsalDate?: string | null;
  rehearsalTime?: string | null;
  calendarEventId?: string | null;
  reminderSentAt?: string | null;
  uploadDutyUserId?: string | null;
  uploadDutyUserName?: string | null;
  uploadDutyReminderSentAt?: string | null;
  memberSuggestions?: WorshipMemberSuggestion[];
  publishedAt?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
};

export type WorshipLibrarySong = {
  id: string;
  title: string;
  artist?: string | null;
  defaultKey: string;
  bpm?: number | null;
  ccliNumber?: string | null;
  youtubeVideoId?: string | null;
  youtubeUrl?: string | null;
  chartUrl?: string | null;
  chartFileName?: string | null;
  notes?: string | null;
  lyrics?: string | null;
  tags?: string[];
  useCount: number;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
};

export type WorshipTeamReadiness = {
  readyCount: number;
  totalCount: number;
  members: Array<
    WorshipTeamMember & {
      songsPrepared: number;
      songsTotal: number;
    }
  >;
};

export function worshipRoleLabel(role: string) {
  return WORSHIP_ROLES.find((entry) => entry.value === role)?.label ?? role;
}

export function worshipPartLabel(role: string) {
  return WORSHIP_PART_ROLES.find((entry) => entry.value === role)?.label ?? role;
}

export function defaultSongParts(): WorshipSongPart[] {
  return WORSHIP_PART_ROLES.map((entry) => ({ role: entry.value, notes: "" }));
}

export function normalizeSongParts(parts: WorshipSongPart[] | undefined): WorshipSongPart[] {
  const map = new Map((parts ?? []).map((part) => [part.role, part.notes ?? ""]));
  return WORSHIP_PART_ROLES.map((entry) => ({
    role: entry.value,
    notes: map.get(entry.value)?.trim() ?? "",
  }));
}

export function getSongPartNotes(song: WorshipSong, partRole: string) {
  const part = normalizeSongParts(song.parts).find((entry) => entry.role === partRole);
  return part?.notes?.trim() ?? "";
}

export function worshipPracticeStemLabel(role: string) {
  const reference = WORSHIP_PRACTICE_REFERENCE_STEMS.find((entry) => entry.value === role);
  if (reference) return reference.label;
  return worshipPartLabel(role);
}

export function normalizePracticeStems(stems: WorshipPracticeStem[] | undefined) {
  return (stems ?? [])
    .filter((stem) => stem.audioUrl?.trim())
    .map((stem) => ({
      role: stem.role,
      audioUrl: stem.audioUrl.trim(),
      fileName: stem.fileName?.trim() || "audio",
      uploadedAt: stem.uploadedAt,
      uploadedBy: stem.uploadedBy,
      uploadedByName: stem.uploadedByName,
      status: stem.status === "pending" ? ("pending" as const) : ("approved" as const),
    }));
}

export function visiblePracticeStemsForUser(
  stems: WorshipPracticeStem[] | undefined,
  userId?: string,
  isManager = false,
) {
  return normalizePracticeStems(stems).filter(
    (stem) => stem.status === "approved" || isManager || stem.uploadedBy === userId,
  );
}

export function getSongPracticeStem(song: WorshipSong, role: string) {
  return normalizePracticeStems(song.practiceStems).find((stem) => stem.role === role);
}

export function upsertPracticeStem(
  stems: WorshipPracticeStem[] | undefined,
  role: string,
  stem: Omit<WorshipPracticeStem, "role">,
) {
  const next = normalizePracticeStems(stems).filter((entry) => entry.role !== role);
  return [...next, { role, status: stem.status ?? "approved", ...stem }];
}

export function removePracticeStem(stems: WorshipPracticeStem[] | undefined, role: string) {
  return normalizePracticeStems(stems).filter((entry) => entry.role !== role);
}

export function listPracticeTracksForPart(
  song: WorshipSong,
  partRole: string,
  options?: { userId?: string; isManager?: boolean },
) {
  const stems = visiblePracticeStemsForUser(song.practiceStems, options?.userId, options?.isManager);
  if (stems.length === 0) return [];

  const orderedRoles = [
    partRole,
    "full",
    "instrumental",
    "vocals",
    ...WORSHIP_PART_ROLES.map((entry) => entry.value),
  ];

  const seen = new Set<string>();
  const tracks: WorshipPracticeStem[] = [];

  for (const role of orderedRoles) {
    const stem = stems.find((entry) => entry.role === role);
    if (!stem || seen.has(stem.role)) continue;
    seen.add(stem.role);
    tracks.push(stem);
  }

  for (const stem of stems) {
    if (seen.has(stem.role)) continue;
    seen.add(stem.role);
    tracks.push(stem);
  }

  return tracks;
}

export function worshipTimeLabel(time: string) {
  return WORSHIP_SERVICE_TIMES.find((entry) => entry.value === time)?.label ?? time;
}

export function worshipSegmentLabel(segment: string) {
  return WORSHIP_SONG_SEGMENTS.find((entry) => entry.value === segment)?.label ?? segment;
}

export function clampWorshipSetNumber(value: number | null | undefined) {
  const n = Math.floor(Number(value ?? 1));
  if (!Number.isFinite(n)) return 1;
  return Math.min(WORSHIP_SET_NUMBERS[WORSHIP_SET_NUMBERS.length - 1], Math.max(1, n));
}

export type SetlistDisplayGroup = {
  key: string;
  title: string;
  subtitle?: string;
  songs: { song: WorshipSong; index: number; positionInSet: number }[];
};

/** Group consecutive songs for Set 1 / Set 2 headers and segment blocks. */
export function buildSetlistDisplayGroups(songs: WorshipSong[]): SetlistDisplayGroup[] {
  const groups: SetlistDisplayGroup[] = [];

  for (let index = 0; index < songs.length; index += 1) {
    const song = songs[index];
    const segment = song.segment ?? "worship";
    const setNumber = clampWorshipSetNumber(song.setNumber);
    const key = segment === "worship" ? `worship-${setNumber}` : segment;
    const title = segment === "worship" ? `Set ${setNumber}` : worshipSegmentLabel(segment);
    const subtitle = segment === "worship" ? "Worship" : "Segment";

    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.songs.push({ song, index, positionInSet: last.songs.length + 1 });
    } else {
      groups.push({
        key: `${key}-${groups.length}`,
        title,
        subtitle,
        songs: [{ song, index, positionInSet: 1 }],
      });
    }
  }

  return groups;
}

export function serviceTypeForTime(time: string): WorshipServiceType {
  const slot = WORSHIP_SERVICE_SCHEDULE.find((entry) => entry.value === time);
  return (slot?.serviceType as WorshipServiceType) ?? "special";
}

export function createSongId() {
  return `song-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function songFromLibrary(entry: WorshipLibrarySong): WorshipSong {
  return mergePlanSongWithLibrary(
    {
      id: createSongId(),
      title: entry.title,
      key: entry.defaultKey,
      originalKey: entry.defaultKey,
      parts: defaultSongParts(),
      segment: "worship",
      setNumber: 1,
      preparedBy: [],
    },
    entry,
  );
}

export function mergePlanSongWithLibrary(
  song: WorshipSong,
  entry: WorshipLibrarySong | null | undefined,
): WorshipSong {
  if (!entry) return song;

  return {
    ...song,
    librarySongId: entry.id,
    title: song.title?.trim() ? song.title : entry.title,
    key: song.key?.trim() ? song.key : entry.defaultKey,
    originalKey: song.originalKey?.trim() ? song.originalKey : entry.defaultKey,
    bpm: song.bpm ?? entry.bpm ?? undefined,
    notes: song.notes?.trim() ? song.notes : entry.notes ?? undefined,
    lyrics: song.lyrics?.trim() ? song.lyrics : entry.lyrics?.trim() || undefined,
    youtubeVideoId: entry.youtubeVideoId?.trim() || song.youtubeVideoId,
    youtubeUrl: entry.youtubeUrl?.trim() || song.youtubeUrl,
    chartUrl: entry.chartUrl?.trim() || song.chartUrl,
    chartFileName: entry.chartFileName?.trim() || song.chartFileName,
  };
}

export function emptyWorshipSong(title = ""): WorshipSong {
  return {
    id: createSongId(),
    title,
    key: "C",
    originalKey: "C",
    lyrics: "",
    parts: defaultSongParts(),
    segment: "worship",
    setNumber: 1,
    preparedBy: [],
  };
}

export function isBlankWorshipSong(song: WorshipSong) {
  const title = song.title?.trim() ?? "";
  return (
    !title &&
    !song.librarySongId &&
    !song.youtubeVideoId &&
    !song.youtubeUrl?.trim() &&
    !song.lyrics?.trim() &&
    !song.chartUrl &&
    !song.notes?.trim()
  );
}

/** Where a library pick should land — first blank row, focused row, or top draft slot. */
export function resolveLibraryInsertIndex(
  songs: WorshipSong[],
  options?: { preferredIndex?: number | null },
) {
  if (songs.length === 0) return 0;

  const preferred = options?.preferredIndex;
  if (
    preferred != null &&
    preferred >= 0 &&
    preferred < songs.length &&
    isBlankWorshipSong(songs[preferred])
  ) {
    return preferred;
  }

  const blankIndex = songs.findIndex(isBlankWorshipSong);
  if (blankIndex >= 0) return blankIndex;

  const first = songs[0];
  if (
    !first.librarySongId &&
    !first.youtubeVideoId &&
    !first.chartUrl?.trim() &&
    !first.lyrics?.trim()
  ) {
    return 0;
  }

  return songs.length;
}

export function normalizeSongs(songs: WorshipSong[] | undefined) {
  return (songs ?? [])
    .map((song, index) => {
      const key = song.key?.trim() || "C";
      return {
        id: song.id || createSongId(),
        librarySongId: song.librarySongId,
        title: song.title?.trim() ?? "",
        key,
        originalKey: song.originalKey?.trim() || key,
        bpm: song.bpm,
        notes: song.notes?.trim() || undefined,
        lyrics: song.lyrics?.trim() || undefined,
        parts: normalizeSongParts(song.parts),
        practiceStems: normalizePracticeStems(song.practiceStems),
        youtubeVideoId: song.youtubeVideoId?.trim() || undefined,
        youtubeUrl: song.youtubeUrl?.trim() || undefined,
        youtubeStartSeconds:
          song.youtubeStartSeconds != null && song.youtubeStartSeconds >= 0
            ? Math.floor(song.youtubeStartSeconds)
            : undefined,
        youtubeEndSeconds:
          song.youtubeEndSeconds != null && song.youtubeEndSeconds >= 0
            ? Math.floor(song.youtubeEndSeconds)
            : undefined,
        chartUrl: song.chartUrl?.trim() || undefined,
        chartFileName: song.chartFileName?.trim() || undefined,
        leaderUserId: song.leaderUserId,
        leaderName: song.leaderName?.trim() || undefined,
        segment: song.segment || "worship",
        setNumber:
          (song.segment || "worship") === "worship"
            ? clampWorshipSetNumber(song.setNumber)
            : undefined,
        order: song.order ?? index + 1,
        preparedBy: Array.isArray(song.preparedBy) ? [...new Set(song.preparedBy)] : [],
      };
    })
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
}

export function normalizeTeam(team: WorshipTeamMember[] | undefined) {
  return (team ?? []).map((member) => {
    const userId = String(member.userId ?? "").trim();
    const linked =
      member.linked === false
        ? false
        : Boolean(userId) && !userId.startsWith("guest:");
    return {
      userId,
      name: member.name.trim(),
      role: member.role,
      partRole: member.partRole?.trim() || undefined,
      ready: Boolean(member.ready),
      linked,
      photoUrl: member.photoUrl ?? null,
    };
  });
}

export function countSongsPrepared(userId: string, songs: WorshipSong[]) {
  return songs.filter((song) => song.preparedBy.includes(userId)).length;
}

export function buildTeamReadiness(plan: Pick<WorshipServicePlan, "team" | "songs">): WorshipTeamReadiness {
  const songsTotal = plan.songs.length;
  const members = plan.team.map((member) => ({
    ...member,
    songsPrepared: countSongsPrepared(member.userId, plan.songs),
    songsTotal,
  }));

  return {
    readyCount: members.filter((member) => member.ready).length,
    totalCount: members.length,
    members,
  };
}

/** Map choir calendar service-schedule roles onto worship plan team roles. */
export function worshipRoleFromScheduleAssignment(role: string): WorshipRole {
  const normalized = role.trim().toLowerCase();
  if (normalized === "worship" || normalized === "praise-worship") {
    return "worship-leader";
  }
  return "singer";
}

/**
 * Match schedule names to choir roster accounts for worship plan team import.
 * Only auto-links exact unique name matches (or schedule rows that already carry userId).
 * Ambiguous names are omitted — use importTeamFromScheduleAssignments for reconciliation UI.
 */
export function teamMembersFromScheduleAssignments(
  assignments: Array<{ role: string; personName: string; userId?: string | null }>,
  roster: Array<{ id: string; name: string; photoUrl?: string | null; partRole?: string | null }>,
): WorshipTeamMember[] {
  const rosterById = new Map(roster.map((member) => [member.id, member] as const));
  const rosterByName = new Map<string, typeof roster>();
  for (const member of roster) {
    const key = member.name.trim().toLowerCase();
    const bucket = rosterByName.get(key) ?? [];
    bucket.push(member);
    rosterByName.set(key, bucket);
  }

  const seen = new Set<string>();
  const team: WorshipTeamMember[] = [];

  for (const assignment of assignments) {
    const name = assignment.personName.trim();
    if (!name) continue;
    const byId = assignment.userId ? rosterById.get(assignment.userId) : undefined;
    if (byId) {
      if (seen.has(byId.id)) continue;
      seen.add(byId.id);
      team.push({
        userId: byId.id,
        name: byId.name,
        role: worshipRoleFromScheduleAssignment(assignment.role),
        partRole: byId.partRole ?? undefined,
        ready: false,
        linked: true,
        photoUrl: byId.photoUrl ?? null,
      });
      continue;
    }
    const exact = rosterByName.get(name.toLowerCase()) ?? [];
    if (exact.length !== 1) continue;
    const rosterMember = exact[0];
    if (seen.has(rosterMember.id)) continue;
    seen.add(rosterMember.id);
    team.push({
      userId: rosterMember.id,
      name: rosterMember.name,
      role: worshipRoleFromScheduleAssignment(assignment.role),
      partRole: rosterMember.partRole ?? undefined,
      ready: false,
      linked: true,
      photoUrl: rosterMember.photoUrl ?? null,
    });
  }

  return normalizeTeam(team);
}

export function nextServiceSundayIso(reference = new Date()) {
  const date = new Date(reference);
  const day = date.getDay();
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  date.setDate(date.getDate() + daysUntilSunday);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function previousSundayIso(serviceDate: string) {
  const date = new Date(`${serviceDate}T12:00:00`);
  date.setDate(date.getDate() - 7);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Clone setlist + roster for a new service; resets readiness and song prep tracking. */
export function clonePlanContent(
  source: Pick<WorshipServicePlan, "songs" | "team" | "title" | "rehearsalNotes">,
) {
  return {
    title: source.title?.trim() || undefined,
    songs: normalizeSongs(
      source.songs.map((song) => ({
        ...song,
        id: createSongId(),
        preparedBy: [],
      })),
    ),
    team: normalizeTeam(source.team.map((member) => ({ ...member, ready: false }))),
    rehearsalNotes: source.rehearsalNotes?.trim() || undefined,
  };
}

export function suggestedRehearsalDate(serviceDate: string) {
  const date = new Date(`${serviceDate}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function serviceDateTimeLabel(serviceDate: string, serviceTime: string) {
  const date = new Date(`${serviceDate}T12:00:00`);
  const day = date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  return `${day} · ${worshipTimeLabel(serviceTime)}`;
}

export function rehearsalDateTimeLabel(rehearsalDate?: string | null, rehearsalTime?: string | null) {
  if (!rehearsalDate) return "Not scheduled";
  const time = rehearsalTime ? worshipTimeLabel(rehearsalTime) : "Time TBD";
  const date = new Date(`${rehearsalDate}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return `${date} · ${time}`;
}

export function combinePlanDateTime(date: string, time: string) {
  return new Date(`${date}T${time || "19:00"}:00`);
}

export function createSuggestionId() {
  return `suggestion-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeMemberSuggestions(
  suggestions: WorshipMemberSuggestion[] | undefined,
): WorshipMemberSuggestion[] {
  return (suggestions ?? [])
    .filter((entry) => entry.notes?.trim())
    .map((entry) => ({
      id: entry.id || createSuggestionId(),
      userId: entry.userId,
      userName: entry.userName.trim(),
      songId: entry.songId,
      songTitle: entry.songTitle?.trim() || undefined,
      partRole: entry.partRole?.trim() || undefined,
      notes: entry.notes.trim(),
      status: entry.status === "approved" || entry.status === "dismissed" ? entry.status : "pending",
      reviewedBy: entry.reviewedBy,
      reviewedByName: entry.reviewedByName,
      reviewedAt: entry.reviewedAt,
      createdAt: entry.createdAt || new Date().toISOString(),
    }));
}

/** Default rotation window (~6 months of weekly services). */
export const WORSHIP_SCHEDULE_WEEKS_AHEAD_DEFAULT = 26;
export const WORSHIP_SCHEDULE_WEEKS_AHEAD_MAX = 52;

export function clampWorshipScheduleWeeksAhead(weeks: number): number {
  const n = Number.isFinite(weeks) ? Math.round(weeks) : WORSHIP_SCHEDULE_WEEKS_AHEAD_DEFAULT;
  return Math.min(WORSHIP_SCHEDULE_WEEKS_AHEAD_MAX, Math.max(1, n));
}

/** ISO date through which planners can schedule (inclusive), from a reference day. */
export function worshipPlanningUntilIso(
  reference = new Date(),
  weeksAhead = WORSHIP_SCHEDULE_WEEKS_AHEAD_MAX,
): string {
  const d = new Date(reference);
  d.setDate(d.getDate() + clampWorshipScheduleWeeksAhead(weeksAhead) * 7);
  return d.toISOString().slice(0, 10);
}

/** List service dates (Sundays or Fridays) from start through weeksAhead. */
export function listServiceDatesInRange(
  startDate: string,
  weeksAhead: number,
  serviceKind: "sunday" | "friday" = "sunday",
) {
  const targetDay = serviceKind === "friday" ? 5 : 0;
  const dates: string[] = [];
  const cursor = new Date(`${startDate}T12:00:00`);

  while (cursor.getDay() !== targetDay) {
    cursor.setDate(cursor.getDate() + 1);
  }

  const end = new Date(cursor);
  end.setDate(end.getDate() + weeksAhead * 7);

  while (cursor <= end) {
    dates.push(
      `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`,
    );
    cursor.setDate(cursor.getDate() + 7);
  }

  return dates;
}

export function normalizeWorshipRotationIndex(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

/** Merge legacy or partial stored config with defaults (fixes missing rotationIndex, etc.). */
export function coalesceWorshipRotationConfig(
  partial: WorshipScheduleRotationConfig | null | undefined,
): WorshipScheduleRotationConfig {
  const base = defaultRotationConfig();
  if (!partial) return base;

  return {
    ...base,
    ...partial,
    pool: Array.isArray(partial.pool) ? partial.pool : base.pool,
    serviceTime: partial.serviceTime?.trim() || base.serviceTime,
    serviceKind: partial.serviceKind === "friday" ? "friday" : "sunday",
    rotationIndex: normalizeWorshipRotationIndex(partial.rotationIndex),
    skipDates: Array.isArray(partial.skipDates) ? partial.skipDates : base.skipDates,
    weeksAhead: clampWorshipScheduleWeeksAhead(partial.weeksAhead ?? base.weeksAhead),
    uploadDutyLeadDays:
      typeof partial.uploadDutyLeadDays === "number" && partial.uploadDutyLeadDays > 0
        ? partial.uploadDutyLeadDays
        : base.uploadDutyLeadDays,
    status: partial.status === "published" ? "published" : "draft",
    createdAt: partial.createdAt?.trim() || base.createdAt,
    updatedAt: partial.updatedAt?.trim() || base.updatedAt,
  };
}

export function defaultRotationConfig(): WorshipScheduleRotationConfig {
  const now = new Date().toISOString();
  return {
    id: "default",
    pool: [],
    serviceTime: "10:00",
    serviceKind: "sunday",
    rotationIndex: 0,
    skipDates: [],
    weeksAhead: WORSHIP_SCHEDULE_WEEKS_AHEAD_DEFAULT,
    uploadDutyLeadDays: 4,
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
}
