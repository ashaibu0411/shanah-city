"use client";

import type { ReactNode } from "react";
import { isVisionHeading, visionListLine, visionReadingBlocks, VISION_MONTH_LABEL } from "@/lib/vision-document-format";

/** Accessible presentation for existing plain-text briefs; never edits stored text. */
function renderInline(text: string): ReactNode {
  const colon = text.match(/^([^:]{3,48}:)\s+(.+)$/);
  if (colon) return <><strong className="font-bold text-slate-950 dark:text-white">{colon[1]}</strong> {colon[2]}</>;
  return text;
}

function ReadingBody({ text }: { text: string }) {
  return <div className="vision-reading-body min-w-0 space-y-4">
    {visionReadingBlocks(text).map((block, index) => block.kind === "months"
      ? <ul key={index} className="list-disc space-y-3 pl-6 marker:text-slate-600 dark:marker:text-slate-300" aria-label="Proposed gathering months">
        {block.items.map((item, i) => <li key={i} className="break-words pl-1">{renderInline(item)}</li>)}
      </ul>
      : <p key={index} className="min-w-0 break-words font-normal">{renderInline(block.text)}</p>)}
  </div>;
}

export function VisionDocument({ content, onSuggest }: { content: string; onSuggest?: (section: string) => void }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n").map(line => line.trim()).filter(Boolean);
  return (
    <article className="reading-prose w-full min-w-0 space-y-5 font-sans text-[17px] font-normal leading-[1.6] tracking-normal text-slate-800 dark:text-slate-100 sm:text-[18px] sm:leading-[1.65]">
      {lines.map((text, index) => {
        if (isVisionHeading(text)) {
          return <div key={index} className="!mt-8 min-w-0 space-y-3 border-b border-slate-200 dark:border-slate-600 pb-4 first:!mt-0">
            <h3 className="w-full min-w-0 whitespace-normal break-words text-[20px] font-semibold leading-[1.35] tracking-normal text-slate-950 dark:text-white sm:text-[22px]">{text}</h3>
            {onSuggest && <button type="button" className="inline-flex min-h-[44px] max-w-full items-center justify-center whitespace-normal rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 px-4 py-2.5 text-sm font-semibold text-blue-800 dark:text-blue-200" onClick={() => onSuggest(text)}>Suggest change</button>}
          </div>;
        }
        const item = visionListLine(text);
        if (item) return (
          <div key={index} className="flex min-w-0 items-start gap-3 pl-1">
            <span aria-hidden className="min-w-7 flex-none font-semibold text-blue-800 dark:text-blue-200">{item.marker}</span>
            <div className="min-w-0 flex-1"><ReadingBody text={item.text} /></div>
          </div>
        );
        const calendarMonth = text.match(VISION_MONTH_LABEL)?.[1];
        const priority = text.match(/^(Priority [1-5]|Training (?:One|Two|Three))\s*[—–:-]/)?.[1];
        const subject = calendarMonth ? "calendar:" + calendarMonth : priority || null;
        return <div key={index} className={subject && onSuggest ? "min-w-0 space-y-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/60 p-4" : "min-w-0"}>
          <ReadingBody text={text} />
          {subject && onSuggest && <button type="button" className="inline-flex rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-bold text-blue-800 dark:text-blue-200" onClick={() => onSuggest(subject)}>{calendarMonth ? "Suggest a change for " + calendarMonth : "Suggest a change to " + priority}</button>}
        </div>;
      })}
    </article>
  );
}
