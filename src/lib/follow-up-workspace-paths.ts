export type GuestWorkspaceVariant = "ministry" | "admin";

export function followUpWorkspaceBase(variant: GuestWorkspaceVariant) {
  return variant === "admin" ? "/admin/guests" : "/follow-up";
}

export function guestProfileHref(variant: GuestWorkspaceVariant, guestId: string) {
  const id = encodeURIComponent(guestId);
  return variant === "admin" ? `/admin/guests/${id}` : `/follow-up/guests/${id}`;
}

export function guestDirectoryHref(variant: GuestWorkspaceVariant) {
  return variant === "admin" ? "/admin/guests/directory" : "/follow-up/guests";
}

export function workspacePath(variant: GuestWorkspaceVariant, segment: string) {
  const base = followUpWorkspaceBase(variant);
  if (segment === "" || segment === "overview") return base;
  return `${base}/${segment}`;
}