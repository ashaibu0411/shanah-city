"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { buildGiverIdentities, searchGiverIdentities, validGiverSearch, type GiverMatch, type GiverOption } from "@/lib/finance-team/giving-email-matching";

export const SAMPLE_IDENTITIES = buildGiverIdentities([
  { id: "sample-offering", name: "Sample Offering Giver", email: "offering@example.test", phone: "3035550130" },
  { id: "sample-building-one", name: "Sample Building Fund Donor", email: "building@example.test", phone: "3035550140" },
  { id: "sample-building-two", name: "Sample Building Fund Donor", email: "second@example.test", phone: "3035550141" },
  { id: "sample-alternative", name: "Sample Alternate Member", email: "alternate@example.test" },
], [
  { id: "sample-guest", donorName: "Sample Guest Contributor", donorEmail: "guest@example.test" },
]);

const STATUS = { likely: "Likely match", review: "Needs review", unmatched: "Unmatched" } as const;
const DUPLICATE = {
  reference_found: "Existing payment reference — do not record again",
  possible_existing: "Possible existing contribution — compare records",
  no_reference_match: "No matching reference or nearby payment found",
} as const;

function OptionList({ options, select }: { options: GiverOption[]; select: (option: GiverOption) => void }) {
  return <ul className="fin-email-options">{options.map(option =>
    <li key={option.id}>
      <div><strong>{option.name}</strong><p className="fin-meta">{option.kind === "member" ? "App member" : "Prior guest donor"} — {option.contactHint}</p></div>
      <button type="button" className="fin-secondary" onClick={() => select(option)} aria-label={`Select ${option.name}, ${option.contactHint}`}>Select</button>
    </li>
  )}</ul>;
}

export function GivingEmailGiverMatch({ match, sample }: { match: GiverMatch; sample: boolean }) {
  const [selected, setSelected] = useState<GiverOption | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ options: GiverOption[]; more: boolean } | null>(null);
  const [searchState, setSearchState] = useState<"idle" | "loading" | "error">("idle");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  function cancelSearch() {
    pending.current?.abort(); pending.current = null;
    setResults(null); setSearchState("idle");
  }
  function select(option: GiverOption) {
    setSelected(option); cancelSearch(); setQuery(""); setSearchOpen(false);
  }
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validGiverSearch(query)) return;
    cancelSearch();
    if (sample) { setResults(searchGiverIdentities(SAMPLE_IDENTITIES, query)); return; }
    const controller = new AbortController();
    pending.current = controller; setSearchState("loading");
    try {
      const response = await fetch("/api/finance/giving-reconciliation", {
        method: "POST", cache: "no-store", signal: controller.signal,
        headers: { "Content-Type": "application/json", "X-Finance-Email-Scan": "1" },
        body: JSON.stringify({ action: "search-giver", query: query.trim() }),
      });
      const body = await response.json();
      if (pending.current !== controller || controller.signal.aborted) return;
      if (!response.ok) throw new Error("Search failed");
      setResults(body); setSearchState("idle");
    } catch {
      if (pending.current === controller && !controller.signal.aborted) setSearchState("error");
    } finally { if (pending.current === controller) pending.current = null; }
  }
  const blocked = match.duplicate.status === "reference_found";
  return <div className="fin-email-match" data-testid="giver-match">
    <div className="fin-email-match-heading"><h4>Giver matching</h4><strong>{STATUS[match.status]}</strong></div>
    <p className={match.duplicate.status === "no_reference_match" ? "fin-meta" : "fin-email-warning"} data-testid="duplicate-preview">
      {DUPLICATE[match.duplicate.status]}{match.duplicate.count ? ` (${match.duplicate.count})` : ""}.
    </p>
    {blocked ? <p className="fin-meta">Review the existing transaction in Activity. Selection is disabled for this reference.</p> :
      selected ? <div className="fin-email-selected" role="status">
        <div><strong>Selected for this preview: {selected.name}</strong><p className="fin-meta">{selected.kind === "member" ? "App member" : "Prior guest donor"} — {selected.contactHint}</p><p className="fin-meta">Not saved or recorded.</p></div>
        <button type="button" className="fin-secondary" onClick={() => setSelected(null)}>Clear selection</button>
      </div> : <>
        {match.status === "likely" ? <p className="fin-meta">A unique full-name match was found. Confirm the giver independently before selecting.</p> :
          match.status === "review" ? <p className="fin-meta">Names alone cannot distinguish these possible identities. Review before selecting.</p> :
            <p className="fin-meta">No sufficiently similar name found. Search for an existing giver, or leave this unmatched.</p>}
        {match.suggestions.length > 0 && <OptionList options={match.suggestions} select={select} />}
        {match.more && <p className="fin-meta">More identities match this name. Refine your search.</p>}
        <button type="button" className="fin-secondary fin-email-search-toggle" aria-expanded={searchOpen} onClick={() => { cancelSearch(); setSearchOpen(!searchOpen); setQuery(""); }}>{searchOpen ? "Close giver search" : "Find another giver"}</button>
        {searchOpen && <form className="fin-email-search" onSubmit={event => void search(event)}>
          <label>Search name, email or phone<input type="search" value={query} maxLength={80} onChange={event => { cancelSearch(); setQuery(event.target.value); }} placeholder="At least 3 characters" autoComplete="off" /></label>
          <button type="submit" className="fin-secondary" disabled={!validGiverSearch(query) || searchState === "loading"}>{searchState === "loading" ? "Searching…" : "Search"}</button>
          {searchState === "error" && <p role="alert" className="fin-email-warning">Giver search unavailable. Try again.</p>}
          {results && <div className="fin-email-search-results" aria-live="polite">
            {results.options.length ? <OptionList options={results.options} select={select} /> : <p className="fin-meta">No matching existing giver.</p>}
            {results.more && <p className="fin-meta">More results are available. Refine the search.</p>}
          </div>}
        </form>}
      </>}
  </div>;
}
