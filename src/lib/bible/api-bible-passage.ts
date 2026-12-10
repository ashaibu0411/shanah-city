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

function daysInUtcMonth(year: number, monthIndex: number) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** API.Bible resets the 5,000-call allowance at 00:00 UTC on the app's billing day. */
export function readApiBibleBillingDay(raw = process.env.API_BIBLE_BILLING_DAY) {
  const day = Number(String(raw ?? "").trim());
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  return day;
}

export function bibleUsagePeriod(now = new Date(), billingDay = readApiBibleBillingDay()) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const date = now.getUTCDate();
  if (billingDay == null) {
    return {
      key: `utc-${year}-${String(month + 1).padStart(2, "0")}`,
      provisional: true,
      billingDay: null,
      resetsAt: new Date(Date.UTC(year, month + 1, 1)).toISOString(),
    };
  }
  const inCurrentMonth = date >= Math.min(billingDay, daysInUtcMonth(year, month));
  const start = new Date(Date.UTC(year, inCurrentMonth ? month : month - 1, 1));
  const startDay = Math.min(billingDay, daysInUtcMonth(start.getUTCFullYear(), start.getUTCMonth()));
  const periodStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), startDay));
  const next = new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + 1, 1));
  const nextDay = Math.min(billingDay, daysInUtcMonth(next.getUTCFullYear(), next.getUTCMonth()));
  return {
    key: periodStart.toISOString().slice(0, 10),
    provisional: false,
    billingDay,
    resetsAt: new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), nextDay)).toISOString(),
  };
}

export function bibleUsageWarning(count: number): "none" | "75" | "90" | "exhausted" {
  if (count >= API_BIBLE_MONTHLY_ALLOWANCE) return "exhausted";
  if (count >= Math.ceil(API_BIBLE_MONTHLY_ALLOWANCE * 0.9)) return "90";
  if (count >= Math.ceil(API_BIBLE_MONTHLY_ALLOWANCE * 0.75)) return "75";
  return "none";
}

export function readApiBibleKey(raw = process.env.API_BIBLE_KEY) {
  const original = String(raw ?? "");
  let value = original.trim().replace(/^\uFEFF/, "");
  const wrappedInQuotes = value.length >= 2 && ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'")));
  if (wrappedInQuotes) value = value.slice(1, -1).trim();
  const hadInternalWhitespace = /\s/.test(value);
  value = value.replace(/\s+/g, "");
  const charset = value.length === 0 ? "empty" : /^[A-Za-z0-9._~-]+$/.test(value) ? "token" : "other";
  return {
    key: value,
    length: value.length,
    hadOuterWhitespace: original !== original.trim(),
    wrappedInQuotes,
    hadInternalWhitespace,
    charset,
  };
}

/** Provider error text only. Long tokens and the API key are not included. */
export function sanitizedProviderDetail(body: unknown, secret = "") {
  if (!body || typeof body !== "object") return "unparsed";
  const record = body as Record<string, unknown>;
  const parts: string[] = [];
  for (const field of ["statusCode", "error", "message", "code"]) {
    const value = record[field];
    if (typeof value === "number" && Number.isFinite(value)) {
      parts.push(`${field}=${value}`);
      continue;
    }
    if (typeof value !== "string") continue;
    let text = value.replace(/\s+/g, " ").trim().slice(0, 160);
    if (!text) continue;
    if ((secret && text.includes(secret)) || /[A-Za-z0-9_-]{24,}/.test(text)) text = "redacted";
    parts.push(`${field}=${text}`);
  }
  return parts.join(" ") || "no-message";
}

export function apiBibleCopyrightedEnabled() {
  if (process.env.API_BIBLE_COPYRIGHTED_ENABLED === "false") return false;
  return readApiBibleKey().length > 0;
}

type ApiBibleCatalogRow = { id?: string; abbreviation?: string; abbreviationLocal?: string };

/** Match NKJV, NLT, or AMP exactly. API.Bible often puts the short code in abbreviationLocal. */
export function matchApiBibleEdition(abbreviation: string, rows: ApiBibleCatalogRow[]) {
  const wanted = abbreviation.trim().toUpperCase();
  const matches = rows.filter((row) => {
    const fields = [row.abbreviation, row.abbreviationLocal].map((value) => String(value ?? "").trim().toUpperCase());
    return fields.includes(wanted);
  });
  if (matches.length !== 1) return null;
  const bibleId = matches[0]?.id?.trim() || "";
  return bibleId || null;
}
