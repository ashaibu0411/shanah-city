import type { BibleTranslationId } from "@/lib/bible/bible-translations";

export type ParsedScriptureReference = {
  id: string;
  raw: string;
  label: string;
  book: string;
  chapter: number;
  verseStart?: number;
  verseEnd?: number;
  testamentPrefix?: 1 | 2 | 3;
  /** Query string for bible-api.com / Bible Gateway */
  passageQuery: string;
};

const BOOK_ENTRIES: { pattern: string; canonical: string }[] = [
  { pattern: "genesis|gen\\.?", canonical: "Genesis" },
  { pattern: "exodus|exod?\\.?|ex\\b", canonical: "Exodus" },
  { pattern: "leviticus|lev\\.?", canonical: "Leviticus" },
  { pattern: "numbers|num\\.?", canonical: "Numbers" },
  { pattern: "deuteronomy|deut?\\.?", canonical: "Deuteronomy" },
  { pattern: "joshua|josh\\.?", canonical: "Joshua" },
  { pattern: "judges|judg\\.?", canonical: "Judges" },
  { pattern: "ruth", canonical: "Ruth" },
  { pattern: "1\\s*samuel|1\\s*sam\\.?", canonical: "1 Samuel" },
  { pattern: "2\\s*samuel|2\\s*sam\\.?", canonical: "2 Samuel" },
  { pattern: "1\\s*kings|1\\s*kgs?\\.?|1\\s*ki\\.?", canonical: "1 Kings" },
  { pattern: "2\\s*kings|2\\s*kgs?\\.?|2\\s*ki\\.?", canonical: "2 Kings" },
  { pattern: "1\\s*chronicles|1\\s*chr\\.?", canonical: "1 Chronicles" },
  { pattern: "2\\s*chronicles|2\\s*chr\\.?", canonical: "2 Chronicles" },
  { pattern: "ezra", canonical: "Ezra" },
  { pattern: "nehemiah|neh\\.?", canonical: "Nehemiah" },
  { pattern: "esther|esth?\\.?", canonical: "Esther" },
  { pattern: "job", canonical: "Job" },
  { pattern: "psalms?|ps\\.?", canonical: "Psalms" },
  { pattern: "proverbs|prov\\.?", canonical: "Proverbs" },
  { pattern: "ecclesiastes|eccl?\\.?", canonical: "Ecclesiastes" },
  { pattern: "song of (?:songs|solomon)|sos", canonical: "Song of Solomon" },
  { pattern: "isaiah|isa\\.?", canonical: "Isaiah" },
  { pattern: "jeremiah|jer\\.?", canonical: "Jeremiah" },
  { pattern: "lamentations|lam\\.?", canonical: "Lamentations" },
  { pattern: "ezekiel|ezek?\\.?", canonical: "Ezekiel" },
  { pattern: "daniel|dan\\.?", canonical: "Daniel" },
  { pattern: "hosea|hos\\.?", canonical: "Hosea" },
  { pattern: "joel", canonical: "Joel" },
  { pattern: "amos", canonical: "Amos" },
  { pattern: "obadiah|obad\\.?", canonical: "Obadiah" },
  { pattern: "jonah", canonical: "Jonah" },
  { pattern: "micah|mic\\.?", canonical: "Micah" },
  { pattern: "nahum|nah\\.?", canonical: "Nahum" },
  { pattern: "habakkuk|hab\\.?", canonical: "Habakkuk" },
  { pattern: "zephaniah|zeph\\.?", canonical: "Zephaniah" },
  { pattern: "haggai|hag\\.?", canonical: "Haggai" },
  { pattern: "zechariah|zech\\.?", canonical: "Zechariah" },
  { pattern: "malachi|mal\\.?", canonical: "Malachi" },
  { pattern: "matthew|matt?\\.?", canonical: "Matthew" },
  { pattern: "mark|mk\\.?", canonical: "Mark" },
  { pattern: "luke|lk\\.?", canonical: "Luke" },
  { pattern: "john|jn\\.?", canonical: "John" },
  { pattern: "acts", canonical: "Acts" },
  { pattern: "romans|rom\\.?", canonical: "Romans" },
  { pattern: "1\\s*corinthians|1\\s*cor\\.?", canonical: "1 Corinthians" },
  { pattern: "2\\s*corinthians|2\\s*cor\\.?", canonical: "2 Corinthians" },
  { pattern: "galatians|gal\\.?", canonical: "Galatians" },
  { pattern: "ephesians|eph\\.?", canonical: "Ephesians" },
  { pattern: "philippians|phil\\.?", canonical: "Philippians" },
  { pattern: "colossians|col\\.?", canonical: "Colossians" },
  { pattern: "1\\s*thessalonians|1\\s*thess?\\.?", canonical: "1 Thessalonians" },
  { pattern: "2\\s*thessalonians|2\\s*thess?\\.?", canonical: "2 Thessalonians" },
  { pattern: "1\\s*timothy|1\\s*tim\\.?", canonical: "1 Timothy" },
  { pattern: "2\\s*timothy|2\\s*tim\\.?", canonical: "2 Timothy" },
  { pattern: "titus|tit\\.?", canonical: "Titus" },
  { pattern: "philemon|philem\\.?", canonical: "Philemon" },
  { pattern: "hebrews|heb\\.?", canonical: "Hebrews" },
  { pattern: "james|jas\\.?", canonical: "James" },
  { pattern: "1\\s*peter|1\\s*pet\\.?", canonical: "1 Peter" },
  { pattern: "2\\s*peter|2\\s*pet\\.?", canonical: "2 Peter" },
  { pattern: "1\\s*john|1\\s*jn\\.?", canonical: "1 John" },
  { pattern: "2\\s*john|2\\s*jn\\.?", canonical: "2 John" },
  { pattern: "3\\s*john|3\\s*jn\\.?", canonical: "3 John" },
  { pattern: "jude", canonical: "Jude" },
  { pattern: "revelation|rev\\.?", canonical: "Revelation" },
];

