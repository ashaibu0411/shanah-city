"use client";

import { useEffect, useMemo, useState } from "react";
import { splitScriptureReferences } from "@/lib/bible/scripture-references";
import { useDevotionScripture } from "@/components/devotions/DevotionScriptureContext";
import {
  parseDevotionReading,
  type DevotionInline,
} from "@/lib/devotion-reading";

const SCALE_KEY = "shanah-devotion-reading-scale";
const BOOKMARK_KEY = "shanah-devotion-bookmarks";
const SCALE_EVENT = "shanah-devotion-reading-scale";
const LINK_CLASS =
  "font-semibold text-blue-800 underline decoration-blue-800/30 underline-offset-[3px] hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-200";

type ReadingScale = "sm" | "md" | "lg";

function readScale(): ReadingScale {
  if (typeof window === "undefined") return "md";
  const stored = window.localStorage.getItem(SCALE_KEY);
  return stored === "sm" || stored === "lg" ? stored : "md";
}

function readBookmarks() {
  if (typeof window === "undefined") return [] as string[];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BOOKMARK_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeScale(scale: ReadingScale) {
  window.localStorage.setItem(SCALE_KEY, scale);
  window.dispatchEvent(new Event(SCALE_EVENT));
}

function InlineText({ inline }: { inline: DevotionInline }) {
  const scripture = useDevotionScripture();
  const parts = useMemo(() => splitScriptureReferences(inline.text), [inline.text]);
  const content = parts.map((part, index) => {
    if (part.type === "text" || !scripture || !part.ref) {
      return <span key={index}>{part.value}</span>;
    }
    return (
      <button
        key={`${part.ref.id}-${index}`}
        type="button"
        className={`${LINK_CLASS} inline align-baseline`}
        onClick={() => scripture.openScripture(part.ref!)}
      >
        {part.value}
      </button>
    );
  });

  if (inline.type === "bold") return <strong>{content}</strong>;
  if (inline.type === "italic") return <em>{content}</em>;
  return <>{content}</>;
}

function InlineRun({ inlines }: { inlines: DevotionInline[] }) {
  return (
    <>
      {inlines.map((inline, index) => (
        <InlineText key={index} inline={inline} />
      ))}
    </>
  );
}

export function DevotionReadingTools({ devotionId }: { devotionId?: string }) {
  const [scale, setScale] = useState<ReadingScale>("md");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setScale(readScale());
    setSaved(devotionId ? readBookmarks().includes(devotionId) : false);
    const onScale = () => setScale(readScale());
    window.addEventListener(SCALE_EVENT, onScale);
    return () => window.removeEventListener(SCALE_EVENT, onScale);
  }, [devotionId]);

  function chooseScale(next: ReadingScale) {
    try {
      writeScale(next);
    } catch {
      setScale(next);
    }
  }

  function toggleBookmark() {
    if (!devotionId) return;
    try {
      const current = readBookmarks();
      const next = current.includes(devotionId)
        ? current.filter((id) => id !== devotionId)
        : [...current, devotionId];
      window.localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
      setSaved(next.includes(devotionId));
    } catch {
      setSaved((value) => !value);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
      <span className="font-medium">Text size</span>
      {(
        [
          ["sm", "Smaller"],
          ["md", "Default"],
          ["lg", "Larger"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={scale === value}
          onClick={() => chooseScale(value)}
          className={`min-h-11 rounded-full px-3 py-2 font-semibold ring-1 ring-current/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
            scale === value ? "bg-night-900 text-sand-50 dark:bg-sand-100 dark:text-night-900" : ""
          }`}
        >
          {label}
        </button>
      ))}
      {devotionId ? (
        <button
          type="button"
          aria-pressed={saved}
          onClick={toggleBookmark}
          className="min-h-11 rounded-full px-3 py-2 font-semibold ring-1 ring-current/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {saved ? "Saved on this device" : "Save this reading"}
        </button>
      ) : null}
    </div>
  );
}

export function DevotionReading({ text, className = "" }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseDevotionReading(text), [text]);
  const [scale, setScale] = useState<ReadingScale>("md");

  useEffect(() => {
    setScale(readScale());
    const onScale = () => setScale(readScale());
    window.addEventListener(SCALE_EVENT, onScale);
    return () => window.removeEventListener(SCALE_EVENT, onScale);
  }, []);

  if (blocks.length === 0) return null;

  return (
    <div className={`devotion-reading ${className}`.trim()} data-scale={scale}>
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <h3 key={index} className="devotion-reading-heading" data-section={block.section}>
              {block.text}
            </h3>
          );
        }
        if (block.type === "ordered") {
          return (
            <ol key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <InlineRun inlines={item} />
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === "unordered") {
          return (
            <ul key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <InlineRun inlines={item} />
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "scripture") {
          return (
            <p key={index} className="devotion-reading-scripture">
              <InlineRun inlines={block.inlines} />
            </p>
          );
        }
        return (
          <p key={index}>
            <InlineRun inlines={block.inlines} />
          </p>
        );
      })}
    </div>
  );
}
