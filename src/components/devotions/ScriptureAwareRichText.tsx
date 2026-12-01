"use client";

import { useMemo } from "react";
import { splitScriptureReferences } from "@/lib/bible/scripture-references";
import { RichTextContent } from "@/components/ui/RichTextContent";
import { useDevotionScripture } from "@/components/devotions/DevotionScriptureContext";

const LINK_CLASS =
  "font-semibold text-blue-800 underline decoration-blue-800/30 underline-offset-[3px] hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-200";

export function ScriptureAwareRichText({
  text,
  className = "",
  enableLinks = true,
}: {
  text: string;
  className?: string;
  /** Admin preview may omit sheet when provider is absent. */
  enableLinks?: boolean;
}) {
  const scripture = useDevotionScripture();
  const parts = useMemo(() => splitScriptureReferences(text), [text]);

  const hasRefs = parts.some((part) => part.type === "ref");
  if (!hasRefs || !enableLinks || !scripture) {
    return <RichTextContent text={text} className={className} />;
  }

  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (part.type === "text") {
          return part.value ? (
            <RichTextContent key={index} text={part.value} className="inline" />
          ) : null;
        }
        return (
          <button
            key={`${part.ref?.id ?? part.value}-${index}`}
            type="button"
            className={`${LINK_CLASS} inline align-baseline`}
            onClick={() => part.ref && scripture.openScripture(part.ref)}
          >
            {part.value}
          </button>
        );
      })}
    </span>
  );
}