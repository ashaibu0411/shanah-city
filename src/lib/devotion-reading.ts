export type DevotionInline =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string };

export type DevotionSection = "prayer" | "declaration" | "studies" | "scripture" | "section";

export type DevotionBlock =
  | { type: "heading"; text: string; section: DevotionSection }
  | { type: "paragraph"; inlines: DevotionInline[] }
  | { type: "ordered"; items: DevotionInline[][] }
  | { type: "unordered"; items: DevotionInline[][] }
  | { type: "scripture"; inlines: DevotionInline[] };

const BOLD_HEADING = /^\s*\*\*([^*\n]+)\*\*\s*$/;
const MARKDOWN_HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/;
const ORDERED_ITEM = /^\s*(\d+)[.)]\s+(.+)$/;
const UNORDERED_ITEM = /^\s*(?:[-*]|•)\s+(.+)$/;
const INDENTED_CONTINUATION = /^\s{2,}\S/;
const INLINE_MARK = /\*\*([^*\n]+)\*\*|(?<!\*)\*([^*\n]+)\*(?!\*)|_([^_\n]+)_/g;

function sectionKind(title: string): DevotionSection {
  const value = title.trim().toLowerCase().replace(/:$/, "");
  if (value.includes("prayer")) return "prayer";
  if (value.includes("declaration")) return "declaration";
  if (value.includes("further stud")) return "studies";
  if (value.includes("scripture")) return "scripture";
  return "section";
}

function headingLabel(raw: string) {
  const trimmed = raw.trim().replace(/:$/, "").trim();
  const wrapped = trimmed.match(/^\*\*(.+)\*\*$/);
  return (wrapped?.[1] ?? trimmed).trim();
}

export function parseDevotionInlines(text: string): DevotionInline[] {
  const source = text.replace(/\r\n/g, "\n");
  const inlines: DevotionInline[] = [];
  let last = 0;
  for (const match of source.matchAll(INLINE_MARK)) {
    const index = match.index ?? 0;
    if (index > last) inlines.push({ type: "text", text: source.slice(last, index) });
    if (match[1] != null) inlines.push({ type: "bold", text: match[1] });
    else if (match[2] != null) inlines.push({ type: "italic", text: match[2] });
    else if (match[3] != null) inlines.push({ type: "italic", text: match[3] });
    last = index + match[0].length;
  }
  if (last < source.length) inlines.push({ type: "text", text: source.slice(last) });
  return inlines.length > 0 ? inlines : [{ type: "text", text: source }];
}

function inlineText(inlines: DevotionInline[]) {
  return inlines.map((inline) => inline.text).join("");
}

export function parseDevotionReading(source: string): DevotionBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: DevotionBlock[] = [];
  let paragraph: string[] = [];
  let ordered: string[][] | null = null;
  let unordered: string[][] | null = null;
  let scriptureMode = false;

  function flushParagraph() {
    if (paragraph.length === 0) return;
    const inlines = parseDevotionInlines(paragraph.join(" ").replace(/\s+/g, " ").trim());
    paragraph = [];
    if (!inlineText(inlines).trim()) return;
    blocks.push(scriptureMode ? { type: "scripture", inlines } : { type: "paragraph", inlines });
  }

  function flushLists() {
    if (ordered && ordered.length > 0) {
      blocks.push({ type: "ordered", items: ordered.map((item) => parseDevotionInlines(item.join(" ").replace(/\s+/g, " ").trim())) });
    }
    if (unordered && unordered.length > 0) {
      blocks.push({ type: "unordered", items: unordered.map((item) => parseDevotionInlines(item.join(" ").replace(/\s+/g, " ").trim())) });
    }
    ordered = null;
    unordered = null;
  }

  function flushAll() {
    flushParagraph();
    flushLists();
  }

  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/g, "");
    if (!line.trim()) {
      flushAll();
      continue;
    }

    const boldHeading = line.match(BOLD_HEADING);
    const markdownHeading = line.match(MARKDOWN_HEADING);
    if (boldHeading || markdownHeading) {
      flushAll();
      const text = headingLabel(boldHeading?.[1] ?? markdownHeading?.[1] ?? "");
      const section = sectionKind(text);
      scriptureMode = section === "scripture";
      if (text) blocks.push({ type: "heading", text, section });
      continue;
    }

    const orderedMatch = line.match(ORDERED_ITEM);
    if (orderedMatch) {
      flushParagraph();
      if (unordered) flushLists();
      ordered ??= [];
      ordered.push([orderedMatch[2].trim()]);
      continue;
    }

    const unorderedMatch = !ordered ? line.match(UNORDERED_ITEM) : null;
    if (unorderedMatch) {
      flushParagraph();
      unordered ??= [];
      unordered.push([unorderedMatch[1].trim()]);
      continue;
    }

    if ((ordered || unordered) && INDENTED_CONTINUATION.test(line)) {
      const list = ordered ?? unordered;
      list?.[list.length - 1]?.push(line.trim());
      continue;
    }

    if (ordered || unordered) flushLists();
    paragraph.push(line.trim());
  }

  flushAll();
  return blocks;
}

export function devotionReadingPlainText(source: string) {
  return parseDevotionReading(source)
    .map((block) => {
      if (block.type === "heading") return block.text;
      if (block.type === "paragraph" || block.type === "scripture") return inlineText(block.inlines);
      return block.items.map((item) => inlineText(item)).join(" ");
    })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function devotionPlainExcerpt(source: string, max = 280) {
  const plain = devotionReadingPlainText(source);
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1).trimEnd()}…`;
}
