export type BibleTranslationId =
  | "KJV"
  | "WEB"
  | "ASV"
  | "NKJV"
  | "NIV"
  | "ESV"
  | "NLT"
  | "AMP"
  | "AMPC"
  | "NASB";

export type BibleTranslationMeta = {
  id: BibleTranslationId;
  label: string;
  /** Public-domain or licensed text that can be shown in the reader. */
  inApp: boolean;
  /** bible-api.com translation slug when inApp */
  bibleApiCode?: string;
  /** Publisher license still required before this wording can be stored in the app. */
  licenseNote: string;
  bibleGatewayCode: string;
};

export const BIBLE_TRANSLATIONS: BibleTranslationMeta[] = [
  {
    id: "KJV",
    label: "King James Version",
    inApp: true,
    bibleApiCode: "kjv",
    licenseNote: "Public domain.",
    bibleGatewayCode: "KJV",
  },
  {
    id: "WEB",
    label: "World English Bible",
    inApp: true,
    bibleApiCode: "web",
    licenseNote: "Public domain.",
    bibleGatewayCode: "WEB",
  },
  {
    id: "ASV",
    label: "American Standard Version",
    inApp: true,
    bibleApiCode: "asv",
    licenseNote: "Public domain (1901).",
    bibleGatewayCode: "ASV",
  },
  {
    id: "NKJV",
    label: "New King James Version",
    inApp: false,
    licenseNote: "The New King James Version stays out of this app until API.Bible confirms it may be read here alongside giving and the Building Fund.",
    bibleGatewayCode: "NKJV",
  },
  {
    id: "NIV",
    label: "New International Version",
    inApp: false,
    licenseNote: "Biblica has not licensed the New International Version for display in this app.",
    bibleGatewayCode: "NIV",
  },
  {
    id: "ESV",
    label: "English Standard Version",
    inApp: false,
    licenseNote: "Crossway has not licensed the English Standard Version for display in this app.",
    bibleGatewayCode: "ESV",
  },
  {
    id: "NLT",
    label: "New Living Translation",
    inApp: false,
    licenseNote: "The New Living Translation stays out of this app until API.Bible confirms it may be read here alongside giving and the Building Fund.",
    bibleGatewayCode: "NLT",
  },
  {
    id: "AMP",
    label: "Amplified Bible",
    inApp: false,
    licenseNote: "The Amplified Bible stays out of this app until API.Bible confirms it may be read here alongside giving and the Building Fund.",
    bibleGatewayCode: "AMP",
  },
  {
    id: "AMPC",
    label: "Amplified Bible, Classic Edition",
    inApp: false,
    licenseNote: "The Lockman Foundation has not licensed the Amplified Bible, Classic Edition for display in this app.",
    bibleGatewayCode: "AMPC",
  },
  {
    id: "NASB",
    label: "New American Standard Bible",
    inApp: false,
    licenseNote: "The Lockman Foundation has not licensed the New American Standard Bible for display in this app.",
    bibleGatewayCode: "NASB",
  },
];

export const DEFAULT_BIBLE_TRANSLATION: BibleTranslationId = "KJV";

const PREFERENCE_KEY = "shanah-bible-translation";

export function isBibleTranslationId(value: string | null | undefined): value is BibleTranslationId {
  return BIBLE_TRANSLATIONS.some((t) => t.id === value);
}

export function getBibleTranslation(id: BibleTranslationId): BibleTranslationMeta {
  return BIBLE_TRANSLATIONS.find((t) => t.id === id) ?? BIBLE_TRANSLATIONS[0]!;
}

export function readPreferredBibleTranslation(): BibleTranslationId | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(PREFERENCE_KEY);
    return isBibleTranslationId(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writePreferredBibleTranslation(id: BibleTranslationId) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCE_KEY, id);
  } catch {
    // Private mode can block storage. The current passage still uses the selection.
  }
}

export function bibleGatewayPassageUrl(reference: string, translationId: BibleTranslationId) {
  const version = getBibleTranslation(translationId).bibleGatewayCode;
  const params = new URLSearchParams({
    search: reference.trim(),
    version,
  });
  return `https://www.biblegateway.com/passage/?${params.toString()}`;
}

export function passageMatchesRequestedTranslation(requestedCode: string, returnedId?: string | null) {
  if (!returnedId?.trim()) return false;
  return returnedId.trim().toLowerCase() === requestedCode.trim().toLowerCase();
}

export const API_BIBLE_TRANSLATION_IDS = ["NKJV", "NLT", "AMP"] as const;
export type ApiBibleTranslationId = (typeof API_BIBLE_TRANSLATION_IDS)[number];

export function isApiBibleTranslation(id: BibleTranslationId): id is ApiBibleTranslationId {
  return (API_BIBLE_TRANSLATION_IDS as readonly string[]).includes(id);
}

export type BibleTranslationAvailability = "inApp" | "waiting" | "external";

/** Copyrighted API.Bible translations stay waiting until the server flag is on. */
export function translationAvailability(id: BibleTranslationId, copyrightedEnabled: boolean): BibleTranslationAvailability {
  if (getBibleTranslation(id).inApp) return "inApp";
  if (isApiBibleTranslation(id)) return copyrightedEnabled ? "inApp" : "waiting";
  return "external";
}
