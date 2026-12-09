import { readFileSync } from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { mmToPt, paperPoints } from "@/lib/certificates/paper";
import type { CertificateSnapshot, PrintAlignment, PrintMode } from "@/lib/certificates/types";
import { OFFICIAL_LOGO_ASSET } from "@/lib/certificates/types";

const NAVY = rgb(0.063, 0.149, 0.29);
const INK = rgb(0.09, 0.1, 0.12);
const GOLD = rgb(0.788, 0.651, 0.42);
const IVORY = rgb(0.973, 0.965, 0.941);
const MUTED = rgb(0.29, 0.3, 0.33);

const LOGO_PATH = path.join(process.cwd(), OFFICIAL_LOGO_ASSET);
const FONT_DIR = path.join(process.cwd(), "public/certificates/fonts");

export function visibleCertificateLines(snapshot: CertificateSnapshot) {
  return [
    "CERTIFICATE OF",
    "BABY DEDICATION",
    snapshot.childName,
    ...snapshot.paragraphs,
    snapshot.wording.scripture,
    snapshot.wording.scriptureRef,
    ...snapshot.signatureLines.flatMap((line) => [line.name, line.label]),
    snapshot.wording.footer,
    snapshot.wording.footerRef,
    snapshot.reference,
  ].filter((line) => line.trim().length > 0);
}

function supports(font: PDFFont, text: string) {
  const glyphs = new Set(font.getCharacterSet());
  for (const char of text) {
    if (char === " " || char === "\n") continue;
    const code = char.codePointAt(0);
    if (code === undefined || !glyphs.has(code)) return false;
  }
  return true;
}

function pickFont(text: string, preferred: PDFFont, fallback: PDFFont) {
  return supports(preferred, text) ? preferred : fallback;
}

function wrap(font: PDFFont, text: string, size: number, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitSize(font: PDFFont, text: string, maxWidth: number, start: number, min: number) {
  let size = start;
  while (size > min && font.widthOfTextAtSize(text, size) > maxWidth) size -= 0.5;
  return size;
}

function contentBox(pageWidth: number, pageHeight: number, alignment: PrintAlignment, mode: PrintMode) {
  const leftInset = mmToPt(alignment.marginLeftMm) + mmToPt(alignment.offsetXMm);
  const rightInset = mmToPt(alignment.marginRightMm) - mmToPt(alignment.offsetXMm);
  const topInset = mmToPt(alignment.marginTopMm) - mmToPt(alignment.offsetYMm);
  const bottomInset = mmToPt(alignment.marginBottomMm) + mmToPt(alignment.offsetYMm);
  let left = leftInset;
  let right = pageWidth - rightInset;
  let top = pageHeight - topInset;
  let bottom = bottomInset;
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const halfW = ((right - left) / 2) * alignment.scale;
  const halfH = ((top - bottom) / 2) * alignment.scale;
  left = cx - halfW;
  right = cx + halfW;
  top = cy + halfH;
  bottom = cy - halfH;
  const edge = mode === "complete" ? 46 : 18;
  left = Math.max(edge, Math.min(left, pageWidth - edge - 140));
  right = Math.min(pageWidth - edge, Math.max(right, left + 140));
  bottom = Math.max(edge, Math.min(bottom, pageHeight - edge - 180));
  top = Math.min(pageHeight - edge, Math.max(top, bottom + 180));
  return { left, right, top, bottom, width: right - left };
}

function drawOrnament(page: PDFPage, width: number, height: number) {
  page.drawRectangle({ x: 0, y: 0, width, height, color: IVORY });
  page.drawRectangle({ x: 22, y: 22, width: width - 44, height: height - 44, borderColor: GOLD, borderWidth: 1.6 });
  page.drawRectangle({ x: 30, y: 30, width: width - 60, height: height - 60, borderColor: GOLD, borderWidth: 0.6 });
  const corners = [
    [46, height - 46],
    [width - 46, height - 46],
    [46, 46],
    [width - 46, 46],
  ] as const;
  for (const [x, y] of corners) {
    const r = 5;
    page.drawLine({ start: { x, y: y + r }, end: { x: x + r, y }, thickness: 0.8, color: GOLD });
    page.drawLine({ start: { x: x + r, y }, end: { x, y: y - r }, thickness: 0.8, color: GOLD });
    page.drawLine({ start: { x, y: y - r }, end: { x: x - r, y }, thickness: 0.8, color: GOLD });
    page.drawLine({ start: { x: x - r, y }, end: { x, y: y + r }, thickness: 0.8, color: GOLD });
  }
}

function drawCentered(page: PDFPage, text: string, font: PDFFont, size: number, y: number, color: ReturnType<typeof rgb>, box: { left: number; width: number }) {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, {
    x: box.left + Math.max(0, (box.width - width) / 2),
    y,
    size,
    font,
    color,
  });
}

