import { withDefaultCommunionArtwork } from "@/lib/communion-artwork";

export const GLORY_ENCOUNTER_FLYER = "/events/glory-encounter.jpg";

type ArtworkEvent = {
  title?: string | null;
  artworkWideUrl?: string | null;
  artworkBannerUrl?: string | null;
  artworkSquareUrl?: string | null;
};

export function isGloryEncounterServiceTitle(title: string | null | undefined) {
  return /\bglory encounter\b/i.test(title ?? "");
}

function hasCustomArtwork(event: ArtworkEvent) {
  return [event.artworkWideUrl, event.artworkBannerUrl, event.artworkSquareUrl].some((url) =>
    url?.trim(),
  );
}

/** Official Glory Encounter flyer unless an administrator uploaded different artwork. */
export function withDefaultGloryEncounterArtwork<T extends ArtworkEvent>(event: T): T {
  if (hasCustomArtwork(event) || !isGloryEncounterServiceTitle(event.title)) return event;
  return {
    ...event,
    artworkWideUrl: GLORY_ENCOUNTER_FLYER,
    artworkBannerUrl: GLORY_ENCOUNTER_FLYER,
    artworkSquareUrl: GLORY_ENCOUNTER_FLYER,
  };
}

export function withDefaultEventArtwork<T extends ArtworkEvent>(event: T): T {
  return withDefaultGloryEncounterArtwork(withDefaultCommunionArtwork(event));
}
