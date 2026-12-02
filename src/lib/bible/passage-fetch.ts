import {
  bibleGatewayPassageUrl,
  getBibleTranslation,
  type BibleTranslationId,
} from "@/lib/bible/bible-translations";

export type BiblePassageVerse = { verse: number; text: string };
export type BiblePassageResult =
  | {
      kind: "inApp";
      reference: string;
      translationId: BibleTranslationId;
      translationLabel: string;
      verses: BiblePassageVerse[];
      copyText: string;
    }
  | {
      kind: "external";
      reference: string;
      translationId: BibleTranslationId;
      translationLabel: string;
      externalUrl: string;
      reason: string;
    };

type BibleApiResponse = {
  reference?: string;
  verses?: { verse: number; text: string }[];
  text?: string;
  translation_name?: string;
};

export async function fetchBiblePassage(
  passageQuery: string,
  translationId: BibleTranslationId,
): Promise<BiblePassageResult> {
  const meta = getBibleTranslation(translationId);
  const reference = passageQuery.trim();

  if (!meta.inApp || !meta.bibleApiCode) {
    return {
      kind: "external",
      reference,
      translationId,
      translationLabel: meta.label,
      externalUrl: bibleGatewayPassageUrl(reference, translationId),
      reason: `${meta.label} is not licensed for in-app display. Open the exact passage externally.`,
    };
  }

  const url = `https://bible-api.com/${encodeURIComponent(reference)}?translation=${meta.bibleApiCode}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 86_400 },
  });

  if (!response.ok) {
    return {
      kind: "external",
      reference,
      translationId,
      translationLabel: meta.label,
      externalUrl: bibleGatewayPassageUrl(reference, translationId),
      reason: "Passage could not be loaded in-app.",
    };
  }

  const payload = (await response.json()) as BibleApiResponse;
  const verses = (payload.verses ?? []).map((v) => ({
    verse: Number(v.verse),
    text: String(v.text ?? "").trim(),
  }));

  if (!verses.length) {
    return {
      kind: "external",
      reference,
      translationId,
      translationLabel: meta.label,
      externalUrl: bibleGatewayPassageUrl(reference, translationId),
      reason: "Passage text was not available from the in-app provider.",
    };
  }

  const copyText = verses.map((v) => `${v.verse} ${v.text}`).join("\n");
  return {
    kind: "inApp",
    reference: payload.reference?.trim() || reference,
    translationId,
    translationLabel: payload.translation_name?.trim() || meta.label,
    verses,
    copyText: `${payload.reference ?? reference} (${meta.label})\n\n${copyText}`,
  };
}