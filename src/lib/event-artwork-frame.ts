export const FLAMED_UP_DECEMBER_2026_ARTWORK = "/events/flamed-up-december-2026.jpg";

export function isPortraitEventArtwork(url?: string | null) {
  if (!url) return false;
  return url.includes("flamed-up-december-2026.jpg") || url.includes("hail-the-king-2026.jpg");
}
