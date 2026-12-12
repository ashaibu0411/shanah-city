import type { AdminPeopleEntry } from "@/lib/member-types";

export type PeopleDirectoryKind = "all" | "members" | "leaders" | "guests" | "visitors";
export type PeopleDirectoryStanding = "any" | "active" | "inactive" | "suspended";

export function personInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return `${first}${last}`.toUpperCase() || "?";
}

export function personMatchesQuery(person: AdminPeopleEntry, query: string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const name = person.name.toLowerCase();
  const tokens = name.split(/\s+/).filter(Boolean);
  const email = person.email.toLowerCase();
  const phoneDigits = (person.phone ?? "").replace(/\D/g, "");
  const queryDigits = needle.replace(/\D/g, "");
  return (
    name.includes(needle) ||
    tokens.some((token) => token.startsWith(needle)) ||
    email.includes(needle) ||
    (queryDigits.length > 0 && phoneDigits.includes(queryDigits))
  );
}

export function personMatchesDirectoryFilters(
  person: AdminPeopleEntry,
  filters: {
    kind: PeopleDirectoryKind;
    campusId: string;
    ministry: string;
    standing: PeopleDirectoryStanding;
  },
) {
  if (filters.campusId && person.campusId !== filters.campusId) return false;
  if (filters.ministry && !person.groups.some((group) => group.name === filters.ministry)) return false;
  if (filters.standing !== "any" && (person.standing ?? "active") !== filters.standing) return false;
  if (filters.kind === "members") return (person.participationType ?? "member") === "member";
  if (filters.kind === "guests") return person.participationType === "guest";
  if (filters.kind === "visitors") return person.participationType === "visitor";
  if (filters.kind === "leaders") return person.role === "leader" || Boolean(person.pastoralRole);
  return true;
}

export function directoryReturnHref(from: string | null) {
  if (!from) return "/admin/people";
  const params = new URLSearchParams(from);
  const next = new URLSearchParams();
  for (const key of ["q", "kind", "campus", "ministry", "standing", "person"]) {
    const value = params.get(key);
    if (value) next.set(key, value);
  }
  const text = next.toString();
  return text ? `/admin/people?${text}` : "/admin/people";
}

export function groupPeopleByLetter(people: AdminPeopleEntry[]) {
  const groups = new Map<string, AdminPeopleEntry[]>();
  for (const person of people) {
    const letter = person.name.trim()[0]?.toLocaleUpperCase() ?? "#";
    const key = /^\p{L}$/u.test(letter) ? letter : "#";
    const current = groups.get(key) ?? [];
    current.push(person);
    groups.set(key, current);
  }
  return [...groups.entries()];
}
