import { getZonedDateParts } from "@/lib/denver-time";
import { parseMemberParticipationType } from "@/lib/member-participation";

/** Sunday 9:00–12:30 and Friday 6:30–9:30 America/Denver. Ends are inclusive. */
const SERVICE_WINDOWS = [
  { key: "sunday", label: "Sunday Celebration Service", weekday: 0, start: 9 * 60, end: 12 * 60 + 30 },
  { key: "friday", label: "Friday Glory Encounter Service", weekday: 5, start: 18 * 60 + 30, end: 21 * 60 + 30 },
] as const;

export type ServiceAttendanceKey = (typeof SERVICE_WINDOWS)[number]["key"];

export type ServiceAttendanceWindow = {
  key: ServiceAttendanceKey;
  label: string;
  dateKey: string;
};

export const CLIENT_ATTENDANCE_DIAGNOSTIC_REASONS = [
  "location_permission",
  "location_unavailable",
  "temporary_error",
] as const;

export type ClientAttendanceDiagnosticReason =
  (typeof CLIENT_ATTENDANCE_DIAGNOSTIC_REASONS)[number];

export type ServiceAttendanceReason =
  | ClientAttendanceDiagnosticReason
  | "not_member"
  | "signed_out"
  | "outside_premises"
  | "already_checked_in"
  | "window_closed"
  | "duplicate_blocked"
  | "recorded";

export function serviceAttendanceWindow(now = new Date()): ServiceAttendanceWindow | null {
  const parts = getZonedDateParts(now, "America/Denver");
  const minutes = parts.hour * 60 + parts.minute;
  const match = SERVICE_WINDOWS.find(
    (window) =>
      window.weekday === parts.weekday && minutes >= window.start && minutes <= window.end,
  );
  if (!match) return null;
  return { key: match.key, label: match.label, dateKey: parts.dateKey };
}

/**
 * Church-member attendance does not depend on ministry role, training, or a child on the profile.
 * Visitor and guest accounts are not eligible.
 */
export function serviceAttendanceEligibility(
  user: { participationType?: string | null } | null,
): "eligible" | "signed_out" | "not_member" {
  if (!user) return "signed_out";
  return parseMemberParticipationType(user.participationType) === "member"
    ? "eligible"
    : "not_member";
}

export function serviceAttendanceRecordId(
  userId: string,
  dateKey: string,
  serviceKey: string,
) {
  return `${userId}:${dateKey}:${serviceKey}`;
}

export function serviceAttendanceDiagnosticId(
  userId: string,
  dateKey: string,
  reason: string,
) {
  return `${userId}:${dateKey}:${reason}`;
}

export function attendancePhaseForLocationFailure(
  reason: "unsupported" | "permission_denied" | "unavailable" | "timeout",
): "permission" | "unavailable" {
  return reason === "permission_denied" ? "permission" : "unavailable";
}

export function isClientAttendanceDiagnosticReason(
  value: string,
): value is ClientAttendanceDiagnosticReason {
  return (CLIENT_ATTENDANCE_DIAGNOSTIC_REASONS as readonly string[]).includes(value);
}

export function serviceAttendanceReasonLabel(reason: string) {
  switch (reason) {
    case "not_member":
      return "Account is not a church member";
    case "location_permission":
      return "Location permission required";
    case "location_unavailable":
      return "Location unavailable";
    case "outside_premises":
      return "Outside church premises";
    case "already_checked_in":
      return "Already checked in";
    case "window_closed":
      return "Outside the check-in window";
    case "temporary_error":
      return "Temporary error";
    case "duplicate_blocked":
      return "Duplicate attendance blocked";
    case "signed_out":
      return "Not signed in";
    default:
      return "Check-in was not recorded";
  }
}

export type ServiceAttendanceView = {
  title: string;
  body: string;
  action: string | null;
  actionEnabled: boolean;
};

export function serviceAttendanceView(input: {
  phase:
    | "loading"
    | "sign_in"
    | "not_member"
    | "ready"
    | "checking"
    | "permission"
    | "unavailable"
    | "outside"
    | "already"
    | "saved"
    | "error";
  serviceLabel: string;
}): ServiceAttendanceView {
  switch (input.phase) {
    case "loading":
      return {
        title: input.serviceLabel,
        body: "Checking your account…",
        action: null,
        actionEnabled: false,
      };
    case "sign_in":
      return {
        title: input.serviceLabel,
        body: "Sign in to check in for this service.",
        action: "Sign in",
        actionEnabled: true,
      };
    case "not_member":
      return {
        title: input.serviceLabel,
        body: "This account is a visitor or guest, so worship attendance cannot be recorded.",
        action: null,
        actionEnabled: false,
      };
    case "checking":
      return {
        title: input.serviceLabel,
        body: "Finding your location…",
        action: "Checking location…",
        actionEnabled: false,
      };
    case "permission":
      return {
        title: "Location permission required",
        body: "Allow location for Shanah City, then try again. Attendance is saved only at the church.",
        action: "Try again",
        actionEnabled: true,
      };
    case "unavailable":
      return {
        title: "Location unavailable",
        body: "Turn on Location Services and try again.",
        action: "Try again",
        actionEnabled: true,
      };
    case "outside":
      return {
        title: "Outside church premises",
        body: "Check-in is saved only when you are at the church. Move onto the premises and try again.",
        action: "Try again",
        actionEnabled: true,
      };
    case "already":
    case "saved":
      return {
        title: "You're checked in",
        body: "Today's attendance is already recorded.",
        action: "Checked in",
        actionEnabled: false,
      };
    case "error":
      return {
        title: "Couldn't check in",
        body: "This is temporary. Try again in a moment.",
        action: "Try again",
        actionEnabled: true,
      };
    case "ready":
      return {
        title: input.serviceLabel,
        body: "Check in while you are at church. Location is confirmed when you tap the button.",
        action: "Check in",
        actionEnabled: true,
      };
  }
}

/** Hide the card only when the server says the window is closed. A failed lookup keeps the Denver window. */
export function shouldShowServiceAttendanceCard(input: {
  localWindowOpen: boolean;
  serverWindowOpen: boolean | null;
}) {
  if (input.serverWindowOpen === false) return false;
  if (input.serverWindowOpen === true) return true;
  return input.localWindowOpen;
}
