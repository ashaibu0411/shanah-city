"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card } from "@/components/ui";
import {
  TRIVIA_CATEGORIES,
  TRIVIA_DIFFICULTIES,
  TRIVIA_STATUSES,
  type TriviaQuestionRecord,
} from "@/lib/couple-trivia-types";

const inputClass = "min-h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm text-inherit";

type Coverage = {
  total: number;
  byCategory: Record<string, number>;
  byDifficulty: Record<string, number>;
  byStatus: Record<string, number>;
};

export function CouplesTriviaEditor() {
  const [items, setItems] = useState<TriviaQuestionRecord[]>([]);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [duplicates, setDuplicates] = useState<{ question: string; ids: string[] }[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("review");
  const [category, setCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [selected, setSelected] = useState<TriviaQuestionRecord | null>(null);
  const [draft, setDraft] = useState<TriviaQuestionRecord | null>(null);
  const [importText, setImportText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    if (difficulty) params.set("difficulty", difficulty);
    if (status === "review") params.set("queue", "review");
    const response = await fetch(`/api/admin/couples-content/trivia?${params.toString()}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not load trivia.");
    setItems(data.items ?? []);
    setCoverage(data.coverage ?? null);
    setDuplicates(data.duplicates ?? []);
  }, [q, status, category, difficulty]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : "Could not load trivia."));
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/couples-content/trivia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      setNotice("Saved.");
      await load();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-6 p-4">
      <h2 className="text-base font-semibold">Marriage Bible Trivia</h2>
      <p className="mt-1 text-sm opacity-80">
        Review queue for authored questions. New seed rows stay in draft/review until pastoral publish. Seeding never overwrites existing editorial revisions.
      </p>
      {coverage ? (
        <div className="mt-3 text-sm leading-relaxed">
          <p>
            {coverage.total} questions · published {coverage.byStatus.published ?? 0} · review{" "}
            {coverage.byStatus.review ?? 0} · draft {coverage.byStatus.draft ?? 0} · archived{" "}
            {coverage.byStatus.archived ?? 0}
          </p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {Object.entries(coverage.byCategory).map(([key, value]) => (
              <li key={key}>
                {key}: {value}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {duplicates.length > 0 ? (
        <p className="mt-3 text-sm text-amber-800">
          Duplicate detection: {duplicates.length} repeated question stem
          {duplicates.length === 1 ? "" : "s"} found.
        </p>
      ) : (
        <p className="mt-3 text-sm text-emerald-800">Duplicate detection: no repeated stems.</p>
      )}
      {error ? <p className="mt-2 text-sm">{error}</p> : null}
      {notice ? <p className="mt-2 text-sm">{notice}</p> : null}

      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        <input className={inputClass} value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search" aria-label="Search trivia" />
        <select className={inputClass} value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Trivia status">
          <option value="">All statuses</option>
          {TRIVIA_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select className={inputClass} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Trivia category">
          <option value="">All categories</option>
          {TRIVIA_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select className={inputClass} value={difficulty} onChange={(event) => setDifficulty(event.target.value)} aria-label="Trivia difficulty">
          <option value="">All difficulties</option>
          {TRIVIA_DIFFICULTIES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>

      <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="min-h-11 w-full rounded-2xl px-4 py-3 text-left ring-1 ring-black/10"
              onClick={() => {
                setSelected(item);
                setDraft({ ...item, choices: item.choices.map((choice) => ({ ...choice })) });
              }}
            >
              <span className="block text-sm font-semibold">{item.question}</span>
              <span className="mt-1 block text-xs opacity-70">
                {item.id} · {item.status} · {item.category} · {item.difficulty} · rev {item.revision}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {draft && selected ? (
        <div className="mt-4 grid gap-2 rounded-2xl bg-black/[0.03] p-4">
          <p className="text-xs uppercase tracking-wide opacity-70">Preview / edit · {draft.id}</p>
          <label className="text-sm font-semibold" htmlFor="trivia-question">
            Question
          </label>
          <textarea
            id="trivia-question"
            className={`${inputClass} min-h-24 py-2`}
            value={draft.question}
            onChange={(event) => setDraft({ ...draft, question: event.target.value })}
          />
          <label className="text-sm font-semibold">Answers</label>
          {draft.choices.map((choice, index) => (
            <div key={choice.id} className="flex gap-2">
              <input
                type="radio"
                name="correct"
                checked={draft.correctChoiceId === choice.id}
                onChange={() => setDraft({ ...draft, correctChoiceId: choice.id })}
                aria-label={`Mark choice ${choice.id} correct`}
              />
              <input
                className={inputClass}
                value={choice.label}
                onChange={(event) => {
                  const choices = draft.choices.map((entry, i) =>
                    i === index ? { ...entry, label: event.target.value } : entry,
                  );
                  setDraft({ ...draft, choices });
                }}
                aria-label={`Choice ${choice.id}`}
              />
            </div>
          ))}
          <input
            className={inputClass}
            value={draft.scriptureRef}
            onChange={(event) => setDraft({ ...draft, scriptureRef: event.target.value })}
            aria-label="Scripture reference"
            placeholder="Scripture reference"
          />
          <input
            className={inputClass}
            value={draft.translation}
            onChange={(event) => setDraft({ ...draft, translation: event.target.value })}
            aria-label="Translation"
            placeholder="Translation attribution"
          />
          <textarea
            className={`${inputClass} min-h-20 py-2`}
            value={draft.explanation}
            onChange={(event) => setDraft({ ...draft, explanation: event.target.value })}
            aria-label="Explanation"
          />
          <textarea
            className={`${inputClass} min-h-20 py-2`}
            value={draft.takeaway}
            onChange={(event) => setDraft({ ...draft, takeaway: event.target.value })}
            aria-label="Marriage takeaway"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void post({
                  action: "update",
                  id: draft.id,
                  question: draft.question,
                  choices: draft.choices,
                  correctChoiceId: draft.correctChoiceId,
                  scriptureRef: draft.scriptureRef,
                  translation: draft.translation,
                  explanation: draft.explanation,
                  takeaway: draft.takeaway,
                  category: draft.category,
                  difficulty: draft.difficulty,
                  status: draft.status,
                })
              }
            >
              Save revision
            </Button>
            {TRIVIA_STATUSES.map((next) => (
              <Button
                key={next}
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setDraft({ ...draft, status: next });
                  void post({ action: "update", id: draft.id, status: next });
                }}
              >
                {next}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4">
        <h3 className="text-sm font-semibold">Bulk import</h3>
        <p className="mt-1 text-sm opacity-80">JSON array of trivia questions. Invalid rows are skipped.</p>
        <textarea
          className={`${inputClass} mt-2 min-h-28 py-2`}
          value={importText}
          onChange={(event) => setImportText(event.target.value)}
          aria-label="Trivia import JSON"
        />
        <Button
          className="mt-2"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            try {
              const rows = JSON.parse(importText) as unknown;
              void post({ action: "import", rows });
            } catch {
              setError("That import is not valid JSON.");
            }
          }}
        >
          Import with validation
        </Button>
      </div>
    </Card>
  );
}
