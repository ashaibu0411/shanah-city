"use client";

import { useEffect, useState } from "react";

type Member = { id: string; name: string; email: string };

export function VisionInviteReviewers({ planId, assignedIds, onInvited, onSelectionChange, onAccessConfirmed }: {
  planId: string;
  assignedIds: string[];
  onInvited?: () => Promise<void>;
  onSelectionChange?: (count: number) => void;
  onAccessConfirmed?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Member[]>([]);
  const [granted, setGranted] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const assigned = new Set([...assignedIds, ...granted]);

  useEffect(() => { onSelectionChange?.(selected.length); }, [selected.length, onSelectionChange]);

  useEffect(() => {
    setResults([]);
    setSearchError("");
    if (query.trim().length < 2) { setSearching(false); return; }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/vision/plans?memberSearch=" + encodeURIComponent(query.trim()), {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error("Member search is unavailable. Try again.");
        const data = await response.json();
        if (!controller.signal.aborted) setResults(data.memberResults ?? []);
      } catch (e) {
        if (!controller.signal.aborted) setSearchError(e instanceof Error ? e.message : "Search unavailable.");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);

  async function invite() {
    if (!selected.length || sending) return;
    const userIds = selected.map(member => member.id);
    setSending(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/vision/plans", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "invite-reviewers", planId, userIds }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to grant access.");
      if (result.invitedCount + result.existingCount !== userIds.length) throw new Error("Could not verify access for every selected account. Retry before sharing.");
      onAccessConfirmed?.();
      setGranted(previous => [...previous, ...userIds]);
      setSelected([]); setQuery(""); setResults([]);
      setNotice(`Private review access confirmed for ${userIds.length} selected account(s). ${result.invitedCount} new invitation notification(s) requested; ${result.existingCount} already had access. Share the link below if needed.`);
      try { await onInvited?.(); } catch { setNotice(previous => previous + " Refresh the page to update the assigned leaders list."); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm access. Try again.");
    } finally { setSending(false); }
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-600 dark:bg-slate-800" aria-label="Invite reviewers">
      <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100" htmlFor="vision-invite-search">Find leaders to invite</label>
      <input id="vision-invite-search" type="search" value={query} disabled={sending}
        onChange={e => { setQuery(e.target.value); setResults([]); setSearchError(""); }}
        placeholder="Name or email" autoComplete="off" maxLength={120}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 dark:border-slate-500 dark:bg-slate-900 dark:text-white" />
      {searching && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">Searching members…</p>}
      {searchError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{searchError}</p>}
      {!searching && !searchError && query.trim().length >= 2 && !results.length && <p className="text-sm text-slate-600 dark:text-slate-300">No matching member accounts.</p>}
      {!!results.length && <ul className="max-h-64 divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-600 dark:border-slate-600">
        {results.map(member => {
          const already = assigned.has(member.id);
          const picked = selected.some(item => item.id === member.id);
          return <li key={member.id}>
            <button type="button" disabled={already || picked || sending || selected.length >= 50}
              onClick={() => { setSelected(previous => [...previous, member]); setQuery(""); setResults([]); setNotice(""); }}
              className="flex min-h-11 w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left text-slate-900 hover:bg-slate-50 disabled:opacity-60 dark:text-white dark:hover:bg-slate-700">
              <span className="min-w-0 break-words"><strong className="block text-sm">{member.name}</strong><span className="block break-all text-xs">{member.email}</span></span>
              <span className="text-xs font-semibold">{already ? "Already invited" : picked ? "Selected" : "Add"}</span>
            </button>
          </li>;
        })}
      </ul>}
      {!!selected.length && <ul aria-label="Selected recipients" className="space-y-2">
        {selected.map(member => <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-700">
          <span className="min-w-0 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{member.name}<span className="block break-all text-xs font-normal">{member.email}</span></span>
          <button type="button" disabled={sending} className="min-h-11 px-2 text-sm font-semibold underline" aria-label={"Remove " + member.name} onClick={() => setSelected(previous => previous.filter(item => item.id !== member.id))}>Remove</button>
        </li>)}
      </ul>}
      <p className="text-sm text-slate-600 dark:text-slate-300">Confirm each email matches the leader’s sign-in account. Only selected accounts receive access; an invitation does not grant ministry administration privileges.</p>
      <button type="button" disabled={!selected.length || sending} onClick={() => void invite()}
        className="min-h-11 w-full rounded-lg bg-[#39312b] px-4 py-3 text-sm font-bold text-white disabled:opacity-50 dark:bg-[#e8d7b5] dark:text-[#302922]">
        {sending ? "Inviting…" : `Invite & share · ${selected.length} recipient${selected.length === 1 ? "" : "s"}`}
      </button>
      {error && <p role="alert" className="break-words text-sm text-red-700 dark:text-red-300">{error}</p>}
      {notice && <p role="status" className="break-words text-sm text-slate-700 dark:text-slate-200">{notice}</p>}
    </div>
  );
}
