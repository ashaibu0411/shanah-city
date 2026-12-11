import {
  BIRTHDAY_MONTHS,
  automaticCelebrationShare,
  profileBirthdayMissing,
  validBirthday,
} from "@/lib/birthday-center";

export const BIRTHDAY_INFORMATION_SOURCES = [
  { id: "church_records", label: "Existing church records" },
  { id: "member_confirmation", label: "Direct member confirmation" },
  { id: "administrative_records", label: "Verified administrative records" },
] as const;

export type BirthdayInformationSource = (typeof BIRTHDAY_INFORMATION_SOURCES)[number]["id"];
export type BirthdayDirectoryFilter = "all" | "missing" | "completed";

export type BirthdayDirectoryPerson = {
  userId: string;
  name: string;
  displayName?: string | null;
  email?: string | null;
  phone?: string | null;
  participationType: string;
  month: number | null;
  day: number | null;
};

type StoredBirthday = {
  month: number;
  day: number;
  privacyException: boolean;
  isMinor: boolean;
  guardianConsent: boolean;
  notifyInApp: boolean;
  celebrationPolicy?: string | null;
  informationSource?: string | null;
};

export function birthdaySourceLabel(source: string | null | undefined) {
  return BIRTHDAY_INFORMATION_SOURCES.find((item) => item.id === source)?.label ?? null;
}

export function isBirthdayInformationSource(value: string): value is BirthdayInformationSource {
  return BIRTHDAY_INFORMATION_SOURCES.some((item) => item.id === value);
}

export function formatBirthdayLabel(month: number, day: number) {
  if (!validBirthday(month, day)) return "missing";
  return `${BIRTHDAY_MONTHS[month - 1]} ${day}`;
}

export function daysInBirthdayMonth(month: number) {
  if (month === 2) return 29;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  if (month >= 1 && month <= 12) return 31;
  return 0;
}

export function birthdayDirectoryStatus(month: number | null, day: number | null): "missing" | "completed" {
  return profileBirthdayMissing(month, day) ? "missing" : "completed";
}

function nameFields(value: string | null | undefined) {
  const full = (value ?? "").trim().replace(/\s+/g, " ");
  const parts = full.toLowerCase().split(" ").filter(Boolean);
  return {
    full: full.toLowerCase(),
    first: parts[0] ?? "",
    last: parts.length > 1 ? parts[parts.length - 1] : "",
  };
}

/** Prefix match from the first typed character against name, email, or phone. */
export function birthdayDirectoryMatch(person: BirthdayDirectoryPerson, query: string) {
  const typed = query.trim().toLowerCase();
  if (!typed) return true;
  const names = [person.name, person.displayName].map(nameFields);
  if (names.some((name) => name.full.startsWith(typed) || name.first.startsWith(typed) || (name.last && name.last.startsWith(typed)))) {
    return true;
  }
  const email = (person.email ?? "").trim().toLowerCase();
  if (email && email.startsWith(typed)) return true;
  const phone = (person.phone ?? "").trim().toLowerCase();
  const phoneDigits = phone.replace(/\D/g, "");
  const typedDigits = typed.replace(/\D/g, "");
  if (phone && phone.startsWith(typed)) return true;
  return Boolean(typedDigits) && phoneDigits.startsWith(typedDigits);
}

export function filterBirthdayDirectory<T extends BirthdayDirectoryPerson>(people: T[], query: string, filter: BirthdayDirectoryFilter) {
  return people.filter((person) => {
    const member = String(person.participationType || "member").toLowerCase() === "member";
    if (!member || !birthdayDirectoryMatch(person, query)) return false;
    if (filter === "all") return true;
    return birthdayDirectoryStatus(person.month, person.day) === filter;
  });
}

export function nextMissingBirthdayId(people: BirthdayDirectoryPerson[], currentId: string) {
  const index = people.findIndex((person) => person.userId === currentId);
  const ordered = index >= 0 ? [...people.slice(index + 1), ...people.slice(0, index)] : people;
  return ordered.find((person) => person.userId !== currentId && birthdayDirectoryStatus(person.month, person.day) === "missing")?.userId ?? null;
}

function shareFor(input: {
  current: StoredBirthday | null;
  campusId: string;
  participationType: string;
}) {
  const privacyException = input.current?.privacyException ?? false;
  return {
    privacyException,
    isMinor: input.current?.isMinor ?? false,
    guardianConsent: input.current?.guardianConsent ?? false,
    notifyInApp: input.current?.notifyInApp ?? false,
    shareInCommunity: automaticCelebrationShare({
      privacyException,
      isMinor: input.current?.isMinor ?? false,
      guardianConsent: input.current?.guardianConsent ?? false,
      campusId: input.campusId,
      participationType: input.participationType,
    }),
    celebrationPolicy: privacyException ? input.current?.celebrationPolicy ?? "chosen" : "automatic",
  };
}

