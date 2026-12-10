import {
  bibleGatewayPassageUrl,
  getBibleTranslation,
  passageMatchesRequestedTranslation,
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
      kind: "unavailable";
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
  translation_id?: string;
  translation_name?: string;
};

function unavailable(
  reference: string,
  translationId: BibleTranslationId,
  reason: string,
): BiblePassageResult {
  const meta = getBibleTranslation(translationId);
  return {
    kind: "unavailable",
    reference,
    translationId,
    translationLabel: meta.label,
    externalUrl: bibleGatewayPassageUrl(reference, translationId),
    reason,
  };
}

export async function fetchBiblePassage(
  passageQuery: string,
  translationId: BibleTranslationId,
): Promise<BiblePassageResult> {
  const meta = getBibleTranslation(translationId);
  const reference = passageQuery.trim();

  if (!meta.inApp || !meta.bibleApiCode) {
    return unavailable(reference, translationId, meta.licenseNote);
  }

  const url = `https://bible-api.com/${encodeURIComponent(reference)}?translation=${meta.bibleApiCode}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 86_400 },
    });
  } catch {
    return unavailable(reference, translationId, `${meta.label} could not be loaded. You are still in the reader.`);
  }

  if (!response.ok) {
    return unavailable(reference, translationId, `${meta.label} could not be loaded for this passage.`);
  }

  const payload = (await response.json()) as BibleApiResponse;
  if (!passageMatchesRequestedTranslation(meta.bibleApiCode, payload.translation_id)) {
    return unavailable(
      reference,
      translationId,
      `The scripture provider did not return ${meta.label}. That wording is not shown under another translation's name.`,
    );
  }

  const verses = (payload.verses ?? [])
    .map((verse) => ({
      verse: Number(verse.verse),
      text: String(verse.text ?? "").trim(),
    }))
    .filter((verse) => verse.text && Number.isFinite(verse.verse));

  if (!verses.length) {
    return unavailable(reference, translationId, `${meta.label} did not include text for this passage.`);
  }

  const copyText = verses.map((verse) => `${verse.verse} ${verse.text}`).join("\n");
  return {
    kind: "inApp",
    reference: payload.reference?.trim() || reference,
    translationId,
    translationLabel: meta.label,
    verses,
    copyText: `${payload.reference ?? reference} (${meta.label})\n\n${copyText}`,
  };
}
