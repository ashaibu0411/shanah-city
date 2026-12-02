export type BibleTranslationId = "KJV" | "NKJV" | "NIV" | "ESV" | "NLT" | "AMP";

export type BibleTranslationMeta = {
  id: BibleTranslationId;
  label: string;
  /** In-app passage text (public domain / licensed for display). */
  inApp: boolean;
  /** bible-api.com translation slug when inApp */
  bibleApiCode?: string;
  bibleGatewayCode: string;
};

export const BIBLE_TRANSLATIONS: BibleTranslationMeta[] = [
  { id: "KJV", label: "King James Version", inApp: true, bibleApiCode: "kjv", bibleGatewayCode: "KJV" },
  { id: "NKJV", label: "New King James Version", inApp: false, bibleGatewayCode: "NKJV" },
  { id: "NIV", label: "New International Version", inApp: false, bibleGatewayCode: "NIV" },
  { id: "ESV", label: "English Standard Version", inApp: false, bibleGatewayCode: "ESV" },
  { id: "NLT", label: "New Living Translation", inApp: false, bibleGatewayCode: "NLT" },
  { id: "AMP", label: "Amplified Bible", inApp: false, bibleGatewayCode: "AMP" },
];

export const DEFAULT_BIBLE_TRANSLATION: BibleTranslationId = "KJV";

export function isBibleTranslationId(value: string | null | undefined): value is BibleTranslationId {
  return BIBLE_TRANSLATIONS.some((t) => t.id === value);
}

export function getBibleTranslation(id: BibleTranslationId): BibleTranslationMeta {
  return BIBLE_TRANSLATIONS.find((t) => t.id === id) ?? BIBLE_TRANSLATIONS[0]!;
}

export function bibleGatewayPassageUrl(reference: string, translationId: BibleTranslationId) {
  const version = getBibleTranslation(translationId).bibleGatewayCode;
  const params = new URLSearchParams({
    search: reference.trim(),
    version,
  });
  return `https://www.biblegateway.com/passage/?${params.toString()}`;
}