export function planAdministrativeBirthday(input: {
  participationType: string;
  campusId: string;
  current: StoredBirthday | null;
  month: number;
  day: number;
  informationSource: string;
  confirmCorrection?: boolean;
}) {
  const participation = String(input.participationType || "member").toLowerCase();
  if (participation !== "member") return { ok: false as const, reason: "not_member" as const };
  if (!validBirthday(input.month, input.day)) return { ok: false as const, reason: "invalid_date" as const };
  if (!isBirthdayInformationSource(input.informationSource)) return { ok: false as const, reason: "source" as const };
  const recorded = input.current && validBirthday(input.current.month, input.current.day) ? input.current : null;
  const dateChanged = Boolean(recorded && (recorded.month !== input.month || recorded.day !== input.day));
  if (dateChanged && !input.confirmCorrection) {
    return {
      ok: false as const,
      reason: "confirm_correction" as const,
      previous: { month: recorded!.month, day: recorded!.day },
    };
  }
  const kept = shareFor(input);
  const unchanged = Boolean(recorded && !dateChanged && recorded.informationSource === input.informationSource);
  return {
    ok: true as const,
    unchanged,
    write: {
      month: input.month,
      day: input.day,
      informationSource: input.informationSource,
      ...kept,
    },
    audit: {
      action: dateChanged ? "birthday_corrected" as const : recorded ? "birthday_confirmed" as const : "birthday_recorded" as const,
      previousValue: recorded ? formatBirthdayLabel(recorded.month, recorded.day) : "missing",
      newValue: formatBirthdayLabel(input.month, input.day),
      informationSource: input.informationSource,
    },
  };
}

export function planMemberBirthdayUpdate(input: {
  campusId: string;
  participationType: string;
  current: StoredBirthday | null;
  month: number;
  day: number;
  notifyInApp?: boolean;
  isMinor?: boolean;
}) {
  if (!validBirthday(input.month, input.day)) return { ok: false as const, reason: "invalid_date" as const };
  const recorded = input.current && validBirthday(input.current.month, input.current.day) ? input.current : null;
  const dateChanged = !recorded || recorded.month !== input.month || recorded.day !== input.day;
  const privacyException = input.current?.privacyException ?? false;
  const isMinor = Boolean(input.isMinor);
  const guardianConsent = input.current?.guardianConsent ?? false;
  const informationSource = dateChanged ? "member_confirmation" : input.current?.informationSource ?? "member_confirmation";
  return {
    ok: true as const,
    dateChanged,
    write: {
      month: input.month,
      day: input.day,
      informationSource,
      privacyException,
      isMinor,
      guardianConsent,
      notifyInApp: Boolean(input.notifyInApp),
      shareInCommunity: automaticCelebrationShare({
        privacyException,
        isMinor,
        guardianConsent,
        campusId: input.campusId,
        participationType: input.participationType,
      }),
      celebrationPolicy: privacyException ? input.current?.celebrationPolicy ?? "chosen" : "automatic",
    },
    audit: dateChanged
      ? {
          action: recorded ? "birthday_corrected" as const : "birthday_recorded" as const,
          previousValue: recorded ? formatBirthdayLabel(recorded.month, recorded.day) : "missing",
          newValue: formatBirthdayLabel(input.month, input.day),
          informationSource: "member_confirmation",
        }
      : null,
  };
}

export class BirthdayEntryError extends Error {
  readonly code: "confirm_correction" | "invalid_date" | "source" | "not_member";
  readonly previous?: { month: number; day: number };

  constructor(
    message: string,
    code: "confirm_correction" | "invalid_date" | "source" | "not_member",
    previous?: { month: number; day: number },
  ) {
    super(message);
    this.name = "BirthdayEntryError";
    this.code = code;
    this.previous = previous;
  }
}

export function birthdayEntryMessage(
  reason: "invalid_date" | "source" | "not_member" | "confirm_correction",
  previous?: { month: number; day: number },
  next?: { month: number; day: number },
) {
  if (reason === "confirm_correction" && previous && next) {
    return `A birthday is already recorded as ${formatBirthdayLabel(previous.month, previous.day)}. Confirm before replacing it with ${formatBirthdayLabel(next.month, next.day)}.`;
  }
  if (reason === "invalid_date") return "Choose a real birth month and day. The year is not collected.";
  if (reason === "source") return "Choose where this birthday was verified.";
  return "Birthdays are recorded on member profiles only.";
}
