export const FLAMED_UP_DECEMBER_2026_ARTWORK = "/events/flamed-up-december-2026.jpg";

export function isPortraitEventArtwork(url?: string | null) {
  return Boolean(url && url.includes("flamed-up-december-2026.jpg"));
}
