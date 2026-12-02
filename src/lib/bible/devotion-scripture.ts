import {
  DEFAULT_BIBLE_TRANSLATION,
  isBibleTranslationId,
  type BibleTranslationId,
} from "@/lib/bible/bible-translations";
import {
  detectTranslationFromText,
  findScriptureReferencesInList,
  type ParsedScriptureReference,
} from "@/lib/bible/scripture-references";
import { richTextToPlain } from "@/lib/rich-text";
import type { Devotion } from "@/lib/types";

export function resolveDevotionTranslation(devotion: Pick<Devotion, "scriptureTranslation" | "reference" | "verse" | "content" | "prayer">): BibleTranslationId {
  if (devotion.scriptureTranslation && isBibleTranslationId(devotion.scriptureTranslation)) {
    return devotion.scriptureTranslation;
  }

  const mainScriptureBlob = extractMainScriptureText(devotion.content);
  const detected =
    detectTranslationFromText(devotion.reference) ??
    detectTranslationFromText(devotion.verse) ??
    detectTranslationFromText(mainScriptureBlob) ??
    detectTranslationFromText(devotion.content);

  return detected ?? DEFAULT_BIBLE_TRANSLATION;
}

function extractMainScriptureText(content: string) {
  const lines = content.split(/\r?\n/);
  let capture = "";
  let inMain = false;
  for (const line of lines) {
    const plain = richTextToPlain(line);
    const heading = plain.match(/^(main scripture|scripture reading)\b/i);
    if (heading) {
      inMain = true;
      const rest = plain.replace(/^(main scripture|scripture reading)\s*[:.]?\s*/i, "").trim();
      if (rest) capture += `${rest}\n`;
      continue;
    }
    if (/^(devotional message|prayer|declaration|further stud)/i.test(plain)) {
      inMain = false;
    }
    if (inMain) capture += `${plain}\n`;
  }
  return capture;
}

export function catalogDevotionScriptureReferences(devotion: Pick<Devotion, "reference" | "verse" | "content" | "prayer">): ParsedScriptureReference[] {
  const blocks = [
    devotion.reference,
    devotion.verse,
    devotion.content,
    devotion.prayer,
  ].filter(Boolean);

  const plain = blocks.map((block) => richTextToPlain(block));
  return findScriptureReferencesInList(plain);
}