"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DevotionScriptureReader } from "@/components/devotions/DevotionScriptureReader";
import { planAboutScriptureLink } from "@/lib/about-scripture";
import type { BibleTranslationId } from "@/lib/bible/bible-translations";
import type { ParsedScriptureReference } from "@/lib/bible/scripture-references";

const AboutScriptureContext = createContext<((ref: ParsedScriptureReference, translation?: BibleTranslationId) => void) | null>(null);

export function AboutScriptureProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ParsedScriptureReference | null>(null);
  const [translation, setTranslation] = useState<BibleTranslationId>("KJV");

  return (
    <AboutScriptureContext.Provider value={(ref, nextTranslation) => { setActive(ref); setTranslation(nextTranslation ?? "KJV"); setOpen(true); }}>
      {children}
      <DevotionScriptureReader
        open={open}
        onClose={() => { setOpen(false); setActive(null); }}
        activeRef={active}
        defaultTranslation={translation}
        catalog={active ? [active] : []}
        onNavigate={setActive}
      />
    </AboutScriptureContext.Provider>
  );
}

const linkClass = "font-semibold underline decoration-current/40 underline-offset-[3px] hover:decoration-current";

export function AboutScriptureCite({
  reference,
  className = "",
  label,
  version,
}: {
  reference: string;
  className?: string;
  /** Visible text when it includes a translation marker the reader should not parse. */
  label?: string;
  /** AMPC stays in the reader. Its wording is not licensed for in-app display. */
  version?: "AMPC";
}) {
  const openScripture = useContext(AboutScriptureContext);
  const plan = planAboutScriptureLink(reference, version);
  const visible = label ?? plan.label;
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

  return (
    <button
      type="button"
      className={`${linkClass} ${className}`}
      onPointerDown={stop}
      onClick={(event) => {
        stop(event);
        openScripture?.(plan.ref, plan.translation);
      }}
    >
      {visible}
    </button>
  );
}
