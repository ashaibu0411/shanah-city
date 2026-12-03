"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DevotionScriptureReader } from "@/components/devotions/DevotionScriptureReader";
import { planAboutScriptureLink } from "@/lib/about-scripture";
import type { ParsedScriptureReference } from "@/lib/bible/scripture-references";

const AboutScriptureContext = createContext<((ref: ParsedScriptureReference) => void) | null>(null);

export function AboutScriptureProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<ParsedScriptureReference | null>(null);

  return (
    <AboutScriptureContext.Provider value={(ref) => { setActive(ref); setOpen(true); }}>
      {children}
      <DevotionScriptureReader
        open={open}
        onClose={() => { setOpen(false); setActive(null); }}
        activeRef={active}
        defaultTranslation="KJV"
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
  /** AMPC is not an in-app translation, so the citation opens Bible Gateway. */
  version?: "AMPC";
}) {
  const openScripture = useContext(AboutScriptureContext);
  const plan = planAboutScriptureLink(reference, version);
  const visible = label ?? plan.label;
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();

  if (plan.mode === "reader" && openScripture) {
    return (
      <button
        type="button"
        className={`${linkClass} ${className}`}
        onPointerDown={stop}
        onClick={(event) => {
          stop(event);
          openScripture(plan.ref);
        }}
      >
        {visible}
      </button>
    );
  }

  const href = plan.mode === "external" ? plan.href : undefined;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${linkClass} ${className}`}
      onPointerDown={stop}
      onClick={stop}
    >
      {visible}
    </a>
  );
}
