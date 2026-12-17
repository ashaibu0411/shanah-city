import type { ChurchEvent } from "./types";

/** Public discovery only. Keep internal leadership meetings available in the member calendar. */
export function isPublicChurchDiscoveryEvent(event: Pick<ChurchEvent, "title" | "presentation" | "rsvpAudience" | "groupId">) {
  if (event.groupId || event.rsvpAudience === "group") return false;
  const internalMeeting = /^(?:ml|(?:ministry|church|department) leaders?(?:ship)?|leadership(?: team)?|staff|pastoral team)\s+(?:meeting|meetings)(?:\s*[-–:]\s*.*)?$/i;
  return ![event.title, event.presentation?.displayTitle].some(title => title && internalMeeting.test(title.trim().replace(/\s+/g, " ")));
}
