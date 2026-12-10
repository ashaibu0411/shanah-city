import type { BibleTranslationId } from "@/lib/bible/bible-translations";
import { findScriptureReferencesInText, type ParsedScriptureReference } from "@/lib/bible/scripture-references";

export type AboutScriptureLinkPlan = {
  label: string;
  mode: "reader";
  ref: ParsedScriptureReference;
  translation?: BibleTranslationId;
};

/** Split the existing belief citation line without changing its wording. */
export function splitBeliefReferences(reference: string) {
  return reference.split(";").map((part) => part.trim()).filter(Boolean);
}

function readerReference(label: string): ParsedScriptureReference {
  const found = findScriptureReferencesInText(label);
  if (found[0]) return found[0];
  const passageQuery = label.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  return {
    id: `about-${passageQuery.toLowerCase()}`,
    raw: label,
    label,
    book: passageQuery,
    chapter: 0,
    passageQuery,
  };
}

/**
 * Open every citation in the scripture reader.
 * Copyrighted translations stay in the reader with an explanation instead of leaving the app.
 */
export function planAboutScriptureLink(label: string, version?: "AMPC"): AboutScriptureLinkPlan {
  const trimmed = label.trim();
  return {
    label: trimmed,
    mode: "reader",
    ref: readerReference(trimmed),
    translation: version === "AMPC" ? "AMPC" : undefined,
  };
}
