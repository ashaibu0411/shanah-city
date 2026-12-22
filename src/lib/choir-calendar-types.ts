export type ChoirCalendarEventCategory = "service" | "rehearsal" | "event" | "time-away" | "other";

export type ChoirCalendarPersonalStatus = "assigned" | "confirmed" | "response_needed";

export type ChoirCalendarEvent = {
  id: string;
  sourceType: "worship-plan" | "worship-rehearsal" | "group-event";
  sourceId: string;
  category: ChoirCalendarEventCategory;
  title: string;
  dateKey: string;
  timeLabel: string;
  location: string;
  description?: string;
  teamLabel?: string;
  songCount?: number;
  songTitles?: string[];
  /** Names aligned with songTitles, only from published plans. */
  songLeaderNames?: (string | null)[];
  /** Member-visible service assignments; no member IDs or private notes. */
  serviceLeaders?: { name: string; role: string }[];
  worshipPlanKey?: string;
  serviceDate?: string;
  serviceTime?: string;
  personalRoleLabel?: string | null;
  personalStatus?: ChoirCalendarPersonalStatus | null;
  detailHref: string;
  startsAtMs: number;
};

export type ChoirCalendarPagePayload = {
  events: ChoirCalendarEvent[];
  canManageSchedule: boolean;
  canManageWorship: boolean;
  groupChatHref: string;
  memberRoleLabel: string | null;
  manageScheduleHref: string;
  managePlannerHref: string;
  legacyCalendarHref: string;
};