type Fonts = { script: PDFFont; serif: PDFFont; serifBold: PDFFont; italic: PDFFont };

function drawCertificate(page: PDFPage, fonts: Fonts, logo: PDFImage, snapshot: CertificateSnapshot, squeeze: number) {
  const { width, height } = page.getSize();
  if (snapshot.mode === "complete") drawOrnament(page, width, height);
  const box = contentBox(width, height, snapshot.alignment, snapshot.mode);
  const logoHeight = mmToPt(snapshot.alignment.logoHeightMm) * snapshot.alignment.scale * squeeze;
  const logoWidth = Math.min(box.width * 0.34, logoHeight * (logo.width / logo.height));
  const drawnLogoHeight = logoWidth * (logo.height / logo.width);
  page.drawImage(logo, {
    x: box.left + (box.width - logoWidth) / 2,
    y: box.top - drawnLogoHeight,
    width: logoWidth,
    height: drawnLogoHeight,
  });

  const nameFont = pickFont(snapshot.childName, fonts.script, fonts.italic);
  const nameSize = fitSize(nameFont, snapshot.childName, box.width - 8, 34 * squeeze, 16 * squeeze);
  const nameLines = nameFont.widthOfTextAtSize(snapshot.childName, nameSize) <= box.width - 8
    ? [snapshot.childName]
    : wrap(nameFont, snapshot.childName, nameSize, box.width - 8);
  const bodySize = 11 * squeeze;
  const bodyLines = snapshot.paragraphs.flatMap((paragraph) => wrap(fonts.serif, paragraph, bodySize, box.width - 12));
  const scriptureSize = 10.5 * squeeze;
  const scriptureLines = wrap(fonts.italic, snapshot.wording.scripture, scriptureSize, box.width - 24);
  const signatureRows = Math.max(1, Math.ceil(snapshot.signatureLines.length / 2));
  const footerTop = box.bottom + 28 * squeeze;
  const signatureTop = footerTop + signatureRows * 48 * squeeze;
  let y = box.top - drawnLogoHeight - 18 * squeeze;
  const needed = 16 + 28 + nameLines.length * (nameSize + 4) + bodyLines.length * (bodySize + 5) + scriptureLines.length * (scriptureSize + 3) + 36;
  if (y - needed < signatureTop) return false;

  drawCentered(page, "CERTIFICATE OF", fonts.serif, 11 * squeeze, y, GOLD, box);
  y -= 36 * squeeze;
  const title = "BABY DEDICATION";
  const titleSize = fitSize(fonts.serifBold, title, box.width - 8, 26 * squeeze, 16 * squeeze);
  drawCentered(page, title, fonts.serifBold, titleSize, y, NAVY, box);
  y -= titleSize + 20 * squeeze;
  for (const line of nameLines) {
    const size = fitSize(nameFont, line, box.width - 8, nameSize, 14 * squeeze);
    drawCentered(page, line, nameFont, size, y, NAVY, box);
    y -= size + 6;
  }
  y -= 6;
  for (const line of bodyLines) {
    drawCentered(page, line, fonts.serif, bodySize, y, INK, box);
    y -= bodySize + 4;
  }
  y -= 8;
  for (const line of scriptureLines) {
    drawCentered(page, line, fonts.italic, scriptureSize, y, INK, box);
    y -= scriptureSize + 2;
  }
  drawCentered(page, snapshot.wording.scriptureRef, fonts.serif, 9 * squeeze, y - 4, MUTED, box);

  const lines = snapshot.signatureLines;
  const colWidth = lines.length === 1 ? Math.min(220, box.width) : Math.min(230, (box.width - 24) / 2);
  lines.forEach((line, index) => {
    const row = Math.floor(index / 2);
    const col = lines.length === 1 ? 0 : index % 2;
    const rowY = signatureTop - row * 48 * squeeze;
    const origin = lines.length === 1
      ? box.left + (box.width - colWidth) / 2
      : box.left + col * (box.width / 2) + (box.width / 2 - colWidth) / 2;
    page.drawLine({
      start: { x: origin, y: rowY },
      end: { x: origin + colWidth, y: rowY },
      thickness: 0.7,
      color: GOLD,
    });
    const nameFontForLine = pickFont(line.name, fonts.serif, fonts.serif);
    const nameSize = fitSize(nameFontForLine, line.name, colWidth, 9 * squeeze, 7);
    drawCentered(page, line.name, nameFontForLine, nameSize, rowY - 14, NAVY, { left: origin, width: colWidth });
    drawCentered(page, line.label, fonts.serif, 8 * squeeze, rowY - 26, MUTED, { left: origin, width: colWidth });
  });

  drawCentered(page, snapshot.wording.footer, fonts.italic, 9 * squeeze, box.bottom + 16, NAVY, box);
  drawCentered(page, snapshot.wording.footerRef, fonts.serif, 8 * squeeze, box.bottom + 4, MUTED, box);
  const referenceFont = fonts.serif;
  const reference = snapshot.reference;
  page.drawText(reference, {
    x: box.left,
    y: Math.max(14, box.bottom - 16),
    size: 7,
    font: referenceFont,
    color: MUTED,
  });
  return true;
}

