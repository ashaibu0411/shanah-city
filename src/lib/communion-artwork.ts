export const COMMUNION_SERVICE_FLYER = "/events/communion-service.jpg";

type ArtworkEvent = {
  title?: string | null;
  artworkWideUrl?: string | null;
  artworkBannerUrl?: string | null;
  artworkSquareUrl?: string | null;
};

export function isCommunionServiceTitle(title: string | null | undefined) {
  return /\bcommunion\b/i.test(title ?? "");
}

function hasCustomArtwork(event: ArtworkEvent) {
  return [event.artworkWideUrl, event.artworkBannerUrl, event.artworkSquareUrl].some((url) =>
    url?.trim(),
  );
}

/** Official Communion flyer when an event has no administrator-uploaded artwork. */
export function withDefaultCommunionArtwork<T extends ArtworkEvent>(event: T): T {
  if (hasCustomArtwork(event) || !isCommunionServiceTitle(event.title)) return event;
  return {
    ...event,
    artworkWideUrl: COMMUNION_SERVICE_FLYER,
    artworkBannerUrl: COMMUNION_SERVICE_FLYER,
    artworkSquareUrl: COMMUNION_SERVICE_FLYER,
  };
}
