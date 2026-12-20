import { inflateRawSync } from "zlib";
import { safeVisionString } from "@/lib/vision-center-access-server";

export type MeetingImportPlatform =
  | "native"
  | "microsoft-teams"
  | "zoom"
  | "text"
  | "document"
  | "pasted";

export type MeetingImportFormat =
  | "txt"
  | "vtt"
  | "srt"
  | "docx"
  | "pdf"
  | "pasted";

export type ParsedActionDraft = {
  title: string;
  detail: string;
  suggestedOwnerName: string;
  suggestedDueDate: string;
  ministryKey: string;
  priority: "low" | "medium" | "high" | "critical";
};

const textDecoder = new TextDecoder("utf-8");

function normalize(text: string) {
  return safeVisionString(text.replace(/\r\n/g, "\n"), 150000).trim();
}

function ext(name: string) {
  const index = name.lastIndexOf(".");
  return index === -1 ? "" : name.slice(index + 1).toLowerCase();
}

function readZipEntry(bytes: Buffer, targetPath: string): Buffer | null {
  const eocd = 0x06054b50;
  const centralHeader = 0x02014b50;
  const localHeader = 0x04034b50;

  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (bytes.readUInt32LE(i) === eocd) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;
  const centralDirOffset = bytes.readUInt32LE(eocdOffset + 16);
  const centralSize = bytes.readUInt32LE(eocdOffset + 12);
  const centralEnd = centralDirOffset + centralSize;
  if (centralDirOffset <= 0 || centralEnd > bytes.length) return null;

  let offset = centralDirOffset;
  while (offset + 46 <= centralEnd && bytes.readUInt32LE(offset) === centralHeader) {
    const compression = bytes.readUInt16LE(offset + 10);
    const compressedSize = bytes.readUInt32LE(offset + 20);
    const fileNameLen = bytes.readUInt16LE(offset + 28);
    const extraLen = bytes.readUInt16LE(offset + 30);
    const commentLen = bytes.readUInt16LE(offset + 32);
    const localHeaderOffset = bytes.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const nameEnd = nameStart + fileNameLen;
    const fileName = bytes.slice(nameStart, nameEnd).toString("utf8");
    if (fileName === targetPath) {
      if (bytes.readUInt32LE(localHeaderOffset) !== localHeader) return null;
      const localNameLen = bytes.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = bytes.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = dataStart + compressedSize;
      if (dataStart < 0 || dataEnd > bytes.length) return null;
      const data = bytes.slice(dataStart, dataEnd);
      if (compression === 0) return data;
      if (compression === 8) return inflateRawSync(data);
      return null;
    }
    offset += 46 + fileNameLen + extraLen + commentLen;
  }
  return null;
}

function decodeDocx(bytes: Buffer): string {
  const xmlBuffer = readZipEntry(bytes, "word/document.xml");
  if (!xmlBuffer) throw new Error("DOCX parse failed: missing word/document.xml.");
  const xml = xmlBuffer.toString("utf8");
  const parts = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g);
  if (!parts?.length) return "";
  return parts
    .map((token) => token.replace(/^<w:t[^>]*>/, "").replace(/<\/w:t>$/, ""))
    .join("")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function decodePdf(bytes: Buffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  const pdf = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const text = await page.getTextContent();
    const line = text.items
      .map((item) => {
        if (!item || typeof item !== "object" || !("str" in item)) return "";
        return String((item as { str?: unknown }).str ?? "");
      })
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (line) pages.push(line);
  }
  return pages.join("\n\n");
}

function stripSubtitleNoise(text: string, format: MeetingImportFormat): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const filtered = lines.filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (format === "srt" && /^\d+$/.test(trimmed)) return false;
    if (/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}$/.test(trimmed)) return false;
    if (format === "vtt" && /^WEBVTT/i.test(trimmed)) return false;
    if (/^NOTE\b/i.test(trimmed)) return false;
    return true;
  });
  return filtered.join("\n");
}

