import { richTextToPlain } from "@/lib/rich-text";
import type { Devotion } from "@/lib/types";

export type DevotionChapter = { label: string; seconds: number };
export const DEVOTION_VOICES = [
  { id: "en-US-Neural2-D", label: "Pastoral male (US)", languageCode: "en-US" },
  { id: "en-US-Neural2-F", label: "Pastoral female (US)", languageCode: "en-US" },
  { id: "en-GB-Neural2-D", label: "Warm African-English male (audition)", languageCode: "en-GB" },
  { id: "en-GB-Neural2-F", label: "Warm African-English female (audition)", languageCode: "en-GB" },
  { id: "en-AU-Neural2-D", label: "Warm global English male (audition)", languageCode: "en-AU" },
] as const;
export const DEVOTION_SAMPLE = "Welcome to the Shanah City Daily Devotional. Let us take a moment to be still and prepare our hearts for today’s reading.";
export const DEVOTION_RATE_PER_CHARACTER = 0.000016;
export const DEVOTION_RECORDING_MAX_BYTES = 25 * 1024 * 1024;
export const DEVOTION_SERVER_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
export const DEVOTION_AI_AUDIO_NAME = "AI-generated narration";

const bibleBooks = "Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|Samuel|Kings|Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of (?:Solomon|Songs)|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|Corinthians|Galatians|Ephesians|Philippians|Colossians|Thessalonians|Timothy|Titus|Philemon|Hebrews|James|Peter|Jude|Revelation";

export function spokenScripture(text: string) {
  return text.replace(new RegExp(`\\b(?:([1-3])\\s+)?(${bibleBooks})\\s+(\\d+):(\\d+)(?:\\s*[-–—]\\s*(\\d+))?`, "gi"),
    (_, number, book, chapter, verse, end) =>
      `${number ? ["", "First", "Second", "Third"][Number(number)] + " " : ""}${book}, chapter ${chapter}, verse${end ? "s" : ""} ${verse}${end ? ` through ${end}` : ""}`);
}

export function devotionNarrationSections(devotion: Pick<Devotion, "title" | "date" | "verse" | "reference" | "content" | "prayer">) {
  const sections: { label: string; text: string }[] = [
    { label: "Introduction", text: `Welcome to the Shanah City Daily Devotional. ${devotion.date}. ${devotion.title}.` },
  ];
  if (devotion.reference || devotion.verse) {
    sections.push({ label: "Main Scripture", text: [devotion.reference, devotion.verse].filter(Boolean).join(". ") });
  }

  let label = "Devotional message";
  let lines: string[] = [];
  const flush = () => {
    const text = lines.join("\n").trim();
    if (text) sections.push({ label, text });
    lines = [];
  };
  for (const line of devotion.content.split(/\r?\n/).map(richTextToPlain)) {
    const heading = line.match(/^\s*(?:#{1,4}\s*)?(Main Scripture|Scripture Reading|Devotional Message|Prayer Points?|Prayers?|Declaration|Further Stud(?:y|ies))\s*[:.]?\s*(.*)$/i);
    if (heading && (!heading[2] || /:/.test(line.slice(0, heading[1].length + 5)))) {
      flush();
      label = heading[1];
      if (heading[2]) lines.push(heading[2]);
    } else {
      lines.push(line);
    }
  }
  flush();
  const legacyPrayer = devotion.prayer.split(/\r?\n/).map(richTextToPlain).filter(Boolean).join("\n");
  if (legacyPrayer) {
    const declarationIndex = sections.findIndex((section) => /declaration|further stud/i.test(section.label));
    sections.splice(declarationIndex < 0 ? sections.length : declarationIndex, 0, { label: "Prayer", text: legacyPrayer });
  }
  sections.push({ label: "Closing", text: "May God bless you today. Amen." });
  return sections.map((section) => ({ ...section, text: spokenScripture(section.text.split("\n").map(richTextToPlain).join("\n")) }));
}

function xml(text: string) {
  return text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character]!);
}

export function devotionSsml(sections: ReturnType<typeof devotionNarrationSections>) {
  return `<speak>${sections.map(({ label, text }, index) => {
    const chunks = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
    const pause = /prayer/i.test(label) ? "1000ms" : "350ms";
    const announce = /prayer|declaration|further stud/i.test(label) ? `${xml(label)}.<break time="450ms"/>` : "";
    return `<mark name="section${index}"/>${announce}${chunks.map(xml).join(`<break time="${pause}"/>`)}<break time="650ms"/>`;
  }).join("")}</speak>`;
}

export function devotionRecordingUrl(id: string) {
  return `/api/devotions/audio/recording/${encodeURIComponent(id)}`;
}