export const CANONICAL_BIBLE_BOOKS = BOOK_ENTRIES.map((entry) => entry.canonical);

const BOOK_PATTERN = BOOK_ENTRIES.map((e) => e.pattern).join("|");

const REFERENCE_RE = new RegExp(
  `(\\b(?:[1-3]\\s+)?(?:${BOOK_PATTERN})\\s+\\d{1,3}(?:\\s*:\\s*\\d{1,3}(?:\\s*[-–—]\\s*\\d{1,3})?)?)(?![-–—.][A-Za-z0-9])(?![A-Za-z0-9:])`,
  "gi",
);

const URL_RE = /https?:\/\/[^\s]+/gi;

function resolveBook(rawBook: string) {
  const normalized = rawBook.toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "").trim();
  for (const entry of BOOK_ENTRIES) {
    if (new RegExp(`^(?:${entry.pattern})$`, "i").test(normalized)) {
      return entry.canonical;
    }
  }
  const numbered = normalized.match(/^([1-3])\s+(.+)$/);
  if (numbered) {
    const inner = numbered[2].replace(/\.$/, "");
    for (const entry of BOOK_ENTRIES) {
      if (/^\d/.test(entry.canonical)) continue;
      if (new RegExp(`^(?:${entry.pattern})$`, "i").test(inner)) {
        return `${numbered[1]} ${entry.canonical}`;
      }
    }
  }
  return rawBook.replace(/\s+/g, " ");
}

function parseOneReference(match: string): ParsedScriptureReference | null {
  const core = match.trim().replace(/\s+/g, " ");
  const m = core.match(
    /^((?:[1-3]\s+)?(?:.+?))\s+(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)?$/i,
  );
  if (!m) return null;

  const prefix = m[1].match(/^([1-3])\s+/)?.[1];
  const bookRaw = m[1];
  const book = resolveBook(bookRaw);
  const chapter = Number(m[2]);
  const verseStart = m[3] ? Number(m[3]) : undefined;
  const verseEnd = m[4] ? Number(m[4]) : undefined;
  if (!book || !chapter || (m[3] && !verseStart)) return null;

  const label = verseStart == null
    ? `${book} ${chapter}`
    : verseEnd && verseEnd !== verseStart
      ? `${book} ${chapter}:${verseStart}–${verseEnd}`
      : `${book} ${chapter}:${verseStart}`;

  const passageQuery = verseStart == null
    ? `${book} ${chapter}`
    : verseEnd
      ? `${book} ${chapter}:${verseStart}-${verseEnd}`
      : `${book} ${chapter}:${verseStart}`;

  const id = passageQuery.toLowerCase().replace(/\s+/g, "-");

  return {
    id,
    raw: match,
    label,
    book,
    chapter,
    verseStart,
    verseEnd,
    testamentPrefix: prefix ? (Number(prefix) as 1 | 2 | 3) : undefined,
    passageQuery,
  };
}