async function loadAssets(pdf: PDFDocument) {
  pdf.registerFontkit(fontkit);
  const file = (name: string) => readFileSync(path.join(FONT_DIR, name));
  if (!readFileSync(LOGO_PATH).length) {
    throw new Error("The official Shanah City logo could not be loaded.");
  }
  const logoBytes = readFileSync(LOGO_PATH);
  const logo = await pdf.embedPng(logoBytes);
  const fonts: Fonts = {
    script: await pdf.embedFont(file("GreatVibes-Regular.ttf"), { subset: true }),
    serif: await pdf.embedFont(file("LibreBaskerville-Regular.ttf"), { subset: true }),
    serifBold: await pdf.embedFont(file("LibreBaskerville-Bold.ttf"), { subset: true }),
    italic: await pdf.embedFont(file("LibreBaskerville-Italic.ttf"), { subset: true }),
  };
  return { logo, fonts };
}

export async function renderBabyDedicationPdf(snapshot: CertificateSnapshot) {
  const pdf = await PDFDocument.create();
  const size = paperPoints(snapshot.paper);
  const { logo, fonts } = await loadAssets(pdf);
  let squeeze = 1;
  let fitted = false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (pdf.getPageCount()) pdf.removePage(0);
    const page = pdf.addPage([size.width, size.height]);
    fitted = drawCertificate(page, fonts, logo, snapshot, squeeze);
    if (fitted) break;
    squeeze -= 0.08;
  }
  if (!fitted || pdf.getPageCount() !== 1) {
    throw new Error("This certificate does not fit on one page. Shorten the wording or the names.");
  }
  pdf.setTitle(`Baby Dedication — ${snapshot.childName}`);
  pdf.setAuthor("Shanah City");
  pdf.setCreator("Shanah City Certificates");
  pdf.setProducer("Shanah City");
  const bytes = await pdf.save();
  return bytes;
}

export async function renderCalibrationPdf(input: { paper: CertificateSnapshot["paper"]; alignment: PrintAlignment; mode: PrintMode }) {
  const pdf = await PDFDocument.create();
  const size = paperPoints(input.paper);
  const page = pdf.addPage([size.width, size.height]);
  const { logo, fonts } = await loadAssets(pdf);
  const box = contentBox(size.width, size.height, input.alignment, input.mode);
  const guide = rgb(0.55, 0.42, 0.25);
  page.drawRectangle({
    x: box.left,
    y: box.bottom,
    width: box.right - box.left,
    height: box.top - box.bottom,
    borderColor: guide,
    borderWidth: 0.6,
  });
  page.drawLine({ start: { x: size.width / 2, y: 12 }, end: { x: size.width / 2, y: size.height - 12 }, thickness: 0.4, color: guide });
  page.drawLine({ start: { x: 12, y: size.height / 2 }, end: { x: size.width - 12, y: size.height / 2 }, thickness: 0.4, color: guide });
  const logoHeight = mmToPt(input.alignment.logoHeightMm);
  const logoWidth = Math.min(box.width * 0.34, logoHeight * (logo.width / logo.height));
  page.drawImage(logo, {
    x: box.left + (box.width - logoWidth) / 2,
    y: box.top - logoWidth * (logo.height / logo.width) - 4,
    width: logoWidth,
    height: logoWidth * (logo.height / logo.width),
  });
  drawCentered(page, "CALIBRATION", fonts.serifBold, 18, size.height / 2 + 10, NAVY, box);
  drawCentered(page, "Alignment guide only. This is not a certificate.", fonts.serif, 10, size.height / 2 - 12, INK, box);
  pdf.setTitle("Certificate calibration");
  pdf.setCreator("Shanah City Certificates");
  return pdf.save();
}

export async function combineCertificatePdfs(parts: Uint8Array[]) {
  const pdf = await PDFDocument.create();
  for (const part of parts) {
    const doc = await PDFDocument.load(part);
    const pages = await pdf.copyPages(doc, doc.getPageIndices());
    for (const page of pages) pdf.addPage(page);
  }
  pdf.setCreator("Shanah City Certificates");
  return pdf.save();
}
