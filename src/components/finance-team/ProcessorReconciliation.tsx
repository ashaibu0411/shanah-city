"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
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

type ApprovalEvent = { id: string; actorName: string; summary: string; createdAt: string; after?: Record<string, unknown> };
type Notice = { id: string; summary: string; href?: string };

export function ProcessorReconciliation({
  sample,
  status,
  canPreview = true,
  canApprove = false,
  canExport = false,
  canHistory = false,
  approverName = "",
  approverRole = "",
  notices = [],
  history = [],
}: {
  sample: boolean;
  status?: ProcessorReconciliationStatus;
  canPreview?: boolean;
  canApprove?: boolean;
  canExport?: boolean;
  canHistory?: boolean;
  approverName?: string;
  approverRole?: string;
  notices?: Notice[];
  history?: ApprovalEvent[];
}) {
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
  const [generatedAt, setGeneratedAt] = useState("");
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
  const approved = canApprove && reviewed && phrase === SETTLEMENT_APPROVAL_PHRASE && Boolean(summary) && !running;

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
          cache: "no-store",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "preview-processor-settlement", offset, limit: 6, fresh: Date.now() }),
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
        if (body.generatedAt) setGeneratedAt(String(body.generatedAt));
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
      setGeneratedAt(new Date().toISOString());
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
      {notices.map((noticeItem) => (
        <a key={noticeItem.id} className="fin-panel fin-notice" href={noticeItem.href || `#approval-${noticeItem.id}`}>{noticeItem.summary} Tap to review.</a>
      ))}
      <section className="fin-panel">
        <h2>Processor reconciliation</h2>
        {sample ? <p className="fin-meta">Sample preview. These amounts are not church records.</p> : <p className="fin-meta">Each preview reads Stripe and Anedot again. References stay shortened.</p>}
        <p className="fin-meta">Fully verified totals are the sum of the matched rows. Partial rows are separate. A missing amount stays Not recorded.</p>
        {generatedAt ? <p className="fin-meta">Last preview {formatFinanceTimestamp(generatedAt)}</p> : null}
      </section>
      <div className="fin-scores">
        <Score label="Online gifts" value={String(currentStatus.onlineGifts)} />
        <Score label="Verified settlements" value={String(currentStatus.verifiedSettlements)} />
        <Score label="Outstanding gifts" value={String(summary ? summary.partiallyVerified + summary.unresolved : currentStatus.outstanding)} />
      </div>
      <p className="fin-meta">Stripe gifts {currentStatus.stripeGifts}. Anedot gifts {currentStatus.anedotGifts}.</p>
      {balance ? <p className="fin-meta">Current Stripe balance available {formatCents(balance.availableCents)}. Pending {formatCents(balance.pendingCents)}. This is today's processor balance, not a historical gift and not a bank deposit.</p> : null}
      <button type="button" className="fin-primary" disabled={running || !canPreview} onClick={runPreview}>
        {running ? progress || "Reading processor records" : "Run preview"}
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
            {canExport ? <button type="button" className="fin-secondary" onClick={() => downloadCsv(lines)}>Download reconciliation report</button> : null}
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
          <div className="fin-recon-table-wrap">
            <table className="fin-recon-table">
              <thead>
                <tr>
                  <th>Donor</th>
                  <th>Date</th>
                  <th>Fund</th>
                  <th>Processor</th>
                  <th className="num">Contribution</th>
                  <th className="num">Processor fee</th>
                  <th className="num">Net proceeds</th>
                  <th>Status</th>
                  <th>Expand details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((line, index) => {
                  const key = `${line.source}-${line.givenOn}-${line.idTail}-${index}`;
                  const open = openKey === key;
                  return (
                    <Fragment key={key}>
                      <tr>
                        <td>{line.donorName || "Donor"}</td>
                        <td>{formatFinanceDay(line.givenOn)}</td>
                        <td>{fundLabel(line.fund)}</td>
                        <td>{line.source === "stripe" ? "Stripe" : "Anedot"}</td>
                        <td className="num">{formatCents(line.contributionCents)}</td>
                        <td className="num">{money(line.processorFeeCents)}</td>
                        <td className="num">{money(line.netProceedsCents)}</td>
                        <td>{line.verification === "full" ? "Fully verified" : line.verification === "partial" ? "Partially verified" : "Outstanding"}</td>
                        <td><button type="button" className="fin-secondary" aria-expanded={open} onClick={() => setOpenKey(open ? "" : key)}>{open ? "Hide" : "Expand"}</button></td>
                      </tr>
                      {open ? (
                        <tr>
                          <td colSpan={9}><Detail line={line} /></td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="fin-panel fin-recon-cards">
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
                    <span className="fin-row-end"><span className="fin-amount-sm">{formatCents(line.contributionCents)}</span><span className="fin-recon-chevron" aria-hidden="true">{open ? "▴" : "▾"}</span></span>
                  </button>
                  {open ? <Detail line={line} /> : null}
                </article>
              );
            }) : <p className="fin-meta">No gifts in this tab match the filters.</p>}
          </div>
          {summary.unresolved + summary.partiallyVerified > 0 ? (
            <button type="button" className="fin-secondary" disabled={running || sample || !canPreview} onClick={() => void readBatches(0)}>Retry unresolved gifts</button>
          ) : null}
          <section className="fin-panel fin-approval" aria-label="Reconciliation approval">
            <h2>Reconciliation Approval</h2>
            <p className="fin-meta">{signedLine(approverName, approverRole)}</p>
            <p className="fin-recon-note"><span>Fully verified records</span><strong>{summary.fullyVerified}</strong></p>
            <p className="fin-recon-note"><span>Partially verified records</span><strong>{summary.partiallyVerified}</strong></p>
            <p className="fin-recon-note"><span>Outstanding records</span><strong>{summary.unresolved + summary.partiallyVerified}</strong></p>
            <p className="fin-recon-note"><span>Total eligible contributions</span><strong>{formatCents(summary.outstandingContributionCents + lines.filter((line) => line.verification === "full").reduce((total, line) => total + line.contributionCents, 0))}</strong></p>
            <p className="fin-recon-note"><span>Verified processor fees</span><strong>{knownMoney(summary.processorFees)}</strong></p>
            <p className="fin-recon-note"><span>Verified net proceeds</span><strong>{knownMoney(summary.netProceeds)}</strong></p>
            <p className="fin-meta">Storing does not create gifts or change fund allocations or giving credit. If the processor returns different figures, this approval is rejected.</p>
            {canApprove ? (
              <>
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
              </>
            ) : (
              <p className="fin-meta">Approval is available to the Senior Pastor, a Finance Administrator, or an administrator granted reconciliation approval.</p>
            )}
          </section>
          {canHistory ? (
            <section className="fin-panel" aria-label="Reconciliation approval history">
              <h2>Approval history</h2>
              {history.length ? history.map((event) => (
                <article key={event.id} id={`approval-${event.id}`}>
                  <p><strong>{event.actorName}</strong></p>
                  <p>{event.summary}</p>
                  <p className="fin-meta">{formatFinanceTimestamp(event.createdAt)}{typeof event.after?.role === "string" ? ` · ${event.after.role}` : ""}</p>
                </article>
              )) : <p className="fin-meta">Approved reconciliations will appear here.</p>}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function signedLine(name: string, role: string) {
  if (!name && !role) return "Signed-in approver";
  if (!role) return name;
  return `${name} · ${role}`;
}

function Detail({ line }: { line: ProcessorPreviewLine }) {
  return (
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
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return <article className="fin-panel fin-score"><span className="fin-meta">{label}</span><strong>{value}</strong></article>;
}
