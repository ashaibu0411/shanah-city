"use client";

import type { ReactNode } from "react";
import { DevotionScriptureProvider } from "@/components/devotions/DevotionScriptureContext";

const MARRIAGE_SCRIPTURE_CONTEXT = {
  reference: "",
  verse: "",
  content: "",
  prayer: "",
};

export function MarriageScriptureShell({ children }: { children: ReactNode }) {
  return (
    <DevotionScriptureProvider devotion={MARRIAGE_SCRIPTURE_CONTEXT}>
      {children}
    </DevotionScriptureProvider>
  );
}
