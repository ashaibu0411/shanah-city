import { bibleGatewayPassageUrl } from "@/lib/bible/bible-translations";
import { findScriptureReferencesInText, type ParsedScriptureReference } from "@/lib/bible/scripture-references";

export type AboutScriptureLinkPlan =
  | { label: string; mode: "reader"; ref: ParsedScriptureReference }
  | { label: string; mode: "external"; href: string };

function compact(value: string) {
  return value.toLowerCase().replace(/[–—-]/g, "-").replace(/\s+/g, "");
}

/** Split the existing belief citation line without changing its wording. */
export function splitBeliefReferences(reference: string) {
  return reference.split(";").map((part) => part.trim()).filter(Boolean);
}

/**
 * Open a single KJV passage in the scripture reader.
 * Citations the reader cannot cover in full use the existing Bible Gateway link.
 */
export function planAboutScriptureLink(label: string, version?: "AMPC"): AboutScriptureLinkPlan {
  const trimmed = label.trim();
  if (version === "AMPC") {
    const params = new URLSearchParams({ search: trimmed, version: "AMPC" });
    return {
      label: trimmed,
      mode: "external",
      href: `https://www.biblegateway.com/passage/?${params.toString()}`,
    };
  }
  const found = findScriptureReferencesInText(trimmed);
  const ref = found.length === 1 ? found[0] : null;
  if (ref && (compact(trimmed) === compact(ref.label) || compact(trimmed) === compact(ref.passageQuery))) {
    return { label: trimmed, mode: "reader", ref };
  }
  return {
    label: trimmed,
    mode: "external",
    href: bibleGatewayPassageUrl(trimmed.replace(/[–—]/g, "-"), "KJV"),
  };
}
