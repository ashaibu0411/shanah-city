/**
 * Catalog of church fasting & prayer programs.
 * Dates are calendar days in America/Denver. Content routes stay readable forever.
 */

export const PRAYER_FASTING_TIME_ZONE = "America/Denver";

export type PrayerFastingProgramStatus = "upcoming" | "active" | "archived";

export type PrayerFastingProgramDef = {
  id: string;
  title: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  href: string;
  dayCount: number;
  /** Show on app/website home only while active. */
  promotesOnHome: boolean;
  /** Dedicated program push/cron slots (not Shift Your Morning or daily devotionals). */
  hasProgramNotifications: boolean;
};

export type PrayerFastingProgramControl = {
  archivedAt: string | null;
  restoredAt: string | null;
  /** YYYY-MM-DD override; extends the scheduled conclusion. */
  extendedEndDate: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

export const EMPTY_PRAYER_FASTING_CONTROL: PrayerFastingProgramControl = {
  archivedAt: null,
  restoredAt: null,
  extendedEndDate: null,
  updatedAt: null,
  updatedBy: null,
};

/** Completed Nov 30 – Dec 13, 2026 program. */
export const FASTING_PRAYING_2027_PROGRAM_ID = "fasting-praying-2027-14days" as const;

export const PRAYER_FASTING_PROGRAMS: PrayerFastingProgramDef[] = [
  {
    id: FASTING_PRAYING_2027_PROGRAM_ID,
    title: "14 Days of Fasting & Praying into 2027",
    subtitle: "Our Year of Expansion — daily scriptures and prophetic prayer.",
    startDate: "2026-11-30",
    endDate: "2026-12-13",
    href: "/fasting-prayer-2027",
    dayCount: 14,
    promotesOnHome: true,
    hasProgramNotifications: true,
  },
];

export function prayerFastingProgramById(id: string) {
  return PRAYER_FASTING_PROGRAMS.find((program) => program.id === id) ?? null;
}

export function denverCalendarDate(reference = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: PRAYER_FASTING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(reference);
}

export function effectiveProgramEndDate(
  program: PrayerFastingProgramDef,
  control: PrayerFastingProgramControl = EMPTY_PRAYER_FASTING_CONTROL,
) {
  const extended = control.extendedEndDate?.trim();
  if (extended && /^\d{4}-\d{2}-\d{2}$/.test(extended) && extended >= program.endDate) {
    return extended;
  }
  return program.endDate;
}

/** Manual archive wins until an explicit restore after that archive. */
export function isManuallyArchived(control: PrayerFastingProgramControl) {
  if (!control.archivedAt) return false;
  if (!control.restoredAt) return true;
  return Date.parse(control.archivedAt) > Date.parse(control.restoredAt);
}

export function resolvePrayerFastingProgramStatus(
  program: PrayerFastingProgramDef,
  control: PrayerFastingProgramControl = EMPTY_PRAYER_FASTING_CONTROL,
  reference = new Date(),
): PrayerFastingProgramStatus {
  if (isManuallyArchived(control)) return "archived";
  const today = denverCalendarDate(reference);
  const end = effectiveProgramEndDate(program, control);
  if (today < program.startDate) return "upcoming";
  if (today > end) return "archived";
  return "active";
}

export function prayerFastingProgramAllowsPromos(
  program: PrayerFastingProgramDef,
  control: PrayerFastingProgramControl = EMPTY_PRAYER_FASTING_CONTROL,
  reference = new Date(),
) {
  return (
    program.promotesOnHome &&
    resolvePrayerFastingProgramStatus(program, control, reference) === "active"
  );
}

export function prayerFastingProgramAllowsNotifications(
  program: PrayerFastingProgramDef,
  control: PrayerFastingProgramControl = EMPTY_PRAYER_FASTING_CONTROL,
  reference = new Date(),
) {
  return (
    program.hasProgramNotifications &&
    resolvePrayerFastingProgramStatus(program, control, reference) === "active"
  );
}

export type PrayerFastingProgramAction =
  | { type: "archive" }
  | { type: "restore" }
  | { type: "extend"; endDate: string }
  | { type: "clear-extension" };

export function applyPrayerFastingProgramAction(
  now: Date,
  control: PrayerFastingProgramControl,
  action: PrayerFastingProgramAction,
  actorId: string | null = null,
): PrayerFastingProgramControl {
  const stamp = now.toISOString();
  if (action.type === "archive") {
    return {
      ...control,
      archivedAt: stamp,
      restoredAt: null,
      updatedAt: stamp,
      updatedBy: actorId,
    };
  }
  if (action.type === "restore") {
    return {
      ...control,
      restoredAt: stamp,
      archivedAt: control.archivedAt,
      updatedAt: stamp,
      updatedBy: actorId,
    };
  }
  if (action.type === "clear-extension") {
    return {
      ...control,
      extendedEndDate: null,
      updatedAt: stamp,
      updatedBy: actorId,
    };
  }
  const endDate = action.endDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new Error("Use a valid YYYY-MM-DD end date.");
  }
  return {
    ...control,
    extendedEndDate: endDate,
    // Extending while manually archived keeps archive until restore.
    updatedAt: stamp,
    updatedBy: actorId,
  };
}
