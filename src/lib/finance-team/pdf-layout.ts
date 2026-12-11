import { existsSync, readFileSync } from "fs";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 54;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM = 56;

const NAVY = rgb(0.102, 0.133, 0.251);
const GOLD = rgb(0.788, 0.651, 0.42);
const INK = rgb(0.09, 0.125, 0.2);
const MUTED = rgb(0.33, 0.38, 0.48);
const LINE = rgb(0.89, 0.91, 0.95);
const ROW = rgb(0.965, 0.969, 0.98);
const WHITE = rgb(1, 1, 1);

export type PdfSummary = { label: string; value: string; emphasis?: boolean };
export type PdfTable = { title: string; columns: string[]; rows: string[][]; align?: Array<"left" | "right"> };
export type PdfPairs = { title: string; rows: Array<[string, string]> };

export type FinancePdfDocument = {
  title: string;
  period: string;
  generatedOn: string;
  summary?: PdfSummary[];
  blocks: Array<
    | { type: "paragraph"; text: string }
    | { type: "empty"; text: string }
    | { type: "table"; table: PdfTable }
    | { type: "pairs"; pairs: PdfPairs }
  >;
  disclaimer: string;
  letterhead?: string;
};

function plain(value: string) {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, "\"")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7E]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderFinancePdf(document: FinancePdfDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  const logoPath = path.join(process.cwd(), "public", "shanah-city-logo.png");
  if (existsSync(logoPath)) {
    try {
      logo = await pdf.embedPng(readFileSync(logoPath));
    } catch {
      logo = null;
    }
  }

  const pages: PDFPage[] = [];
  let page = pdf.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - 28;
  let continued = false;

  function paintHeader() {
    page.drawRectangle({ x: 0, y: PAGE_H - 8, width: PAGE_W, height: 8, color: NAVY });
    if (!continued && logo) {
      const height = 34;
      const width = (logo.width / logo.height) * height;
      page.drawImage(logo, { x: MARGIN, y: y - height, width, height });
      page.drawText("Finance Department", { x: MARGIN + width + 12, y: y - 14, size: 11, font: bold, color: NAVY });
      page.drawText("Shanah City", { x: MARGIN + width + 12, y: y - 28, size: 9, font: regular, color: MUTED });
      y -= height + 10;
    } else if (!continued) {
      page.drawText("Shanah City", { x: MARGIN, y: y - 14, size: 12, font: bold, color: NAVY });
      page.drawText("Finance Department", { x: MARGIN, y: y - 28, size: 9, font: regular, color: MUTED });
      y -= 40;
    } else {
      page.drawText(plain(document.title), { x: MARGIN, y: y - 12, size: 10, font: bold, color: NAVY });
      y -= 20;
    }
    page.drawRectangle({ x: MARGIN, y: y - 2, width: CONTENT_W, height: 2, color: GOLD });
    y -= 16;
  }

  function nextPage() {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - 28;
    continued = true;
    paintHeader();
  }

  function ensure(height: number) {
    if (y - height < BOTTOM) nextPage();
  }

  paintHeader();
  const titleLines = wrap(document.title, bold, 16, CONTENT_W);
  for (const line of titleLines) {
    ensure(20);
    page.drawText(line, { x: MARGIN, y, size: 16, font: bold, color: NAVY });
    y -= 20;
  }
  ensure(28);
  page.drawText(plain(`Period  ${document.period}`), { x: MARGIN, y, size: 10, font: regular, color: INK });
  y -= 13;
  page.drawText(plain(`Generated  ${document.generatedOn}`), { x: MARGIN, y, size: 9, font: regular, color: MUTED });
  y -= 14;
  if (document.letterhead) {
    for (const line of wrap(document.letterhead, regular, 9, CONTENT_W)) {
      ensure(12);
      page.drawText(line, { x: MARGIN, y, size: 9, font: regular, color: INK });
      y -= 12;
    }
    y -= 4;
  }

  if (document.summary?.length) {
    const gap = 8;
    const boxW = (CONTENT_W - gap * (document.summary.length - 1)) / document.summary.length;
    ensure(58);
    document.summary.forEach((item, index) => {
      const x = MARGIN + index * (boxW + gap);
      page.drawRectangle({
        x,
        y: y - 46,
        width: boxW,
        height: 46,
        color: item.emphasis ? NAVY : ROW,
        borderColor: item.emphasis ? NAVY : LINE,
        borderWidth: 1,
      });
      const label = plain(item.label).slice(0, 22);
      const value = plain(item.value);
      page.drawText(label, { x: x + 8, y: y - 16, size: 8, font: regular, color: item.emphasis ? rgb(0.86, 0.89, 0.94) : MUTED });
      const valueSize = value.length > 12 ? 9 : 11;
      page.drawText(value, { x: x + 8, y: y - 34, size: valueSize, font: bold, color: item.emphasis ? WHITE : NAVY });
    });
    y -= 58;
  }

  function paragraph(text: string, size = 10, color = INK) {
    for (const line of wrap(text, regular, size, CONTENT_W)) {
      ensure(14);
      page.drawText(line, { x: MARGIN, y, size, font: regular, color });
      y -= 13;
    }
    y -= 4;
  }

  function table(spec: PdfTable) {
    const rows = spec.rows.filter((row) => row.some((cell) => plain(cell).length));
    ensure(28);
    page.drawText(plain(spec.title), { x: MARGIN, y, size: 12, font: bold, color: NAVY });
    y -= 8;
    page.drawRectangle({ x: MARGIN, y: y - 1, width: 72, height: 2, color: GOLD });
    y -= 12;
    if (!rows.length) {
      paragraph("No rows in this table.");
      return;
    }
    const weights = spec.columns.map((_, index) => (spec.align?.[index] === "right" ? 0.7 : 1.3));
    const weightTotal = weights.reduce((sum, value) => sum + value, 0);
    const widths = weights.map((weight) => (CONTENT_W * weight) / weightTotal);
    const drawHead = () => {
      ensure(20);
      page.drawRectangle({ x: MARGIN, y: y - 14, width: CONTENT_W, height: 18, color: NAVY });
      let x = MARGIN + 6;
      spec.columns.forEach((column, index) => {
        const label = plain(column);
        const size = 8;
        const textWidth = bold.widthOfTextAtSize(label, size);
        const textX = spec.align?.[index] === "right" ? x + widths[index] - textWidth - 12 : x;
        page.drawText(label, { x: textX, y: y - 9, size, font: bold, color: WHITE });
        x += widths[index];
      });
      y -= 20;
    };
    drawHead();
    rows.forEach((row, rowIndex) => {
      const cellLines = row.map((cell, index) => wrap(cell || "-", spec.align?.[index] === "right" ? bold : regular, 9, widths[index] - 12));
      const lineCount = Math.max(1, ...cellLines.map((lines) => lines.length));
      const height = lineCount * 12 + 6;
      if (y - height < BOTTOM) {
        nextPage();
        drawHead();
      }
      if (rowIndex % 2 === 0) {
        page.drawRectangle({ x: MARGIN, y: y - height + 4, width: CONTENT_W, height, color: ROW });
      }
      let x = MARGIN + 6;
      cellLines.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          const font = spec.align?.[index] === "right" ? bold : regular;
          const textWidth = font.widthOfTextAtSize(line, 9);
          const textX = spec.align?.[index] === "right" ? x + widths[index] - textWidth - 12 : x;
          page.drawText(line, { x: textX, y: y - 12 - lineIndex * 12, size: 9, font, color: INK });
        });
        x += widths[index];
      });
      y -= height;
    });
    y -= 10;
  }

  function pairs(spec: PdfPairs) {
    ensure(24);
    page.drawText(plain(spec.title), { x: MARGIN, y, size: 12, font: bold, color: NAVY });
    y -= 8;
    page.drawRectangle({ x: MARGIN, y: y - 1, width: 72, height: 2, color: GOLD });
    y -= 14;
    if (!spec.rows.length) {
      paragraph("Nothing to list for this section.");
      return;
    }
    for (const [label, value] of spec.rows) {
      ensure(16);
      page.drawText(plain(label), { x: MARGIN, y, size: 10, font: regular, color: INK });
      const amount = plain(value);
      const width = bold.widthOfTextAtSize(amount, 10);
      page.drawText(amount, { x: MARGIN + CONTENT_W - width, y, size: 10, font: bold, color: NAVY });
      y -= 15;
    }
    y -= 6;
  }

  for (const block of document.blocks) {
    if (block.type === "paragraph") paragraph(block.text);
    if (block.type === "empty") {
      ensure(36);
      page.drawRectangle({ x: MARGIN, y: y - 36, width: CONTENT_W, height: 40, color: ROW, borderColor: GOLD, borderWidth: 1 });
      const lines = wrap(block.text, regular, 10, CONTENT_W - 16);
      lines.slice(0, 2).forEach((line, index) => {
        page.drawText(line, { x: MARGIN + 8, y: y - 16 - index * 12, size: 10, font: regular, color: INK });
      });
      y -= 48;
    }
    if (block.type === "table") table(block.table);
    if (block.type === "pairs") pairs(block.pairs);
  }

  paragraph(document.disclaimer, 8, MUTED);
  paragraph("Confidential. For Shanah City finance use. Do not forward this document outside the finance team.", 8, MUTED);

  const total = pages.length;
  pages.forEach((item, index) => {
    item.drawRectangle({ x: MARGIN, y: 40, width: CONTENT_W, height: 1, color: GOLD });
    item.drawText("shanahcity.org", { x: MARGIN, y: 26, size: 8, font: regular, color: MUTED });
    const pageLabel = `Page ${index + 1} of ${total}`;
    const width = regular.widthOfTextAtSize(pageLabel, 8);
    item.drawText(pageLabel, { x: PAGE_W - MARGIN - width, y: 26, size: 8, font: regular, color: MUTED });
  });

  return pdf.save();
}
