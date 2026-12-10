import type { ChurchEvent } from "@/lib/types";

export type ScheduleField = "title" | "date" | "time" | "location";

export type ScheduleOverrides = Partial<Record<ScheduleField, boolean>>;

export type EventPresentation = {
  eventName?: string;
  displayTitle?: string;
  theme?: string;
  description?: string;
  scripture?: string;
  doorsOpen?: string;
  infoUrl?: string;
  weekly?: boolean;
  scheduleOverrides?: ScheduleOverrides;
};

export type OutlookSnapshot = {
  title: string;
  date: string;
  time: string;
  location: string;
  syncedAt: string;
  cancelled?: boolean;
};

const SCHEDULE_FIELDS: ScheduleField[] = ["title", "date", "time", "location"];

function clean(value: unknown, max: number, multiline = false) {
  const text = String(value ?? "")
    .trim()
    .replace(multiline ? /[ \t]+/g : /\s+/g, " ")
    .replace(/\n{3,}/g, "\n\n");
  return text ? text.slice(0, max) : undefined;
}

export function readPresentation(value: unknown): EventPresentation | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>;
  const overrides = source.scheduleOverrides;
  const scheduleOverrides: ScheduleOverrides = {};
  if (overrides && typeof overrides === "object" && !Array.isArray(overrides)) {
    for (const field of SCHEDULE_FIELDS) {
      if ((overrides as Record<string, unknown>)[field] === true) scheduleOverrides[field] = true;
    }
  }
  const presentation: EventPresentation = {
    eventName: clean(source.eventName, 120),
    displayTitle: clean(source.displayTitle, 180),
    theme: clean(source.theme, 180),
    description: clean(source.description, 2000, true),
    scripture: clean(source.scripture, 240),
    doorsOpen: clean(source.doorsOpen, 80),
    infoUrl: clean(source.infoUrl, 400),
    weekly: source.weekly === true,
    scheduleOverrides,
  };
  if (presentation.infoUrl && !/^https?:\/\//i.test(presentation.infoUrl)) {
    delete presentation.infoUrl;
  }
  return presentation;
}

export function readOutlookSnapshot(value: unknown): OutlookSnapshot | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>;
  if (!source.title && !source.date && !source.time && !source.location) return undefined;
  return {
    title: String(source.title ?? ""),
    date: String(source.date ?? ""),
    time: String(source.time ?? ""),
    location: String(source.location ?? ""),
    syncedAt: String(source.syncedAt ?? ""),
    cancelled: source.cancelled === true,
  };
}

export function eventEditScope(event: Pick<ChurchEvent, "recurringWeekday" | "recurringMonthDay" | "date">) {
  if (event.recurringWeekday != null || event.recurringMonthDay != null) return "series" as const;
  if (/^(every|first)\b/i.test(event.date ?? "")) return "series" as const;
  return "occurrence" as const;
}

export function eventArtworkUrl(event: Pick<ChurchEvent, "artworkWideUrl" | "artworkBannerUrl" | "artworkSquareUrl">) {
  return event.artworkWideUrl || event.artworkBannerUrl || event.artworkSquareUrl || "";
}

export function hasLocalEventContent(event: ChurchEvent) {
  const presentation = event.presentation;
  const overrides = presentation?.scheduleOverrides ?? {};
  return Boolean(
    eventArtworkUrl(event) ||
      event.featured ||
      event.rsvpEnabled ||
      presentation?.theme ||
      presentation?.description ||
      presentation?.scripture ||
      presentation?.doorsOpen ||
      presentation?.infoUrl ||
      presentation?.displayTitle ||
      presentation?.eventName ||
      presentation?.weekly ||
      SCHEDULE_FIELDS.some((field) => overrides[field]),
  );
}

export function publicEventVisible(event: Pick<ChurchEvent, "published" | "archived">) {
  return event.published !== false && event.archived !== true;
}

/** Outlook may refresh schedule fields. Local presentation, flyers, and overridden fields stay. */
export function mergeOutlookEvent(existing: ChurchEvent | undefined, incoming: ChurchEvent, syncedAt = new Date().toISOString()): ChurchEvent {
  const overrides = existing?.presentation?.scheduleOverrides ?? {};
  const snapshot: OutlookSnapshot = {
    title: incoming.title,
    date: incoming.date,
    time: incoming.time,
    location: incoming.location,
    syncedAt,
    cancelled: false,
  };
  if (!existing) {
    return { ...incoming, outlookSnapshot: snapshot, featured: false, archived: false };
  }
  return {
    ...existing,
    ...incoming,
    title: overrides.title ? existing.title : incoming.title,
    date: overrides.date ? existing.date : incoming.date,
    time: overrides.time ? existing.time : incoming.time,
    location: overrides.location ? existing.location : incoming.location,
    artworkSquareUrl: existing.artworkSquareUrl || incoming.artworkSquareUrl,
    artworkWideUrl: existing.artworkWideUrl || incoming.artworkWideUrl,
    artworkBannerUrl: existing.artworkBannerUrl || incoming.artworkBannerUrl,
    presentation: existing.presentation,
    outlookSnapshot: snapshot,
    featured: existing.featured ?? false,
    archived: existing.archived ?? false,
    published: existing.archived ? false : (existing.published ?? incoming.published ?? true),
    sortOrder: existing.sortOrder ?? incoming.sortOrder,
    rsvpEnabled: existing.rsvpEnabled,
    rsvpAudience: existing.rsvpAudience,
    rsvpGroupId: existing.rsvpGroupId,
    rsvpGroupName: existing.rsvpGroupName,
    rsvpDeadline: existing.rsvpDeadline,
    rsvpCapacity: existing.rsvpCapacity,
    rsvpInstructions: existing.rsvpInstructions,
    rsvpCouplesMode: existing.rsvpCouplesMode,
    attendanceEnabled: existing.attendanceEnabled,
    attendanceOpenTime: existing.attendanceOpenTime,
    attendanceCloseTime: existing.attendanceCloseTime,
  };
}

