"use client";

import { useDevotionScripture } from "@/components/devotions/DevotionScriptureContext";
import { splitScriptureReferences } from "@/lib/bible/scripture-references";

export function MarriageScriptureText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const scripture = useDevotionScripture();
  const parts = splitScriptureReferences(text);
  const hasReference = parts.some((part) => part.type === "ref" && part.ref);
  if (!scripture || !hasReference) {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.type === "ref" && part.ref ? (
          <button
            key={`${part.ref.id}-${index}`}
            type="button"
            className="marriage-scripture-link"
            onClick={() => scripture.openScripture(part.ref!)}
          >
            {part.value}
          </button>
        ) : (
          <span key={index}>{part.value}</span>
        ),
      )}
    </span>
  );
}
