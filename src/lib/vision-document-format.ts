/** Display-only formatting. Original text stays in the vision record. */
export const VISION_MONTH_LABEL = /^(January|February|March|April|May|June|July|August|September|October|November|December):\s+/;
const inlineMonth = /(?<=[.!?;])\s+(?=(?:January|February|March|April|May|June|July|August|September|October|November|December):\s+)/g;

export function isVisionHeading(line: string) {
  const clean = line.trim();
  return (/^\d{1,2}\s*·\s+/.test(clean) && !/[a-z]/.test(clean)) ||
    (clean.length > 2 && clean.length < 110 && /[A-Z]/.test(clean) && !/[a-z]/.test(clean) && !/[.!?]$/.test(clean));
}

export function visionListLine(line: string) {
  const numbered = line.match(/^(\d+)[.)]\s+(.+)$/);
  if (numbered) return { marker: numbered[1] + ".", text: numbered[2] };
  const bullet = line.match(/^[-•]\s+(.+)$/);
  return bullet ? { marker: "•", text: bullet[1] } : null;
}

function sentences(text: string): string[] {
  if (typeof Intl.Segmenter !== "function") return text.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).filter(Boolean);
  return Array.from(new Intl.Segmenter("en-US", { granularity: "sentence" }).segment(text), part => part.segment.trim()).filter(Boolean);
}

/** Keep short prose together; break long prose only at sentence boundaries. */
export function visionParagraphs(text: string): string[] {
  const result: string[] = [];
  let buffer: string[] = [];
  for (const sentence of sentences(text)) {
    if (buffer.length && (buffer.length >= 2 || buffer.join(" ").length + sentence.length > 240)) {
      result.push(buffer.join(" "));
      buffer = [];
    }
    buffer.push(sentence);
  }
  if (buffer.length) result.push(buffer.join(" "));
  return result;
}

export type VisionReadingBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "months"; items: string[] };

/** Inline month labels in prose become a scannable list, not new calendar proposals. */
export function visionReadingBlocks(line: string): VisionReadingBlock[] {
  const chunks = line.split(inlineMonth);
  if (chunks.length < 2 || VISION_MONTH_LABEL.test(line)) return visionParagraphs(line).map(text => ({ kind: "paragraph", text }));
  const blocks: VisionReadingBlock[] = [];
  const paragraph = (text: string) => blocks.push(...visionParagraphs(text).map(text => ({ kind: "paragraph" as const, text })));
  paragraph(chunks[0]);
  for (const chunk of chunks.slice(1)) {
    const [first, ...rest] = sentences(chunk);
    if (!first) continue;
    const previous = blocks[blocks.length - 1];
    if (previous?.kind === "months") previous.items.push(first);
    else blocks.push({ kind: "months", items: [first] });
    if (rest.length) paragraph(rest.join(" "));
  }
  return blocks;
}
