"use client";

import {
  buildVisionHistory,
  type VisionHistoryAudit,
  type VisionHistoryComment,
  type VisionHistoryPerson,
} from "@/lib/vision-history";

const linkButton = "inline-flex min-h-11 items-center text-base font-bold text-blue-800 underline-offset-4 hover:underline dark:text-blue-200";

function HistoryList({
  entries,
  onViewSuggestion,
}: {
  entries: ReturnType<typeof buildVisionHistory>["pastoral"];
  onViewSuggestion?: (commentId: string) => void;
}) {
  if (!entries.length) return <p className="text-base text-slate-600 dark:text-slate-300">Nothing recorded yet.</p>;
  return (
    <ol className="mt-3 border-l border-slate-300 dark:border-slate-600">
      {entries.map(entry => (
        <li key={entry.id} className="relative py-3 pl-4">
          <span className="absolute -left-[5px] top-5 h-2 w-2 rounded-full bg-slate-500 dark:bg-slate-300" aria-hidden="true" />
          <p className="text-base font-bold leading-snug text-slate-950 dark:text-white">{entry.title}</p>
          <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">{entry.when}</p>
          {entry.lines.map((line, index) => (
            <p key={entry.id + "-" + index} className="mt-2 whitespace-pre-wrap break-words text-base leading-relaxed text-slate-800 dark:text-slate-100">{line}</p>
          ))}
          {entry.suggestionId ? (
            <button type="button" className={linkButton} onClick={() => {
              const commentId = entry.suggestionId || "";
              onViewSuggestion?.(commentId);
              document.getElementById("vision-comment-" + commentId)?.scrollIntoView({ block: "start", behavior: "smooth" });
            }}>View suggestion</button>
          ) : null}
          {entry.href && entry.linkLabel ? (
            <a className={linkButton} href={entry.href}>{entry.linkLabel}</a>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export function VisionApprovalHistory({
  audits,
  comments,
  people,
  onViewSuggestion,
}: {
  audits: VisionHistoryAudit[];
  comments: VisionHistoryComment[];
  people: VisionHistoryPerson[];
  onViewSuggestion?: (commentId: string) => void;
}) {
  const history = buildVisionHistory({ audits, comments, people });
  return (
    <div className="border-t border-slate-200 pt-6 dark:border-slate-600">
      <h4 className="text-xl font-extrabold text-slate-950 dark:text-white">Approval & review history</h4>
      <HistoryList entries={history.pastoral} onViewSuggestion={onViewSuggestion} />
      <h4 className="mt-6 text-xl font-extrabold text-slate-950 dark:text-white">Notification activity</h4>
      <HistoryList entries={history.notifications} />
      {history.diagnostics.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer py-2 text-base font-bold text-slate-800 dark:text-slate-100">Diagnostics</summary>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">Delivery notes for authorized leadership. Identifiers stay hidden.</p>
          <ul className="mt-2 space-y-3">
            {history.diagnostics.map(entry => (
              <li key={entry.id} className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                <span className="font-semibold">{entry.when}</span>
                <span className="mt-1 block">{entry.summary}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
