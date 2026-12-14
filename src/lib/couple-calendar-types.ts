export const COUPLE_CALENDAR_CATEGORIES = [
  { id: "general", label: "General" },
  { id: "date-night", label: "Date night" },
  { id: "anniversary", label: "Anniversary" },
  { id: "family", label: "Family" },
  { id: "appointment", label: "Appointment" },
  { id: "church", label: "Church" },
] as const;

export type CoupleCalendarEventCategory = (typeof COUPLE_CALENDAR_CATEGORIES)[number]["id"];

export type CoupleCalendarRecurrence =
  | "none"
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "yearly"
  | "custom";

export type CoupleCalendarCustomUnit = "day" | "week" | "month" | "year";
export type CoupleCalendarEditScope = "occurrence" | "future" | "series";

export type CoupleCalendarEventRecord = {
  id: string;
  coupleLinkId: string;
  createdBy: string;
  title: string;
  notes?: string;
  category: CoupleCalendarEventCategory;
  startAt: string;
  endAt?: string;
  allDay: boolean;
  timezone: string;
  recurrence?: CoupleCalendarRecurrence;
  recurrenceEnd?: string;
  customInterval?: number;
  customUnit?: CoupleCalendarCustomUnit;
  reminderMin?: number;
  reminderMinutes?: number[];
  seriesId?: string;
  occurrenceKey?: string;
  cancelled?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CoupleCalendarPlannable = {
  id: string;
  title: string;
  time?: string;
  schedule?: string;
  calendarPreview?: string;
  startsOn?: string | null;
  endsOn?: string | null;
  recurringWeekday?: number | null;
  recurringWeekdays?: number[] | null;
  category: CoupleCalendarEventCategory;
  allDay: boolean;
  notes?: string;
  startAt: string;
  endAt?: string;
  timezone: string;
  recurrence?: CoupleCalendarRecurrence;
  recurrenceEnd?: string;
  customInterval?: number;
  customUnit?: CoupleCalendarCustomUnit;
  reminderMin?: number;
  reminderMinutes?: number[];
  seriesId?: string;
  occurrenceKey?: string;
  masterId?: string;
  createdBy: string;
  isVirtualAnniversary?: boolean;
};
