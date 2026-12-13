import { clampAlignment } from "@/lib/certificates/paper";
import type { CertificateSnapshot, PrintAlignment } from "@/lib/certificates/types";

/** History reprint asks for a fresh preprinted PDF. A plain request keeps a stored complete certificate. */
export function wantsStationeryReprint(url: URL) {
  return url.searchParams.get("stationery") === "1";
}

export function shouldRenderFreshPdf(snapshotMode: string, url: URL) {
  return snapshotMode === "preprinted" || wantsStationeryReprint(url);
}

export function certificateReprintPath(id: string, alignment: Pick<PrintAlignment, "scale" | "offsetXMm" | "offsetYMm">) {
  const query = new URLSearchParams({
    stationery: "1",
    scale: String(alignment.scale),
    offsetX: String(alignment.offsetXMm),
    offsetY: String(alignment.offsetYMm),
  });
  return `/api/admin/certificates/${id}/pdf?${query}`;
}

/** Re-render from the saved snapshot. This does not change the stored reference or PDF. */
export function stationerySnapshot(snapshot: CertificateSnapshot, url: URL): CertificateSnapshot {
  const alignment = clampAlignment({
    ...snapshot.alignment,
    scale: url.searchParams.has("scale") ? Number(url.searchParams.get("scale")) : snapshot.alignment.scale,
    offsetXMm: url.searchParams.has("offsetX") ? Number(url.searchParams.get("offsetX")) : snapshot.alignment.offsetXMm,
    offsetYMm: url.searchParams.has("offsetY") ? Number(url.searchParams.get("offsetY")) : snapshot.alignment.offsetYMm,
  });
  return { ...snapshot, mode: "preprinted", alignment };
}
