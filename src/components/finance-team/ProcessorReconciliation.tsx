"use client";

import { useEffect, useMemo, useState } from "react";
import { fundLabel } from "@/lib/finance-team/funds";
import { formatCents } from "@/lib/finance-team/money";
import { formatFinanceDate, formatFinanceDay, formatFinanceTimestamp } from "@/lib/finance-team/periods";
import {
  ANEDOT_SETTLEMENT_NOTE,
  sampleProcessorPreview,
  SETTLEMENT_APPROVAL_PHRASE,
  settlementReasonLabel,
  summarizePreview,
  type KnownCents,
  type ProcessorPreviewLine,
  type ProcessorPreviewSummary,
  type ProcessorReconciliationStatus,
} from "@/lib/finance-team/processor-reconciliation";

type PreviewPart = { offset: number; limit: number; fingerprint: string };
type StripeBalance = { availableCents: number; pendingCents: number };

function money(cents: number | null) {
  return cents == null ? "Not recorded" : formatCents(cents);
}

function knownMoney(sum: KnownCents) {
  if (sum.recorded === 0) return "Not recorded";
  const gifts = sum.recorded === 1 ? "gift" : "gifts";
  if (sum.missing === 0) return formatCents(sum.cents);
  return `${formatCents(sum.cents)} on ${sum.recorded} ${gifts}. ${sum.missing} not recorded.`;
}

