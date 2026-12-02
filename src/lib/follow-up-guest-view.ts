export const FOLLOW_UP_OVERDUE_MS = 48 * 60 * 60 * 1000;

export type GuestListFilter = "all" | "new" | "contacted" | "assigned" | "overdue" | "archived";

export function isOverdueGuest(
  guest: { status: string; submittedAt: string },
  now = Date.now(),
) {
  if (guest.status !== "new") return false;
  const submitted = new Date(guest.submittedAt).getTime();
  if (Number.isNaN(submitted)) return false;
  return now - submitted >= FOLLOW_UP_OVERDUE_MS;
}

/** Marks known QA fixtures in the list. Never used to delete records. */
export function isSyntheticGuestRecord(guest: { name?: string | null; email?: string | null }) {
  const hay = `${guest.name ?? ""} ${guest.email ?? ""}`.toLowerCase();
  return /\bqa\b|synthetic|@example\.com|test\+|guest-qa|preview-guest/.test(hay);
}

export function formatGuestShortDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Denver",
  }).format(date);
}

export function formatGuestShortDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Denver",
  }).format(date);
}
