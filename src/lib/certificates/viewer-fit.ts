export type CertificateFitMode = "page" | "width";

export function certificateFitScale(input: {
  pageWidth: number;
  pageHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  mode: CertificateFitMode;
}) {
  const widthScale = input.viewportWidth / input.pageWidth;
  const heightScale = input.viewportHeight / input.pageHeight;
  if (!Number.isFinite(widthScale) || !Number.isFinite(heightScale)) return 1;
  if (input.mode === "width") return widthScale;
  return Math.min(widthScale, heightScale);
}

export function certificateDisplaySize(input: {
  pageWidth: number;
  pageHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  mode: CertificateFitMode;
  userZoom: number;
}) {
  const fit = certificateFitScale(input);
  const zoom = Math.min(4, Math.max(0.5, input.userZoom));
  const scale = fit * zoom;
  return {
    fit,
    zoom,
    scale,
    width: input.pageWidth * scale,
    height: input.pageHeight * scale,
  };
}