/** Split text into plain segments and scripture references (skips http URLs). */
export function splitScriptureReferences(text: string): { type: "text" | "ref"; value: string; ref?: ParsedScriptureReference }[] {
  if (!text.trim()) return [{ type: "text", value: text }];

  const parts: { type: "text" | "ref"; value: string; ref?: ParsedScriptureReference }[] = [];
  let cursor = 0;
  const urlSpans: { start: number; end: number }[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    urlSpans.push({ start, end: start + m[0].length });
  }

  function insideUrl(index: number) {
    return urlSpans.some((span) => index >= span.start && index < span.end);
  }

  for (const m of text.matchAll(REFERENCE_RE)) {
    const start = m.index ?? 0;
    if (insideUrl(start)) continue;
    const raw = m[1];
    const parsed = parseOneReference(raw);
    if (!parsed) continue;
    if (start > cursor) {
      parts.push({ type: "text", value: text.slice(cursor, start) });
    }
    parts.push({ type: "ref", value: raw, ref: parsed });
    cursor = start + raw.length;
  }

  if (cursor < text.length) {
    parts.push({ type: "text", value: text.slice(cursor) });
  }

  if (!parts.length) {
    return [{ type: "text", value: text }];
  }

  return parts;
}

/** Ordered unique scripture references in a text block. */
export function findScriptureReferencesInText(text: string): ParsedScriptureReference[] {
  const seen = new Set<string>();
  const found: ParsedScriptureReference[] = [];
  for (const segment of splitScriptureReferences(text)) {
    if (segment.type !== "ref" || !segment.ref) continue;
    if (seen.has(segment.ref.id)) continue;
    seen.add(segment.ref.id);
    found.push(segment.ref);
  }
  return found;
}

export function findScriptureReferencesInList(texts: string[]): ParsedScriptureReference[] {
  const seen = new Set<string>();
  const found: ParsedScriptureReference[] = [];
  for (const text of texts) {
    for (const ref of findScriptureReferencesInText(text)) {
      if (seen.has(ref.id)) continue;
      seen.add(ref.id);
      found.push(ref);
    }
  }
  return found;
}

/** Detect explicit translation markers in text (does not guess from wording). */
export function detectTranslationFromText(text: string): BibleTranslationId | null {
  const haystack = text;
  const paren = haystack.match(/\((?:version:?\s*)?(KJV|NKJV|NIV|ESV|NLT|AMPC|AMP|NASB)\)/i);
  if (paren) return paren[1]!.toUpperCase() as BibleTranslationId;
  const bracket = haystack.match(/\[(?:KJV|NKJV|NIV|ESV|NLT|AMPC|AMP|NASB)\]/i);
  if (bracket) return bracket[0].replace(/[\[\]]/g, "").toUpperCase() as BibleTranslationId;

  const named = [
    [/King James Version/i, "KJV"],
    [/New King James Version/i, "NKJV"],
    [/New International Version/i, "NIV"],
    [/English Standard Version/i, "ESV"],
    [/New Living Translation/i, "NLT"],
    [/Amplified Bible, Classic Edition/i, "AMPC"],
    [/Amplified Bible/i, "AMP"],
    [/New American Standard Bible/i, "NASB"],
  ] as const;

  for (const [re, id] of named) {
    if (re.test(haystack)) return id;
  }

  const loose = haystack.match(/\b(KJV|NKJV|NIV|ESV|NLT|AMPC|AMP|NASB)\b/);
  if (loose) return loose[1]!.toUpperCase() as BibleTranslationId;

  return null;
}