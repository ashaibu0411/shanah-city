import { readFileSync } from "fs";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import { LineCapStyle, PDFDocument, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { mmToPt, paperPoints } from "@/lib/certificates/paper";
import type { CertificateSnapshot, PrintAlignment, PrintMode } from "@/lib/certificates/types";
import { OFFICIAL_LOGO_ASSET } from "@/lib/certificates/types";
import { formatCertificateDate } from "@/lib/certificates/wording";

const NAVY = rgb(0.063, 0.149, 0.29);
const INK = rgb(0.09, 0.1, 0.12);
const GOLD = rgb(0.788, 0.651, 0.42);
const GOLD_INK = rgb(0.478, 0.361, 0.184);
const IVORY = rgb(0.973, 0.965, 0.941);
const MUTED = rgb(0.29, 0.3, 0.33);

const LOGO_PATH = path.join(process.cwd(), OFFICIAL_LOGO_ASSET);
const FONT_DIR = path.join(process.cwd(), "public/certificates/fonts");

export function visibleCertificateLines(snapshot: CertificateSnapshot) {
  const presented = snapshot.presentedBy.trim();
  const presentation = presented
    ? snapshot.wording.presentation.trim()
    : snapshot.wording.presentation.trim().replace(/\s+by$/i, "");
  return [
    "CERTIFICATE OF",
    "BABY DEDICATION",
    snapshot.wording.certifyLine.trim(),
    snapshot.childName,
    presentation,
    presented,
    `On ${formatCertificateDate(snapshot.dedicationDate)}, at Shanah City Church,`,
    snapshot.wording.commitment.trim(),
    snapshot.wording.scripture.trim(),
    snapshot.wording.scriptureRef.trim(),
    ...snapshot.signatureLines.flatMap((line) => [line.name, line.label]),
    snapshot.wording.footer.trim(),
    snapshot.wording.footerRef.trim(),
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
  const edge = mode === "complete" ? 50 : 18;
  left = Math.max(edge, Math.min(left, pageWidth - edge - 140));
  right = Math.min(pageWidth - edge, Math.max(right, left + 140));
  bottom = Math.max(edge, Math.min(bottom, pageHeight - edge - 180));
  top = Math.min(pageHeight - edge, Math.max(top, bottom + 180));
  return { left, right, top, bottom, width: right - left };
}

/** Classical corner scroll. Origin is the outer corner; arms run along +x and +y. */
const CORNER_FILIGREE = [
  "M 4 62 A 58 58 0 0 0 62 4",
  "M 10 52 A 42 42 0 0 0 52 10",
  "M 16 42 A 26 26 0 0 0 42 16",
].join(" ");

const CORNER_LEAF = "M 26 26 C 36 18 44 28 34 38 C 30 32 26 32 26 26 Z";

function drawOrnament(page: PDFPage, width: number, height: number) {
  page.drawRectangle({ x: 0, y: 0, width, height, color: IVORY });
  const outer = 16;
  const inner = 22.5;
  page.drawRectangle({
    x: outer,
    y: outer,
    width: width - outer * 2,
    height: height - outer * 2,
    borderColor: GOLD,
    borderWidth: 1.2,
  });
  page.drawRectangle({
    x: inner,
    y: inner,
    width: width - inner * 2,
    height: height - inner * 2,
    borderColor: GOLD,
    borderWidth: 0.45,
  });
  const inset = 18;
  const corners = [
    { x: inset, y: height - inset, angle: 0 },
    { x: width - inset, y: height - inset, angle: -90 },
    { x: width - inset, y: inset, angle: 180 },
    { x: inset, y: inset, angle: 90 },
  ];
  for (const corner of corners) {
    const options = {
      x: corner.x,
      y: corner.y,
      scale: 0.72,
      rotate: degrees(corner.angle),
      borderColor: GOLD,
      borderWidth: 1.05,
      borderLineCap: LineCapStyle.Round,
    };
    page.drawSvgPath(CORNER_FILIGREE, options);
    page.drawSvgPath(CORNER_LEAF, { ...options, color: GOLD, borderWidth: 0 });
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

function drawTracked(page: PDFPage, text: string, font: PDFFont, size: number, y: number, color: ReturnType<typeof rgb>, box: { left: number; width: number }, tracking: number) {
  const chars = Array.from(text);
  const widths = chars.map((char) => font.widthOfTextAtSize(char, size));
  const total = widths.reduce((sum, width) => sum + width, 0) + tracking * Math.max(0, chars.length - 1);
  let x = box.left + Math.max(0, (box.width - total) / 2);
  chars.forEach((char, index) => {
    page.drawText(char, { x, y, size, font, color });
    x += widths[index] + tracking;
  });
}

function lineHeight(font: PDFFont, text: string, size: number, maxWidth: number) {
  const fitted = fitSize(font, text, maxWidth, size, Math.max(8, size * 0.62));
  const lines = font.widthOfTextAtSize(text, fitted) <= maxWidth ? [text] : wrap(font, text, fitted, maxWidth);
  return lines.map((line) => {
    let lineSize = fitted;
    while (lineSize > 7.5 && font.widthOfTextAtSize(line, lineSize) > maxWidth) lineSize -= 0.4;
    return { line, size: lineSize };
  });
}

function stackHeight(lines: { size: number }[], leading: number) {
  if (!lines.length) return 0;
  return lines.reduce((sum, line, index) => sum + (index === 0 ? line.size : leading), 0);
}

function drawStack(page: PDFPage, lines: { line: string; size: number }[], font: PDFFont, color: ReturnType<typeof rgb>, box: { left: number; width: number }, top: number, leading: number) {
  let baseline = top - (lines[0]?.size ?? 0);
  for (const item of lines) {
    drawCentered(page, item.line, font, item.size, baseline, color, box);
    baseline -= leading;
  }
}

function drawCross(page: PDFPage, cx: number, cy: number) {
  page.drawLine({ start: { x: cx, y: cy - 3.8 }, end: { x: cx, y: cy + 7.4 }, thickness: 0.9, color: GOLD });
  page.drawLine({ start: { x: cx - 3.5, y: cy + 3.1 }, end: { x: cx + 3.5, y: cy + 3.1 }, thickness: 0.9, color: GOLD });
}

function drawCertificate(page: PDFPage, fonts: Fonts, logo: PDFImage, snapshot: CertificateSnapshot, squeeze: number) {
  const { width, height } = page.getSize();
  if (snapshot.mode === "complete") drawOrnament(page, width, height);
  const box = contentBox(width, height, snapshot.alignment, snapshot.mode);
  const measure = box.width - 12;
  const stationery = snapshot.mode === "preprinted";
  const logoDrop = stationery ? 0.65 * 72 : 0;
  const proseMeasure = stationery ? Math.max(220, measure - 0.5 * 72 * 2) : measure;
  const presented = snapshot.presentedBy.trim();
  const presentation = presented
    ? snapshot.wording.presentation.trim()
    : snapshot.wording.presentation.trim().replace(/\s+by$/i, "");
  const dateLine = `On ${formatCertificateDate(snapshot.dedicationDate)}, at Shanah City Church,`;
  const verseFont = pickFont(snapshot.wording.scripture, fonts.italic, fonts.serif);
  const verse = supports(verseFont, `\u201C${snapshot.wording.scripture.trim()}\u201D`)
    ? `\u201C${snapshot.wording.scripture.trim()}\u201D`
    : `"${snapshot.wording.scripture.trim()}"`;
  const nameFont = pickFont(snapshot.childName, fonts.script, fonts.italic);
  const parentFont = pickFont(presented, fonts.italic, fonts.serif);
  const bodySize = 12.5 * squeeze;
  const bodyLeading = 18 * squeeze;
  const titleScale = stationery ? 0.88 : 1;
  const titleSize = fitSize(fonts.serifBold, "BABY DEDICATION", measure, 31 * squeeze * titleScale, 18 * squeeze * titleScale);
  const kicker = 12 * squeeze;
  const nameLines = lineHeight(nameFont, snapshot.childName, (stationery ? 42 : 50) * squeeze, proseMeasure);
  const nameLeading = Math.max(...nameLines.map((line) => line.size), 12) * 1.08;
  const certifyLines = lineHeight(fonts.italic, snapshot.wording.certifyLine.trim(), 13 * squeeze, proseMeasure);
  const presentationLines = lineHeight(fonts.serif, presentation, bodySize, proseMeasure);
  const parentLines = presented ? lineHeight(parentFont, presented, 18.5 * squeeze, proseMeasure) : [];
  const dateLines = lineHeight(fonts.serif, dateLine, bodySize, proseMeasure);
  const commitmentLines = lineHeight(fonts.serif, snapshot.wording.commitment.trim(), bodySize, proseMeasure);
  const scriptureLines = lineHeight(verseFont, verse, 13 * squeeze, measure - 28);
  const scriptureLeading = 18.5 * squeeze;
  const signatureNameSize = 12 * squeeze;
  const signatureTitleSize = 10 * squeeze;
  const signatureRows = Math.max(1, Math.ceil(snapshot.signatureLines.length / 2));
  const signatureHeadroom = 16 * squeeze;
  const signatureRowHeight = signatureHeadroom + signatureNameSize + signatureTitleSize + 20 * squeeze;
  const footerSize = 10 * squeeze;
  const footerRefSize = 8.5 * squeeze;
  const footerBlock = footerSize + footerRefSize + 8 * squeeze;
  const flowBottom = box.bottom + footerBlock + 10 * squeeze + (stationery ? 0.18 * 72 : 0);

  const logoHeight = mmToPt(snapshot.alignment.logoHeightMm) * snapshot.alignment.scale * squeeze * 1.16 * 1.15 * (stationery ? 0.8 : 1);
  const logoWidth = Math.min(box.width * 0.4, logoHeight * (logo.width / logo.height));
  const drawnLogoHeight = logoWidth * (logo.height / logo.width);

  type Piece = { height: number; draw: (top: number) => void };
  const pieces: Piece[] = [
    {
      height: drawnLogoHeight,
      draw: (top) => {
        page.drawImage(logo, {
          x: box.left + (box.width - logoWidth) / 2,
          y: top - drawnLogoHeight,
          width: logoWidth,
          height: drawnLogoHeight,
        });
      },
    },
    {
      height: kicker + 4 * squeeze + titleSize + 7 * squeeze,
      draw: (top) => {
        drawTracked(page, "CERTIFICATE OF", fonts.serif, kicker, top - kicker, GOLD, box, 1.55 * squeeze);
        const titleBaseline = top - kicker - 4 * squeeze - titleSize;
        drawCentered(page, "BABY DEDICATION", fonts.serifBold, titleSize, titleBaseline, NAVY, box);
        const ruleY = titleBaseline - 6 * squeeze;
        const ruleWidth = Math.min(148, box.width * 0.28);
        page.drawLine({
          start: { x: box.left + (box.width - ruleWidth) / 2, y: ruleY },
          end: { x: box.left + (box.width + ruleWidth) / 2, y: ruleY },
          thickness: 0.7,
          color: GOLD,
        });
      },
    },
    {
      height: stackHeight(certifyLines, bodyLeading),
      draw: (top) => drawStack(page, certifyLines, fonts.italic, INK, box, top, bodyLeading),
    },
    {
      height: stackHeight(nameLines, nameLeading),
      draw: (top) => {
        let baseline = top - nameLines[0].size;
        for (const item of nameLines) {
          drawCentered(page, item.line, nameFont, item.size, baseline, NAVY, box);
          baseline -= nameLeading;
        }
      },
    },
    {
      height: stackHeight(presentationLines, bodyLeading) + (parentLines.length ? 6 * squeeze + stackHeight(parentLines, 22 * squeeze) : 0),
      draw: (top) => {
        drawStack(page, presentationLines, fonts.serif, INK, box, top, bodyLeading);
        if (!parentLines.length) return;
        const parentTop = top - stackHeight(presentationLines, bodyLeading) - 6 * squeeze;
        drawStack(page, parentLines, parentFont, NAVY, box, parentTop, 22 * squeeze);
      },
    },
    {
      height: stackHeight(dateLines, bodyLeading) + Math.max(2, bodyLeading - bodySize) + stackHeight(commitmentLines, bodyLeading),
      draw: (top) => {
        drawStack(page, dateLines, fonts.serif, INK, box, top, bodyLeading);
        const dateBlock = stackHeight(dateLines, bodyLeading);
        const commitmentTop = top - dateBlock - Math.max(2, bodyLeading - (commitmentLines[0]?.size ?? bodySize));
        drawStack(page, commitmentLines, fonts.serif, INK, box, commitmentTop, bodyLeading);
      },
    },
    {
      height: 10 * squeeze + stackHeight(scriptureLines, scriptureLeading) + 16 * squeeze + 10 * squeeze,
      draw: (top) => {
        const ruleWidth = Math.min(72, box.width * 0.14);
        const ruleY = top - 1;
        page.drawLine({
          start: { x: box.left + (box.width - ruleWidth) / 2, y: ruleY },
          end: { x: box.left + (box.width + ruleWidth) / 2, y: ruleY },
          thickness: 0.55,
          color: GOLD,
        });
        const textTop = ruleY - 9 * squeeze;
        drawStack(page, scriptureLines, verseFont, INK, box, textTop, scriptureLeading);
        const refBaseline = textTop - stackHeight(scriptureLines, scriptureLeading) - 16 * squeeze;
        drawCentered(page, snapshot.wording.scriptureRef.trim(), fonts.serif, 10.5 * squeeze, refBaseline, GOLD_INK, box);
      },
    },
  ];

  if (snapshot.signatureLines.length) {
    pieces.push({
      height: signatureRows * signatureRowHeight + (signatureRows - 1) * 8 * squeeze,
      draw: (top) => {
        const lines = snapshot.signatureLines;
        const colWidth = lines.length === 1 ? Math.min(220, box.width * 0.42) : Math.min(210, (box.width - 96) / 2);
        lines.forEach((line, index) => {
          const row = Math.floor(index / 2);
          const col = lines.length === 1 ? 0 : index % 2;
          const origin = lines.length === 1
            ? box.left + (box.width - colWidth) / 2
            : box.left + col * (box.width / 2) + (box.width / 2 - colWidth) / 2;
          const rowTop = top - row * (signatureRowHeight + 8 * squeeze);
          const lineY = rowTop - signatureHeadroom;
          page.drawLine({
            start: { x: origin, y: lineY },
            end: { x: origin + colWidth, y: lineY },
            thickness: 0.8,
            color: GOLD,
          });
          const nameFontForLine = pickFont(line.name, fonts.serif, fonts.serif);
          const fittedName = fitSize(nameFontForLine, line.name, colWidth - 4, signatureNameSize, 8 * squeeze);
          const nameBaseline = lineY - 16 * squeeze;
          drawCentered(page, line.name, nameFontForLine, fittedName, nameBaseline, NAVY, { left: origin, width: colWidth });
          drawCentered(page, line.label, fonts.serif, signatureTitleSize, nameBaseline - 15 * squeeze, MUTED, { left: origin, width: colWidth });
          const paired = lines.length > 1 && index % 2 === 0 && index + 1 < lines.length && Math.floor((index + 1) / 2) === row;
          if (paired) {
            const nextOrigin = box.left + (box.width / 2) + (box.width / 2 - colWidth) / 2;
            const gap = nextOrigin - (origin + colWidth);
            if (gap >= 16) drawCross(page, origin + colWidth + gap / 2, lineY);
          }
        });
      },
    });
  }

  const content = pieces.reduce((sum, piece) => sum + piece.height, 0);
  const gaps = Math.max(1, pieces.length - 1);
  const room = box.top - flowBottom - content - logoDrop;
  if (room < -1) return false;
  const gap = Math.min((stationery ? 14 : 22) * squeeze, room / gaps);
  const slack = room - gap * gaps;
  let cursor = stationery ? box.top - logoDrop : box.top - slack / 2;
  for (let index = 0; index < pieces.length; index += 1) {
    const signature = stationery && index === pieces.length - 1 && snapshot.signatureLines.length > 0;
    if (signature) cursor += Math.min(0.28 * 72, gap);
    pieces[index].draw(cursor);
    cursor -= pieces[index].height;
    if (index < pieces.length - 1) cursor -= gap;
  }

  const footerBaseline = box.bottom + footerRefSize + 5 * squeeze;
  drawCentered(page, snapshot.wording.footer.trim(), fonts.italic, footerSize, footerBaseline + footerRefSize + 3 * squeeze, NAVY, box);
  drawCentered(page, snapshot.wording.footerRef.trim(), fonts.serif, footerRefSize, footerBaseline, MUTED, box);
  const reference = snapshot.reference.trim();
  if (reference) {
    const referenceWidth = fonts.serif.widthOfTextAtSize(reference, 7);
    const footerWidth = fonts.italic.widthOfTextAtSize(snapshot.wording.footer.trim(), footerSize);
    const footerLeft = box.left + (box.width - footerWidth) / 2;
    if (box.left + referenceWidth + 12 < footerLeft) {
      page.drawText(reference, {
        x: box.left,
        y: footerBaseline,
        size: 7,
        font: fonts.serif,
        color: MUTED,
      });
    }
  }
  return cursor >= flowBottom - 1;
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
  const stationery = input.mode === "preprinted";
  const logoHeight = mmToPt(input.alignment.logoHeightMm) * (stationery ? 0.8 : 1);
  const logoWidth = Math.min(box.width * 0.34, logoHeight * (logo.width / logo.height));
  const logoDrawn = logoWidth * (logo.height / logo.width);
  page.drawImage(logo, {
    x: box.left + (box.width - logoWidth) / 2,
    y: box.top - logoDrawn - (stationery ? 0.65 * 72 : 4),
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