function downloadCsv(lines: ProcessorPreviewLine[]) {
  const header = ["Date", "Donor", "Provider", "Fund", "Verification", "Contribution", "Charged", "Donor-covered fee", "Processor fee", "Church-absorbed fee", "Refund", "Adjustment", "Net processor proceeds", "Payout", "Bank deposit", "Reference ending", "Reason"];
  const rows = lines.map((line) => [
    formatFinanceDay(line.givenOn),
    line.donorName,
    line.source,
    fundLabel(line.fund),
    line.verification,
    money(line.contributionCents),
    money(line.chargedCents),
    money(line.donorCoveredFeeCents),
    money(line.processorFeeCents),
    money(line.churchAbsorbedFeeCents),
    money(line.refundCents),
    money(line.adjustmentCents),
    money(line.netProceedsCents),
    line.payout,
    line.bankDeposit,
    line.referenceTail ?? "",
    settlementReasonLabel(line.reason) ?? "",
  ]);
  const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll("\"", "\"\"")}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "shanah-reconciliation-preview.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ProcessorReconciliation({ sample, status }: { sample: boolean; status?: ProcessorReconciliationStatus }) {
  const [currentStatus, setCurrentStatus] = useState<ProcessorReconciliationStatus>(status ?? {
    onlineGifts: 0, stripeGifts: 0, anedotGifts: 0, verifiedSettlements: 0, outstanding: 0,
  });
  const [lines, setLines] = useState<ProcessorPreviewLine[]>([]);
  const [parts, setParts] = useState<PreviewPart[]>([]);
  const [balance, setBalance] = useState<StripeBalance | null>(null);
  const [progress, setProgress] = useState("");
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<"matched" | "incomplete" | "unmatched">("incomplete");
  const [query, setQuery] = useState("");
  const [provider, setProvider] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [openKey, setOpenKey] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [phrase, setPhrase] = useState("");
  useEffect(() => {
    if (status) setCurrentStatus(status);
  }, [status]);

  const summary = useMemo(() => lines.length ? summarizePreview(lines) : null, [lines]);
  const filtered = lines.filter((line) => {
    if (line.bucket !== tab) return false;
    const needle = query.trim().toLowerCase();
    const haystack = `${line.donorName} ${line.givenOn} ${formatFinanceDay(line.givenOn)} ${formatFinanceDate(line.givenOn)} ${line.referenceTail ?? ""} ${fundLabel(line.fund)}`.toLowerCase();
    if (needle && !haystack.includes(needle)) return false;
    if (provider && line.source !== provider) return false;
    if (start && line.givenOn < start) return false;
    if (end && line.givenOn > end) return false;
    return true;
  });
  const approved = reviewed && phrase === SETTLEMENT_APPROVAL_PHRASE && Boolean(summary) && !running;

  async function readBatches(startOffset = 0, prior: ProcessorPreviewLine[] = [], priorParts: PreviewPart[] = []) {
    setRunning(true);
    setNotice(null);
    if (startOffset === 0) {
      setLines([]);
      setParts([]);
      setReviewed(false);
      setPhrase("");
    }
    try {
      let offset = startOffset;
      let collected = prior;
      let fingerprints = priorParts;
      let total = 0;
      while (true) {
        setProgress(total ? `Reading ${Math.min(offset + 6, total)} of ${total}` : "Reading the first gifts");
        const response = await fetch("/api/finance/team", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "preview-processor-settlement", offset, limit: 6 }),
        });
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error(body?.error || "Stripe reconciliation preview failed.");
        total = Number(body.total ?? 0);
        const batch = (body.lines ?? []) as ProcessorPreviewLine[];
        collected = collected.concat(batch);
        fingerprints = fingerprints.concat([{ offset, limit: 6, fingerprint: String(body.fingerprint ?? "") }]);
        setLines(collected);
        setParts(fingerprints);
        if (body.status) setCurrentStatus(body.status);
        if (body.stripeBalance) setBalance(body.stripeBalance);
        setProgress(`Read ${Math.min(offset + batch.length, total)} of ${total}`);
        if (body.done || batch.length === 0) break;
        offset += batch.length;
      }
      setProgress("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Stripe reconciliation preview failed.");
    } finally {
      setRunning(false);
    }
  }

  function runPreview() {
    if (sample) {
      const samplePreview = sampleProcessorPreview();
      setLines(samplePreview.lines);
      setParts([{ offset: 0, limit: samplePreview.lines.length, fingerprint: "sample" }]);
      setNotice(null);
      setProgress("");
      setReviewed(false);
      setPhrase("");
      return;
    }
    void readBatches(0);
  }

  async function store() {
    if (!approved || !summary) return;
    if (sample) {
      setNotice("Sample preview is not stored.");
      return;
    }
    setRunning(true);
    setNotice(null);
    try {
      const response = await fetch("/api/finance/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "apply-processor-settlement", approval: phrase, parts }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Verified settlements were not stored.");
      if (body?.status) setCurrentStatus(body.status);
      setNotice(`Stored ${body?.stored ?? 0} verified settlements. ${body?.unchanged ?? 0} were already current. ${body?.skipped ?? 0} stayed outstanding.`);
      setReviewed(false);
      setPhrase("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Verified settlements were not stored.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="fin-page">
      <section className="fin-panel">
        <h2>Processor reconciliation</h2>
        {sample ? <p className="fin-meta">Sample preview. These amounts are not church records.</p> : <p className="fin-meta">Stripe is read on the server, six gifts at a time. References stay shortened.</p>}
        <p className="fin-meta">Fully verified totals are the sum of the matched rows. Partial rows are separate. A missing amount stays Not recorded.</p>
      </section>
      <div className="fin-scores">
        <Score label="Online gifts" value={String(currentStatus.onlineGifts)} />
        <Score label="Verified settlements" value={String(currentStatus.verifiedSettlements)} />
        <Score label="Outstanding gifts" value={String(summary ? summary.partiallyVerified + summary.unresolved : currentStatus.outstanding)} />
      </div>
      <p className="fin-meta">Stripe gifts {currentStatus.stripeGifts}. Anedot gifts {currentStatus.anedotGifts}.</p>
      {balance ? <p className="fin-meta">Current Stripe balance available {formatCents(balance.availableCents)}. Pending {formatCents(balance.pendingCents)}. This is today's processor balance, not a historical gift and not a bank deposit.</p> : null}
      <button type="button" className="fin-primary" disabled={running} onClick={runPreview}>
        {running ? progress || "Reading processor records" : "Run Stripe reconciliation preview"}
      </button>
      {progress ? <p className="fin-meta" role="status">{progress}</p> : null}
      {notice ? <p className="fin-panel" role="alert">{notice}</p> : null}
      {summary ? (
        <>
          <section className="fin-panel">
            <h2>Dry-run summary</h2>
            <p className="fin-meta">Nothing is stored until you approve this preview. Fully verified {summary.fullyVerified}. Partially verified {summary.partiallyVerified}. Unresolved {summary.unresolved}.</p>
            <div className="fin-scores">
              <Score label="Matched" value={String(summary.matched)} />
              <Score label="Incomplete" value={String(summary.incomplete)} />
              <Score label="Unmatched" value={String(summary.unmatched)} />
              <Score label="Outstanding" value={formatCents(summary.outstandingContributionCents)} />
            </div>
            <p className="fin-recon-note"><span>Fully verified processor fees</span><strong>{knownMoney(summary.processorFees)}</strong></p>
            <p className="fin-recon-note"><span>Fully verified donor-covered fees</span><strong>{knownMoney(summary.donorCoveredFees)}</strong></p>
            <p className="fin-recon-note"><span>Fully verified church-absorbed fees</span><strong>{knownMoney(summary.churchAbsorbedFees)}</strong></p>
            <p className="fin-recon-note"><span>Fully verified refunds</span><strong>{knownMoney(summary.refunds)}</strong></p>
            <p className="fin-recon-note"><span>Fully verified net processor proceeds</span><strong>{knownMoney(summary.netProceeds)}</strong></p>
            <p className="fin-recon-note"><span>Partial processor fees</span><strong>{knownMoney(summary.partialProcessorFees)}</strong></p>
            <p className="fin-recon-note"><span>Paid processor payouts</span><strong>{summary.payoutsMatched}</strong></p>
            <p className="fin-recon-note"><span>Confirmed bank deposits</span><strong>Not recorded</strong></p>
            <p className="fin-meta">A balance that became available may already have been paid out. It does not mean the money is still in Stripe, and it is not a bank deposit.</p>
            <p className="fin-meta">{ANEDOT_SETTLEMENT_NOTE}</p>
            <button type="button" className="fin-secondary" onClick={() => downloadCsv(lines)}>Download reconciliation report</button>
          </section>
          <div className="fin-tabs" role="tablist" aria-label="Reconciliation groups">
            {([
              ["matched", `Matched ${summary.matched}`],
              ["incomplete", `Incomplete ${summary.incomplete}`],
              ["unmatched", `Unmatched ${summary.unmatched}`],
            ] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-on" : ""} onClick={() => setTab(key)}>{label}</button>
            ))}
          </div>
          <div className="fin-filters">
            <label>Search<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Donor, date, or reference" /></label>
            <label>From<input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label>To<input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
            <label>Provider
              <select value={provider} onChange={(event) => setProvider(event.target.value)}>
                <option value="">All</option>
                <option value="stripe">Stripe</option>
                <option value="anedot">Anedot</option>
              </select>
            </label>
          </div>
          <div className="fin-panel">
            {filtered.length ? filtered.map((line, index) => {
              const key = `${line.source}-${line.givenOn}-${line.idTail}-${index}`;
              const open = openKey === key;
              return (
                <article key={key} className="fin-recon-row">
                  <button type="button" className="fin-row" aria-expanded={open} onClick={() => setOpenKey(open ? "" : key)}>
                    <span>
                      <strong>{line.donorName || "Donor"}</strong>
                      <br />
                      <span className="fin-meta">{formatFinanceDay(line.givenOn)} {fundLabel(line.fund)} {line.source === "stripe" ? "Stripe" : "Anedot"}</span>
                    </span>
                    <span className="fin-amount-sm">{formatCents(line.contributionCents)}</span>
                  </button>
                  {open ? (
                    <div className="fin-alloc-list">
                      <p>Original contribution <strong>{formatCents(line.contributionCents)}</strong></p>
                      <p>Giving credit <strong>{formatCents(line.contributionCents)}</strong></p>
                      <p>Total charged <strong>{money(line.chargedCents)}</strong></p>
                      <p>Donor-covered fees <strong>{money(line.donorCoveredFeeCents)}</strong></p>
                      <p>Actual processor fees <strong>{money(line.processorFeeCents)}</strong></p>
                      <p>Church-absorbed fees <strong>{money(line.churchAbsorbedFeeCents)}</strong></p>
                      <p>Refunds <strong>{money(line.refundCents)}</strong></p>
                      <p>Adjustments <strong>{money(line.adjustmentCents)}</strong></p>
                      <p>Net processor proceeds <strong>{money(line.netProceedsCents)}</strong></p>
                      <p>Processor balance <strong>{line.processorBalance}</strong></p>
                      <p>Payout <strong>{line.payout}</strong></p>
                      <p>Bank deposit <strong>{line.bankDeposit}</strong></p>
                      <p className="fin-meta">{line.referenceTail ? `Reference ending ${line.referenceTail}` : "No payment reference"}</p>
                      {line.settlementDate ? <p className="fin-meta">Processor settlement date {formatFinanceTimestamp(line.settlementDate)}</p> : <p className="fin-meta">Payout date not recorded</p>}
                      {settlementReasonLabel(line.reason) ? <p className="fin-meta">{settlementReasonLabel(line.reason)}</p> : null}
                      <p className="fin-meta">{line.verification === "full" ? "Transaction figures are complete. The bank deposit is still not confirmed." : line.willStore ? "Only the known figures can be stored." : "This gift stays outstanding."}</p>
                    </div>
                  ) : null}
                </article>
              );
            }) : <p className="fin-meta">No gifts in this tab match the filters.</p>}
          </div>
          {summary.unresolved + summary.partiallyVerified > 0 ? (
            <button type="button" className="fin-secondary" disabled={running || sample} onClick={() => void readBatches(0)}>Retry unresolved gifts</button>
          ) : null}
          <section className="fin-panel">
            <h2>Senior Pastor approval</h2>
            <p className="fin-meta">Fully verified records ready to store: {summary.readyToStore}. Partially verified records with some known figures: {summary.partialReady}. Unresolved records stay unchanged.</p>
            <p className="fin-meta">Storing does not create gifts or change fund allocations or giving credit. If Stripe returns different figures, this approval is rejected.</p>
            <label className="fin-check">
              <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
              <span>I reviewed the matched, incomplete, and unmatched records in this preview.</span>
            </label>
            <label>
              Approval phrase
              <input value={phrase} onChange={(event) => setPhrase(event.target.value)} autoComplete="off" spellCheck={false} aria-describedby="fin-approval-phrase" />
            </label>
            <p id="fin-approval-phrase" className="fin-meta">{SETTLEMENT_APPROVAL_PHRASE}</p>
            <button type="button" className="fin-primary" disabled={!approved} onClick={() => void store()}>Store verified settlements</button>
          </section>
        </>
      ) : null}
    </div>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return <article className="fin-panel fin-score"><span className="fin-meta">{label}</span><strong>{value}</strong></article>;
}