export function inferMeetingImportFormat(fileName: string, explicit?: string | null): MeetingImportFormat | null {
  const normalized = (explicit || "").toLowerCase();
  if (normalized === "pasted") return "pasted";
  if (["text/plain", "text/markdown"].includes(normalized)) return "txt";
  if (normalized === "text/vtt") return "vtt";
  if (normalized === "application/x-subrip") return "srt";
  if (
    normalized === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    normalized === "application/msword"
  ) return "docx";
  if (normalized === "application/pdf") return "pdf";
  const extension = ext(fileName);
  if (extension === "txt" || extension === "md") return "txt";
  if (extension === "vtt") return "vtt";
  if (extension === "srt") return "srt";
  if (extension === "docx") return "docx";
  if (extension === "pdf") return "pdf";
  return null;
}

export async function extractMeetingImportText(input: {
  bytes?: Buffer;
  fileName?: string;
  contentType?: string | null;
  pastedText?: string;
}): Promise<{ format: MeetingImportFormat; text: string }> {
  if (input.pastedText && input.pastedText.trim()) {
    return { format: "pasted", text: normalize(input.pastedText) };
  }
  if (!input.bytes || !input.fileName) throw new Error("Import content is missing.");
  const format = inferMeetingImportFormat(input.fileName, input.contentType);
  if (!format || format === "pasted") throw new Error("Unsupported meeting import format.");
  let decoded = "";
  if (format === "txt" || format === "vtt" || format === "srt") {
    decoded = textDecoder.decode(input.bytes);
    if (format !== "txt") decoded = stripSubtitleNoise(decoded, format);
  } else if (format === "docx") {
    decoded = decodeDocx(input.bytes);
  } else if (format === "pdf") {
    decoded = await decodePdf(input.bytes);
  }
  const text = normalize(decoded);
  if (!text) throw new Error("Imported file does not contain readable text.");
  return { format, text };
}

function parseDueDate(line: string): string {
  const match = line.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  return match ? match[1] : "";
}

function parsePriority(line: string): ParsedActionDraft["priority"] {
  if (/\bcritical\b/i.test(line)) return "critical";
  if (/\bhigh\b/i.test(line)) return "high";
  if (/\blow\b/i.test(line)) return "low";
  return "medium";
}

function parseOwner(line: string): string {
  const ownerMatch = line.match(/\b(?:owner|assignee|lead|responsible)\s*[:\-]\s*([^|;,\n]+)/i);
  return ownerMatch ? safeVisionString(ownerMatch[1], 120) : "";
}

function parseMinistry(line: string): string {
  const ministryMatch = line.match(/\b(?:ministry|department)\s*[:\-]\s*([a-z0-9 _-]+)/i);
  return ministryMatch ? safeVisionString(ministryMatch[1].toLowerCase().replace(/\s+/g, "-"), 64) : "";
}

export function extractActionItemsFromImportedText(text: string): ParsedActionDraft[] {
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const candidates = rows.filter(
    (line) =>
      /^[-*•]/.test(line) ||
      /\b(action|todo|to-do|next step|follow[- ]up|owner|deadline|due)\b/i.test(line),
  );
  const parsed = candidates.map((line) => {
    const cleaned = line.replace(/^[-*•]\s*/, "");
    const titleSource = cleaned.split(/[|;]+/)[0] || cleaned;
    const title = safeVisionString(titleSource.replace(/\b(owner|deadline|due)\b.*$/i, "").trim(), 180);
    const detail = safeVisionString(cleaned, 800);
    return {
      title,
      detail,
      suggestedOwnerName: parseOwner(cleaned),
      suggestedDueDate: parseDueDate(cleaned),
      ministryKey: parseMinistry(cleaned),
      priority: parsePriority(cleaned),
    } satisfies ParsedActionDraft;
  });
  return parsed.filter((item) => item.title.length > 0).slice(0, 40);
}

