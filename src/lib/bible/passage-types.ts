import type { BibleTranslationId } from "@/lib/bible/bible-translations";

export type BiblePassageVerse = { verse: number; text: string };

export type BiblePassageResult =
  | {
      kind: "inApp";
      reference: string;
      translationId: BibleTranslationId;
      translationLabel: string;
      verses: BiblePassageVerse[];
      copyText: string;
      copyright?: string;
      fumsToken?: string;
      provider?: "bible-api" | "api.bible";
    }
  | {
      kind: "unavailable";
      reference: string;
      translationId: BibleTranslationId;
      translationLabel: string;
      externalUrl: string;
      reason: string;
    };