export function markOutlookCancelled(event: ChurchEvent, syncedAt = new Date().toISOString()): ChurchEvent {
  return {
    ...event,
    published: false,
    archived: true,
    outlookSnapshot: {
      title: event.outlookSnapshot?.title || event.title,
      date: event.outlookSnapshot?.date || event.date,
      time: event.outlookSnapshot?.time || event.time,
      location: event.outlookSnapshot?.location || event.location,
      syncedAt,
      cancelled: true,
    },
  };
}

export function planOutlookSync(existing: ChurchEvent[], incoming: ChurchEvent[], isOutlookId: (id: string) => boolean) {
  const uniqueIncoming = [...new Map(incoming.map((event) => [event.id, event])).values()];
  const existingById = new Map(existing.map((event) => [event.id, event]));
  const incomingIds = new Set(uniqueIncoming.map((event) => event.id));
  const upserts = uniqueIncoming.map((event) => mergeOutlookEvent(existingById.get(event.id), event));
  const removals: string[] = [];
  const cancellations: ChurchEvent[] = [];
  for (const event of existing) {
    if (!isOutlookId(event.id) || incomingIds.has(event.id)) continue;
    if (hasLocalEventContent(event)) cancellations.push(markOutlookCancelled(event));
    else removals.push(event.id);
  }
  return { upserts, removals, cancellations };
}

export function resetOutlookField(event: ChurchEvent, field: ScheduleField): ChurchEvent {
  const snapshot = event.outlookSnapshot;
  if (!snapshot || snapshot.cancelled) return event;
  const scheduleOverrides = { ...(event.presentation?.scheduleOverrides ?? {}), [field]: false };
  return {
    ...event,
    [field]: snapshot[field],
    presentation: { ...(event.presentation ?? {}), scheduleOverrides },
  };
}

export function announcementFlyer(
  card: { flyerUrl?: string | null; flyerOverride?: boolean },
  event?: Pick<ChurchEvent, "artworkWideUrl" | "artworkBannerUrl" | "artworkSquareUrl"> | null,
) {
  if (card.flyerOverride && card.flyerUrl?.trim()) return card.flyerUrl.trim();
  return eventArtworkUrl(event ?? {}) || card.flyerUrl?.trim() || "";
}

function presentationFromBody(body: Record<string, unknown>, current?: EventPresentation): EventPresentation {
  const next: EventPresentation = { ...(current ?? {}) };
  const assign = (key: keyof EventPresentation, max: number) => {
    if (body[key] === undefined) return;
    const value = clean(body[key], max);
    if (value) (next as Record<string, unknown>)[key] = value;
    else delete (next as Record<string, unknown>)[key];
  };
  assign("eventName", 120);
  assign("displayTitle", 180);
  assign("theme", 180);
  if (body.description !== undefined) {
    const value = clean(body.description, 2000, true);
    if (value) next.description = value;
    else delete next.description;
  }
  assign("scripture", 240);
  assign("doorsOpen", 80);
  if (body.infoUrl !== undefined) {
    const url = clean(body.infoUrl, 400);
    if (!url) delete next.infoUrl;
    else if (!/^https?:\/\//i.test(url)) throw new Error("Information links must start with http:// or https://.");
    else next.infoUrl = url;
  }
  if (body.weekly !== undefined) next.weekly = body.weekly === true;
  return next;
}

export function applyEventEdit(event: ChurchEvent, body: Record<string, unknown>): Partial<ChurchEvent> {
  if (typeof body.resetField === "string" && SCHEDULE_FIELDS.includes(body.resetField as ScheduleField)) {
    const reset = resetOutlookField(event, body.resetField as ScheduleField);
    return {
      title: reset.title,
      date: reset.date,
      time: reset.time,
      location: reset.location,
      presentation: reset.presentation,
    };
  }

  const presentation = presentationFromBody(body, event.presentation);
  const overrides = { ...(presentation.scheduleOverrides ?? {}) };
  const patch: Partial<ChurchEvent> = { presentation };
  if (body.featured !== undefined) patch.featured = body.featured === true;
  if (body.status === "draft") {
    patch.published = false;
    patch.archived = false;
  } else if (body.status === "published") {
    patch.published = true;
    patch.archived = false;
  } else if (body.status === "archived") {
    patch.published = false;
    patch.archived = true;
  }
  for (const field of SCHEDULE_FIELDS) {
    if (body[field] === undefined) continue;
    const value = clean(body[field], 240);
    if (!value) throw new Error(`Enter a ${field}.`);
    patch[field] = value;
    if (event.outlookSnapshot && value !== event.outlookSnapshot[field]) overrides[field] = true;
    if (event.outlookSnapshot && value === event.outlookSnapshot[field]) overrides[field] = false;
  }
  if (body.displayTitle !== undefined && presentation.displayTitle && event.outlookSnapshot) {
    overrides.title = presentation.displayTitle !== event.outlookSnapshot.title;
    patch.title = presentation.displayTitle;
  }
  presentation.scheduleOverrides = overrides;
  patch.presentation = presentation;
  return patch;
}
