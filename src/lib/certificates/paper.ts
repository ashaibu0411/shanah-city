import type { PaperSize, PrintAlignment, PrintMode } from "@/lib/certificates/types";

const PT_PER_INCH = 72;
const MM_PER_INCH = 25.4;

export function mmToPt(mm: number) {
  return (mm / MM_PER_INCH) * PT_PER_INCH;
}

/** Preprinted stationery keeps artwork inside this share of the page, centered. */
export const STATIONERY_WIDTH_RATIO = 0.8;
export const STATIONERY_HEIGHT_RATIO = 0.7;

export function stationerySafeBox(pageWidth: number, pageHeight: number, alignment: PrintAlignment) {
  const fitted = clampAlignment(alignment);
  const width = Math.min(pageWidth * STATIONERY_WIDTH_RATIO * fitted.scale, pageWidth - 24);
  const height = Math.min(pageHeight * STATIONERY_HEIGHT_RATIO * fitted.scale, pageHeight - 24);
  const left = Math.min(Math.max(12, (pageWidth - width) / 2 + mmToPt(fitted.offsetXMm)), pageWidth - width - 12);
  const bottom = Math.min(Math.max(12, (pageHeight - height) / 2 + mmToPt(fitted.offsetYMm)), pageHeight - height - 12);
  return { left, right: left + width, top: bottom + height, bottom, width, height };
}

export function paperPoints(paper: PaperSize) {
  if (paper === "letter") return { width: 11 * PT_PER_INCH, height: 8.5 * PT_PER_INCH };
  if (paper === "a4") return { width: mmToPt(297), height: mmToPt(210) };
  return { width: 10 * PT_PER_INCH, height: 8 * PT_PER_INCH };
}

export function paperLabel(paper: PaperSize) {
  if (paper === "letter") return "US Letter landscape, 11 × 8.5 in";
  if (paper === "a4") return "A4 landscape, 297 × 210 mm";
  return "10 × 8 in landscape";
}

export function modeLabel(mode: PrintMode) {
  return mode === "complete" ? "Complete certificate" : "Preprinted certificate paper";
}

export function defaultAlignment(): PrintAlignment {
  return {
    offsetXMm: 0,
    offsetYMm: 0,
    marginTopMm: 16,
    marginBottomMm: 14,
    marginLeftMm: 16,
    marginRightMm: 16,
    logoHeightMm: 18,
    scale: 1,
  };
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function clampAlignment(input: Partial<PrintAlignment> | null | undefined): PrintAlignment {
  const base = defaultAlignment();
  const source = input ?? {};
  return {
    offsetXMm: clamp(Number(source.offsetXMm ?? base.offsetXMm), -25, 25),
    offsetYMm: clamp(Number(source.offsetYMm ?? base.offsetYMm), -25, 25),
    marginTopMm: clamp(Number(source.marginTopMm ?? base.marginTopMm), 6, 40),
    marginBottomMm: clamp(Number(source.marginBottomMm ?? base.marginBottomMm), 6, 40),
    marginLeftMm: clamp(Number(source.marginLeftMm ?? base.marginLeftMm), 6, 40),
    marginRightMm: clamp(Number(source.marginRightMm ?? base.marginRightMm), 6, 40),
    logoHeightMm: clamp(Number(source.logoHeightMm ?? base.logoHeightMm), 8, 32),
    scale: clamp(Number(source.scale ?? base.scale), 0.7, 1.25),
  };
}
