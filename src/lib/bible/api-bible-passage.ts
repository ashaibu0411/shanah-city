import { findScriptureReferencesInText } from "@/lib/bible/scripture-references";

const BOOK_IDS: Record<string, string> = {
  Genesis: "GEN",
  Exodus: "EXO",
  Leviticus: "LEV",
  Numbers: "NUM",
  Deuteronomy: "DEU",
  Joshua: "JOS",
  Judges: "JDG",
  Ruth: "RUT",
  "1 Samuel": "1SA",
  "2 Samuel": "2SA",
  "1 Kings": "1KI",
  "2 Kings": "2KI",
  "1 Chronicles": "1CH",
  "2 Chronicles": "2CH",
  Ezra: "EZR",
  Nehemiah: "NEH",
  Esther: "EST",
  Job: "JOB",
  Psalms: "PSA",
  Proverbs: "PRO",
  Ecclesiastes: "ECC",
  "Song of Solomon": "SNG",
  Isaiah: "ISA",
  Jeremiah: "JER",
  Lamentations: "LAM",
  Ezekiel: "EZK",
  Daniel: "DAN",
  Hosea: "HOS",
  Joel: "JOL",
  Amos: "AMO",
  Obadiah: "OBA",
  Jonah: "JON",
  Micah: "MIC",
  Nahum: "NAM",
  Habakkuk: "HAB",
  Zephaniah: "ZEP",
  Haggai: "HAG",
  Zechariah: "ZEC",
  Malachi: "MAL",
  Matthew: "MAT",
  Mark: "MRK",
  Luke: "LUK",
  John: "JHN",
  Acts: "ACT",
  Romans: "ROM",
  "1 Corinthians": "1CO",
  "2 Corinthians": "2CO",
  Galatians: "GAL",
  Ephesians: "EPH",
  Philippians: "PHP",
  Colossians: "COL",
  "1 Thessalonians": "1TH",
  "2 Thessalonians": "2TH",
  "1 Timothy": "1TI",
  "2 Timothy": "2TI",
  Titus: "TIT",
  Philemon: "PHM",
  Hebrews: "HEB",
  James: "JAS",
  "1 Peter": "1PE",
  "2 Peter": "2PE",
  "1 John": "1JN",
  "2 John": "2JN",
  "3 John": "3JN",
  Jude: "JUD",
  Revelation: "REV",
};

export type ApiBiblePassageTarget = {
  passageId: string;
  path: "verses" | "passages" | "chapters";
};

export function apiBiblePassageTarget(reference: string): ApiBiblePassageTarget | null {
  const parsed = findScriptureReferencesInText(reference)[0];
  if (!parsed) return null;
  const bookId = BOOK_IDS[parsed.book];
  if (!bookId) return null;
  if (parsed.verseStart == null) {
    return { passageId: `${bookId}.${parsed.chapter}`, path: "chapters" };
  }
  const start = `${bookId}.${parsed.chapter}.${parsed.verseStart}`;
  if (parsed.verseEnd && parsed.verseEnd !== parsed.verseStart) {
    return { passageId: `${start}-${bookId}.${parsed.chapter}.${parsed.verseEnd}`, path: "passages" };
  }
  return { passageId: start, path: "verses" };
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#8220;|&ldquo;/g, "“")
    .replace(/&#8221;|&rdquo;/g, "”")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export function versesFromApiBibleHtml(html: string): { verse: number; text: string }[] {
  const withoutNotes = html
    .replace(/<span[^>]*class="[^"]*\b(?:note|f|fr|ft|fq|fqa|xo|xt)\b[^"]*"[^>]*>[\s\S]*?<\/span>/gi, "")
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "");
  const matches = [...withoutNotes.matchAll(/<span[^>]*data-number="(\d+)"[^>]*>[\s\S]*?<\/span>/gi)];
  const verses: { verse: number; text: string }[] = [];
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]!;
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < matches.length ? (matches[index + 1]!.index ?? withoutNotes.length) : withoutNotes.length;
    const text = decodeEntities(withoutNotes.slice(start, end).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    const verse = Number(match[1]);
    if (!text || !Number.isFinite(verse)) continue;
    const previous = verses.at(-1);
    if (previous && previous.verse === verse) previous.text = `${previous.text} ${text}`;
    else verses.push({ verse, text });
  }
  return verses;
}

export const API_BIBLE_MONTHLY_ALLOWANCE = 5000;

export function bibleUsageMonthKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "00";
  return `${year}-${month}`;
}

export function bibleUsageWarning(count: number): "none" | "75" | "90" | "exhausted" {
  if (count >= API_BIBLE_MONTHLY_ALLOWANCE) return "exhausted";
  if (count >= Math.ceil(API_BIBLE_MONTHLY_ALLOWANCE * 0.9)) return "90";
  if (count >= Math.ceil(API_BIBLE_MONTHLY_ALLOWANCE * 0.75)) return "75";
  return "none";
}

export function apiBibleCopyrightedEnabled() {
  return process.env.API_BIBLE_COPYRIGHTED_ENABLED === "true";
}
