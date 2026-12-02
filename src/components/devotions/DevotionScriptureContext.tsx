"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { BibleTranslationId } from "@/lib/bible/bible-translations";
import { catalogDevotionScriptureReferences, resolveDevotionTranslation } from "@/lib/bible/devotion-scripture";
import type { ParsedScriptureReference } from "@/lib/bible/scripture-references";
import type { Devotion } from "@/lib/types";
import { DevotionScriptureReader } from "@/components/devotions/DevotionScriptureReader";

type DevotionScriptureContextValue = {
  defaultTranslation: BibleTranslationId;
  openScripture: (ref: ParsedScriptureReference) => void;
};

const DevotionScriptureContext = createContext<DevotionScriptureContextValue | null>(null);

export function DevotionScriptureProvider({
  devotion,
  children,
}: {
  devotion: Pick<Devotion, "scriptureTranslation" | "reference" | "verse" | "content" | "prayer">;
  children: ReactNode;
}) {
  const scrollYRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [activeRef, setActiveRef] = useState<ParsedScriptureReference | null>(null);

  const catalog = useMemo(() => catalogDevotionScriptureReferences(devotion), [devotion]);
  const defaultTranslation = useMemo(() => resolveDevotionTranslation(devotion), [devotion]);

  const openScripture = useCallback((ref: ParsedScriptureReference) => {
    scrollYRef.current = typeof window !== "undefined" ? window.scrollY : 0;
    setActiveRef(ref);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setActiveRef(null);
    const y = scrollYRef.current;
    if (typeof window !== "undefined") {
      requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" in window ? "instant" : "auto" }));
    }
  }, []);

  const navigate = useCallback((ref: ParsedScriptureReference) => {
    setActiveRef(ref);
  }, []);

  const value = useMemo(
    () => ({ defaultTranslation, openScripture }),
    [defaultTranslation, openScripture],
  );

  return (
    <DevotionScriptureContext.Provider value={value}>
      {children}
      <DevotionScriptureReader
        open={open}
        onClose={close}
        activeRef={activeRef}
        defaultTranslation={defaultTranslation}
        catalog={catalog}
        onNavigate={navigate}
      />
    </DevotionScriptureContext.Provider>
  );
}

export function useDevotionScripture() {
  return useContext(DevotionScriptureContext);
}