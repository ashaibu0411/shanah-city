import { withDefaultCommunionArtwork } from "@/lib/communion-artwork";
import { FLAMED_UP_DECEMBER_2026_ARTWORK } from "@/lib/event-artwork-frame";

export const GLORY_ENCOUNTER_FLYER = "/events/glory-encounter.jpg";
export const HAIL_THE_KING_FLYER = "/events/hail-the-king-2026.jpg";
export const CROSSOVER_SERVICE_FLYER = "/events/crossover-2027.jpg";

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

const titledFlyers: Array<{ match: (title: string) => boolean; url: string }> = [
  { match: (title) => /\bflamed up\b/i.test(title), url: FLAMED_UP_DECEMBER_2026_ARTWORK },
  { match: (title) => /\bhail the king\b/i.test(title), url: HAIL_THE_KING_FLYER },
  { match: (title) => /\bcrossover\b/i.test(title), url: CROSSOVER_SERVICE_FLYER },
];

/** Official flyer for a known service title when an administrator has not uploaded artwork. */
export function withDefaultNamedEventArtwork<T extends ArtworkEvent>(event: T): T {
  if (hasCustomArtwork(event)) return event;
  const match = titledFlyers.find((item) => item.match(event.title ?? ""));
  if (!match) return event;
  return {
    ...event,
    artworkWideUrl: match.url,
    artworkBannerUrl: match.url,
    artworkSquareUrl: match.url,
  };
}

export function withDefaultEventArtwork<T extends ArtworkEvent>(event: T): T {
  return withDefaultNamedEventArtwork(
    withDefaultGloryEncounterArtwork(withDefaultCommunionArtwork(event)),
  );
}
