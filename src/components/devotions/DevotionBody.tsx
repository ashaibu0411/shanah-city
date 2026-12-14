import type { Devotion } from "@/lib/types";
import { devotionHasLegacySections } from "@/lib/devotion-utils";
import { DevotionReading } from "@/components/devotions/DevotionReading";
import { ScriptureAwareRichText } from "@/components/devotions/ScriptureAwareRichText";
export function DevotionBody({
  devotion,
  className = "",
}: {
  devotion: Devotion;
  className?: string;
}) {
  const legacy = devotionHasLegacySections(devotion);

  if (!legacy) {
    return (
      <div className={`text-base leading-7 text-night-700 dark:text-sand-200 ${className}`.trim()}>
        <DevotionReading text={devotion.content} />
      </div>
    );
  }

  return (
    <div className={className}>
      {(devotion.verse || devotion.reference) && (
        <blockquote className="border-l-4 border-sand-400 pl-4 italic text-night-700 dark:text-sand-200">
          {devotion.verse ? (
            <>
              &ldquo;
              <ScriptureAwareRichText text={devotion.verse} className="inline" />
              &rdquo;
            </>
          ) : null}
          {devotion.reference ? (
            <footer className="mt-2 not-italic text-sm font-semibold text-night-500 dark:text-sand-300">
              — <ScriptureAwareRichText text={devotion.reference} className="inline" />
            </footer>
          ) : null}
        </blockquote>
      )}

      {devotion.content ? (
        <div className="mt-4 text-base leading-7 text-night-700 dark:text-sand-200">
          <DevotionReading text={devotion.content} />
        </div>
      ) : null}

      {devotion.prayer ? (
        <div className="mt-4 rounded-xl bg-sand-50 p-3 text-sm text-night-600 dark:bg-[var(--color-bg-soft)] dark:text-sand-200">
          <span className="font-semibold text-night-800 dark:text-sand-50">Prayer: </span>
          <DevotionReading text={devotion.prayer} className="inline" />
        </div>
      ) : null}
    </div>
  );
}
