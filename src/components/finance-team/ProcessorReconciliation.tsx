"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { fundLabel } from "@/lib/finance-team/funds";
import { formatCents } from "@/lib/finance-team/money";
import { formatFinanceDate, formatFinanceDay, formatFinanceRange, formatFinanceTimestamp } from "@/lib/finance-team/periods";
import { AUTOMATIC_STATUS_LABEL } from "@/lib/finance-team/processor-auto";
import {
  ANEDOT_SETTLEMENT_NOTE,
  sampleProcessorPreview,
  SETTLEMENT_APPROVAL_PHRASE,
  TEST_EXCLUSION_PHRASE,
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
  const header = ["Date", "Donor", "Provider", "Fund", "Verification", "Contribution", "Charged", "Additional donor-paid", "Donor fee coverage applied", "Actual processor fee", "Church-absorbed fee", "Excess donor fee coverage", "Refund", "Adjustment", "Net processor proceeds", "Payout", "Bank deposit", "Reference ending", "Reason"];
  const rows = lines.map((line) => [
    formatFinanceDay(line.givenOn),
    line.donorName,
    line.source,
    fundLabel(line.fund),
    line.verification,
    money(line.contributionCents),
    money(line.chargedCents),
    money(line.donorCoveredFeeCents),
    money(line.donorCoveredFeeCents != null && line.processorFeeCents != null ? Math.min(line.donorCoveredFeeCents, line.processorFeeCents) : null),
    money(line.processorFeeCents),
    money(line.churchAbsorbedFeeCents),
    money(line.donorCoveredFeeCents != null && line.processorFeeCents != null ? Math.max(0, line.donorCoveredFeeCents - line.processorFeeCents) : null),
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

type QueueSummary = {
  counts: Record<string, number>;
  recent: { id: string; givingRecordId?: string; source: string; status: string; label: string; reason: string | null; updatedAt: string }[];
  health?: {
    enabled: boolean;
    lastSuccessfulRun: string | null;
    nextScheduledRun: string;
    pendingJobs: number;
    failedJobs: number;
    reviewJobs: number;
    automaticallyReconciled: number;
    manuallyReconciled: number;
  };
};
type TestGift = {
  givingRecordId: string;
  donorName: string;
  givenOn: string;
  amountCents: number;
  fund: string;
  reason: string;
  status: "identified" | "excluded";
  approverName: string | null;
  approvedAt: string | null;
};
type WeeklySummary = {
  start: string;
  end: string;
  onlineContributions: number;
  automaticallyReconciled: number;
  manuallyReconciled: number;
  pending: number;
  exceptions: number;
  grossContributions: string;
  actualProcessorFees: string;
  donorFeeCoverage: string;
  churchAbsorbedFees: string;
  excessDonorFeeCoverage: string;
  refunds: string;
  netProcessorProceeds: string;
  matchedPayouts: string;
  bankDeposits: string;
  sentAt: string;
};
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
  queue,
  testTransactions = [],
  weeklySummary = null,
  summaryLabel = "Monday at 8:00 AM America/Denver",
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
  queue?: QueueSummary;
  testTransactions?: TestGift[];
  weeklySummary?: WeeklySummary | null;
  summaryLabel?: string;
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
  const [tab, setTab] = useState<"matched" | "incomplete" | "unmatched" | "test">("incomplete");
  const [dateReason, setDateReason] = useState("");
  const [exclusionPhrase, setExclusionPhrase] = useState("");
  const [excluded, setExcluded] = useState<Record<string, { approverName: string; approvedAt: string }>>({});
  const [awaitingExclusion, setAwaitingExclusion] = useState("");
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

  async function acceptDate(givingRecordId: string) {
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
        body: JSON.stringify({ action: "accept-payment-date", givingRecordId, reason: dateReason }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "The date exception was not recorded.");
      setDateReason("");
      setNotice("Date exception recorded. The contribution date was not changed. Run the preview again.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The date exception was not recorded.");
    } finally {
      setRunning(false);
    }
  }

  async function excludeTest(givingRecordId: string) {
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
        body: JSON.stringify({ action: "exclude-test-gift", givingRecordId, approval: exclusionPhrase }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "The test transaction was not excluded.");
      setExclusionPhrase("");
      const when = body?.approvedAt ? formatFinanceTimestamp(body.approvedAt) : "just now";
      setNotice(`Test transaction excluded from official reporting on ${when}. Approved by ${body?.approverName || approverName || "the approver"}. The original record remains.`);
      setExcluded((current) => ({
        ...current,
        [givingRecordId]: { approverName: body?.approverName || approverName, approvedAt: body?.approvedAt || new Date().toISOString() },
      }));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The test transaction was not excluded.");
    } finally {
      setRunning(false);
    }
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
      const skipped = Number(body?.skipped ?? 0);
      setNotice(skipped
        ? `Stored ${body?.stored ?? 0} verified settlements. ${body?.unchanged ?? 0} were already current. ${skipped} were not stored. Test transactions are classified separately and are not outstanding contributions.`
        : `Stored ${body?.stored ?? 0} verified settlements. ${body?.unchanged ?? 0} were already current.`);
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
        <p className="fin-meta">New gifts are reconciled automatically when the processor figures are complete. A date exception, identity conflict, or unexplained difference waits for review. Fully verified totals below are the preview of live gifts. A missing amount stays Not recorded.</p>
        {queue?.health ? <ReconciliationHealth health={queue.health} sample={sample} /> : null}
        {queue ? <AutomaticMonitor queue={queue} /> : null}
        <TestTransactions
          gifts={testTransactions}
          canApprove={canApprove}
          running={running}
          sample={sample}
          phrase={exclusionPhrase}
          awaitingId={awaitingExclusion}
          excluded={excluded}
          onPhrase={setExclusionPhrase}
          onAwaiting={setAwaitingExclusion}
          onExclude={(id) => void excludeTest(id)}
        />
        <WeeklySummaryPanel summary={weeklySummary} label={summaryLabel} />
        {generatedAt ? <p className="fin-meta">Last preview {formatFinanceTimestamp(generatedAt)}</p> : null}
      </section>
      <button type="button" className="fin-primary" disabled={running || !canPreview} onClick={runPreview}>
        {running ? progress || "Reading processor records" : "Run preview"}
      </button>
      {progress ? <p className="fin-meta" role="status">{progress}</p> : null}
      {notice ? <p className="fin-panel" role="alert">{notice}</p> : null}
      {summary ? (
        <>
          <section className="fin-balance" aria-label="Processor balance">
            <div>
              <span>Stripe balance</span>
              <strong>{balance ? formatCents(balance.availableCents) : "Not recorded"}</strong>
              <span>Available today. Not a bank deposit.</span>
            </div>
            <div>
              <span>Pending</span>
              <strong>{balance ? formatCents(balance.pendingCents) : "Not recorded"}</strong>
            </div>
            <div>
              <span>Matched</span>
              <strong>{summary.matched}</strong>
            </div>
            <div>
              <span>Incomplete</span>
              <strong>{summary.incomplete}</strong>
            </div>
            <div>
              <span>Unmatched</span>
              <strong>{summary.unmatched}</strong>
            </div>
            <div>
              <span>Test</span>
              <strong>{summary.testGifts}</strong>
            </div>
          </section>
          <div className="fin-summary-grid">
            <section className="fin-panel">
              <h2>Fully verified</h2>
              <Bridge summary={summary} />
              <p className="fin-meta">Partial processor fees {knownMoney(summary.partialProcessorFees)}. Paid processor payouts {summary.payoutsMatched}. Bank deposits not recorded.</p>
              {canExport ? <button type="button" className="fin-secondary" onClick={() => downloadCsv(lines)}>Download reconciliation report</button> : null}
            </section>
            <section className="fin-panel">
              <h2>Fee coverage</h2>
              <p className="fin-recon-note"><span>Actual processor fees</span><strong>{knownMoney(summary.processorFees)}</strong></p>
              <p className="fin-recon-note"><span>Additional amounts paid by donors</span><strong>{knownMoney(summary.additionalDonorPaid)}</strong></p>
              <p className="fin-recon-note"><span>Donor fee coverage applied</span><strong>{knownMoney(summary.donorFeeApplied)}</strong></p>
              <p className="fin-recon-note"><span>Church-absorbed fees</span><strong>{knownMoney(summary.churchAbsorbedFees)}</strong></p>
              <p className="fin-recon-note"><span>Excess donor fee coverage</span><strong>{knownMoney(summary.excessDonorFeeCoverage)}</strong></p>
              <p className="fin-recon-note"><span>Refunds</span><strong>{knownMoney(summary.refunds)}</strong></p>
              <p className="fin-meta">Actual processor fees equal donor fee coverage applied plus church-absorbed fees. Excess coverage is not assigned to a fund and is not added to giving credit.</p>
            </section>
            <section className="fin-panel fin-approval" aria-label="Reconciliation approval">
              <h2>Reconciliation Approval</h2>
              <p className="fin-meta">{signedLine(approverName, approverRole)}</p>
              <p className="fin-recon-note"><span>Fully verified</span><strong>{summary.fullyVerified}</strong></p>
              <p className="fin-recon-note"><span>Partially verified</span><strong>{summary.partiallyVerified}</strong></p>
              <p className="fin-recon-note"><span>Test, excluded from outstanding</span><strong>{summary.testGifts} · {formatCents(summary.testContributionCents)}</strong></p>
              <p className="fin-recon-note"><span>Outstanding contributions</span><strong>{formatCents(summary.outstandingContributionCents)}</strong></p>
              <p className="fin-recon-note"><span>Verified net proceeds</span><strong>{knownMoney(summary.netProceeds)}</strong></p>
              <p className="fin-meta">Stored settlements {currentStatus.verifiedSettlements}. Online gifts {currentStatus.onlineGifts}. Storing does not change giving credit.</p>
              {canApprove ? (
                <>
                  <label className="fin-check">
                    <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
                    <span>I reviewed the matched, incomplete, unmatched, and test records in this preview.</span>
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
          </div>
          <p className="fin-meta">{ANEDOT_SETTLEMENT_NOTE}</p>
          <div className="fin-tabs" role="tablist" aria-label="Reconciliation groups">
            {([
              ["matched", `Matched ${summary.matched}`],
              ["incomplete", `Incomplete ${summary.incomplete}`],
              ["unmatched", `Unmatched ${summary.unmatched}`],
              ["test", `Test ${summary.testGifts}`],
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
                        <td>{statusLabel(line)}</td>
                        <td><button type="button" className="fin-secondary" aria-expanded={open} onClick={() => setOpenKey(open ? "" : key)}>{open ? "Hide" : "Expand"}</button></td>
                      </tr>
                      {open ? (
                        <tr>
                          <td colSpan={9}><Detail line={line} canApprove={canApprove} running={running} dateReason={dateReason} onDateReason={setDateReason} onAcceptDate={() => void acceptDate(line.givingRecordId)} exclusionPhrase={exclusionPhrase} onExclusionPhrase={setExclusionPhrase} onExclude={() => void excludeTest(line.givingRecordId)} /></td>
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
                    <span className="fin-row-copy">
                      <strong>{line.donorName || "Donor"}</strong>
                      <br />
                      <span className="fin-meta">{formatFinanceDay(line.givenOn)} {fundLabel(line.fund)} {line.source === "stripe" ? "Stripe" : "Anedot"}</span>
                    </span>
                    <span className="fin-row-end"><span className="fin-amount-sm">{formatCents(line.contributionCents)}</span><span className="fin-recon-chevron" aria-hidden="true">{open ? "▴" : "▾"}</span></span>
                  </button>
                  {open ? <Detail line={line} canApprove={canApprove} running={running} dateReason={dateReason} onDateReason={setDateReason} onAcceptDate={() => void acceptDate(line.givingRecordId)} exclusionPhrase={exclusionPhrase} onExclusionPhrase={setExclusionPhrase} onExclude={() => void excludeTest(line.givingRecordId)} /> : null}
                </article>
              );
            }) : <p className="fin-meta">No gifts in this tab match the filters.</p>}
          </div>
          {summary.unresolved + summary.partiallyVerified > 0 ? (
            <button type="button" className="fin-secondary" disabled={running || sample || !canPreview} onClick={() => void readBatches(0)}>Retry unresolved gifts</button>
          ) : null}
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

function statusLabel(line: ProcessorPreviewLine) {
  if (line.classification === "test") return line.excludedFromReports ? "Test, excluded from reports" : "Test transaction";
  if (line.verification === "full") return "Fully verified";
  if (line.verification === "partial") return "Partially verified";
  return "Outstanding";
}

function dateRuleCopy(line: ProcessorPreviewLine) {
  if (line.dateRule === "same_day") return "The Denver processor payment date matches the recorded gift date.";
  if (line.dateRule === "timezone") return "The dates differ by one calendar day, a Denver and UTC boundary. The payment reference, amount, and currency match.";
  if (line.dateRule === "confirmation_delay") return "The recorded gift date is the verified Stripe confirmation. The charge date is different because confirmation was not the same Denver day. The payment reference, amount, and currency match.";
  if (line.dateRule === "exception") return "An authorized reviewer accepted this date difference. The original contribution date was not changed.";
  if (line.dateRule === "material") return "The processor payment date is more than a timezone boundary or confirmation delay away from the recorded gift date.";
  return "";
}

function Bridge({ summary }: { summary: ProcessorPreviewSummary }) {
  const bridge = summary.bridge;
  const rows: [string, string][] = [
    ["Original contributions", formatCents(bridge.contributionCents)],
    ["Additional donor-paid amounts", formatCents(bridge.additionalDonorPaidCents)],
    ["Actual processor fees", formatCents(bridge.processorFeeCents)],
    ["Refunds", formatCents(bridge.refundCents)],
    ["Verified processor adjustments", formatCents(bridge.adjustmentCents)],
    ["Net processor proceeds", formatCents(bridge.expectedNetCents)],
  ];
  return (
    <div className="fin-bridge">
      {rows.map(([label, value]) => <p key={label}><span>{label}</span><strong>{value}</strong></p>)}
      <p className="fin-meta">{bridge.differenceCents === 0 ? "The verified net proceeds match this bridge. These figures are fully verified gifts only." : `Remaining difference ${formatCents(bridge.differenceCents)}. Fully verified gifts only.`}</p>
    </div>
  );
}

function Detail({ line, canApprove, running, dateReason, onDateReason, onAcceptDate, exclusionPhrase, onExclusionPhrase, onExclude }: {
  line: ProcessorPreviewLine;
  canApprove: boolean;
  running: boolean;
  dateReason: string;
  onDateReason: (value: string) => void;
  onAcceptDate: () => void;
  exclusionPhrase: string;
  onExclusionPhrase: (value: string) => void;
  onExclude: () => void;
}) {
  const excess = line.donorCoveredFeeCents != null && line.processorFeeCents != null ? Math.max(0, line.donorCoveredFeeCents - line.processorFeeCents) : null;
  return (
    <div className="fin-alloc-list">
      <p>Recorded gift date <strong>{formatFinanceDay(line.givenOn)}</strong></p>
      <p>Processor payment date <strong>{line.paymentDate ? formatFinanceDay(line.paymentDate) : "Not recorded"}</strong></p>
      {line.checkoutDate ? <p>Checkout date <strong>{formatFinanceDay(line.checkoutDate)}</strong></p> : null}
      {line.balanceDate ? <p>Balance transaction date <strong>{formatFinanceDay(line.balanceDate)}</strong></p> : null}
      {dateRuleCopy(line) ? <p className="fin-meta">{dateRuleCopy(line)}</p> : null}
      <p>Original contribution <strong>{formatCents(line.contributionCents)}</strong></p>
      <p>Giving credit <strong>{formatCents(line.contributionCents)}</strong></p>
      <p>Total charged <strong>{money(line.chargedCents)}</strong></p>
      <p>Donor-covered fees <strong>{money(line.donorCoveredFeeCents)}</strong></p>
      <p>Actual processor fees <strong>{money(line.processorFeeCents)}</strong></p>
      <p>Church-absorbed fees <strong>{money(line.churchAbsorbedFeeCents)}</strong></p>
      {excess ? <p>Excess donor fee coverage <strong>{formatCents(excess)}</strong></p> : null}
      <p>Refunds <strong>{money(line.refundCents)}</strong></p>
      <p>Adjustments <strong>{money(line.adjustmentCents)}</strong></p>
      <p>Net processor proceeds <strong>{money(line.netProceedsCents)}</strong></p>
      <p>Processor balance <strong>{line.processorBalance}</strong></p>
      <p>Payout <strong>{line.payout}</strong></p>
      <p>Bank deposit <strong>{line.bankDeposit}</strong></p>
      <p className="fin-meta">{line.referenceTail ? `Reference ending ${line.referenceTail}` : "No payment reference"}</p>
      {line.settlementDate ? <p className="fin-meta">Processor settlement date {formatFinanceTimestamp(line.settlementDate)}</p> : <p className="fin-meta">Payout date not recorded</p>}
      {settlementReasonLabel(line.reason) ? <p className="fin-meta">{settlementReasonLabel(line.reason)}</p> : null}
      <p className="fin-meta">{line.classification === "test" ? (line.excludedFromReports ? "Test transaction. It is not an outstanding contribution. It is excluded from live reports, and the original record remains." : "Test transaction. It is not an outstanding contribution. It remains in live reports until an authorized exclusion is approved.") : line.verification === "full" ? "Transaction figures are complete. The bank deposit is still not confirmed." : line.willStore ? "Only the known figures can be stored." : "This live gift stays outstanding."}</p>
      {line.dateRule === "material" && canApprove ? (
        <form onSubmit={(event) => { event.preventDefault(); onAcceptDate(); }}>
          <label>Reason for accepting this date difference
            <textarea value={dateReason} onChange={(event) => onDateReason(event.target.value)} rows={3} required minLength={12} />
          </label>
          <button type="submit" className="fin-secondary" disabled={running || dateReason.trim().length < 12}>Accept date difference</button>
          <p className="fin-meta">This records an exception. It does not change the contribution date.</p>
        </form>
      ) : null}
      {line.classification === "test" && !line.excludedFromReports && canApprove ? (
        <form onSubmit={(event) => { event.preventDefault(); onExclude(); }}>
          <p className="fin-meta">Impact: {formatCents(line.contributionCents)} {fundLabel(line.fund)} on {formatFinanceDay(line.givenOn)} leaves church income, giving reports, weekly and annual totals, donor statements, and Covenant Partner matching. The original record remains.</p>
          <label>Exclusion phrase
            <input value={exclusionPhrase} onChange={(event) => onExclusionPhrase(event.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <p className="fin-meta">{TEST_EXCLUSION_PHRASE}</p>
          <button type="submit" className="fin-secondary" disabled={running || exclusionPhrase.trim() !== TEST_EXCLUSION_PHRASE}>Exclude from live reports</button>
        </form>
      ) : null}
    </div>
  );
}

function ReconciliationHealth({ health, sample }: { health: NonNullable<QueueSummary["health"]>; sample: boolean }) {
  return (
    <section className="fin-panel" aria-label="Automatic reconciliation health">
      <h2>Automatic reconciliation health</h2>
      <div className="fin-scores">
        <Score label="Automatic reconciliation" value={health.enabled ? "Enabled" : "Not recorded"} />
        <Score label="Last successful scheduled run" value={sample ? "Sample" : health.lastSuccessfulRun ? formatFinanceTimestamp(health.lastSuccessfulRun) : "Not recorded"} />
        <Score label="Next scheduled run" value={sample ? "Sample" : formatFinanceTimestamp(health.nextScheduledRun)} />
        <Score label="Pending queue jobs" value={String(health.pendingJobs)} />
        <Score label="Failed jobs" value={String(health.failedJobs)} />
        <Score label="Exceptions requiring review" value={String(health.reviewJobs)} />
        <Score label="Automatically reconciled" value={String(health.automaticallyReconciled)} />
        <Score label="Manually reconciled" value={String(health.manuallyReconciled)} />
      </div>
      <p className="fin-meta">The scheduler runs every 10 minutes. Successful automatic settlements are not sent as alerts.</p>
    </section>
  );
}

function AutomaticMonitor({ queue }: { queue: QueueSummary }) {
  const order = Object.keys(AUTOMATIC_STATUS_LABEL) as (keyof typeof AUTOMATIC_STATUS_LABEL)[];
  return (
    <section className="fin-panel" aria-label="Automatic reconciliation">
      <h2>Automatic reconciliation</h2>
      <div className="fin-scores">
        {order.map((key) => <Score key={key} label={AUTOMATIC_STATUS_LABEL[key]} value={String(queue.counts[key] ?? 0)} />)}
      </div>
      {queue.recent.length ? queue.recent.map((row) => (
        <p key={row.id} id={row.givingRecordId ? `exception-${row.givingRecordId}` : undefined} className="fin-recon-note"><span>{row.source === "anedot" ? "Anedot" : "Stripe"} · {row.label}</span><strong>{formatFinanceTimestamp(row.updatedAt)}</strong></p>
      )) : <p className="fin-meta">Queued gifts will appear here. An Anedot settlement date is not a bank deposit.</p>}
    </section>
  );
}

function TestTransactions({ gifts, canApprove, running, sample, phrase, awaitingId, excluded, onPhrase, onAwaiting, onExclude }: {
  gifts: TestGift[];
  canApprove: boolean;
  running: boolean;
  sample: boolean;
  phrase: string;
  awaitingId: string;
  excluded: Record<string, { approverName: string; approvedAt: string }>;
  onPhrase: (value: string) => void;
  onAwaiting: (id: string) => void;
  onExclude: (id: string) => void;
}) {
  return (
    <section className="fin-panel" id="test-transactions" aria-label="Test transactions">
      <h2>Test transactions</h2>
      {gifts.length ? gifts.map((gift) => {
        const saved = excluded[gift.givingRecordId];
        const excludedNow = gift.status === "excluded" || Boolean(saved);
        const awaiting = !excludedNow && awaitingId === gift.givingRecordId;
        const status = excludedNow ? "Test transaction excluded from official reporting" : awaiting ? "Test transaction exclusion awaiting approval" : "Test transaction identified";
        const approver = saved?.approverName || gift.approverName;
        const approvedAt = saved?.approvedAt || gift.approvedAt;
        return (
          <article key={gift.givingRecordId}>
            <p className="fin-recon-note"><span>Status</span><strong>{status}</strong></p>
            <p>Amount <strong>{formatCents(gift.amountCents)}</strong></p>
            <p>Date <strong>{formatFinanceDay(gift.givenOn)}</strong></p>
            <p>Donor <strong>{gift.donorName}</strong></p>
            <p>Fund <strong>{fundLabel(gift.fund)}</strong></p>
            <p>Reason <strong>{settlementReasonLabel(gift.reason) || "Confirmed Stripe test payment."}</strong></p>
            <p>Official reports <strong>{excludedNow ? "Excluded" : "Included"}</strong></p>
            <p className="fin-meta">{excludedNow
              ? "This amount is left out of official income, donor statements, giving totals, and Covenant Partner calculations. The original record and audit history remain."
              : `${formatCents(gift.amountCents)} is still included in official income, donor statements, giving totals, and Covenant Partner calculations.`}</p>
            {excludedNow && approver && approvedAt ? <p className="fin-meta">Approved by {approver} on {formatFinanceTimestamp(approvedAt)}.</p> : null}
            {!excludedNow && canApprove ? (
              <form onSubmit={(event) => { event.preventDefault(); onExclude(gift.givingRecordId); }}>
                <label>Approval phrase
                  <input value={phrase} onChange={(event) => { onPhrase(event.target.value); onAwaiting(gift.givingRecordId); }} autoComplete="off" spellCheck={false} />
                </label>
                <p className="fin-meta">{TEST_EXCLUSION_PHRASE}</p>
                <button type="submit" className="fin-secondary" disabled={running || sample || phrase.trim() !== TEST_EXCLUSION_PHRASE}>Exclude from Official Reports</button>
              </form>
            ) : null}
          </article>
        );
      }) : <p className="fin-meta">No classified test transactions are waiting here.</p>}
    </section>
  );
}

function WeeklySummaryPanel({ summary, label }: { summary: WeeklySummary | null; label: string }) {
  return (
    <section className="fin-panel" id="weekly-summary" aria-label="Weekly processor reconciliation summary">
      <h2>Weekly processor reconciliation</h2>
      <p className="fin-meta">Separate from the weekly giving report. {label}, covering the previous Monday through Sunday.</p>
      {summary ? (
        <>
          <p className="fin-meta">{formatFinanceRange(summary.start, summary.end)} · Sent {formatFinanceTimestamp(summary.sentAt)}</p>
          <p className="fin-recon-note"><span>Online contributions</span><strong>{summary.onlineContributions}</strong></p>
          <p className="fin-recon-note"><span>Automatically reconciled</span><strong>{summary.automaticallyReconciled}</strong></p>
          <p className="fin-recon-note"><span>Manually reconciled</span><strong>{summary.manuallyReconciled}</strong></p>
          <p className="fin-recon-note"><span>Pending</span><strong>{summary.pending}</strong></p>
          <p className="fin-recon-note"><span>Exceptions requiring review</span><strong>{summary.exceptions}</strong></p>
          <p className="fin-recon-note"><span>Gross contributions</span><strong>{summary.grossContributions}</strong></p>
          <p className="fin-recon-note"><span>Actual processor fees</span><strong>{summary.actualProcessorFees}</strong></p>
          <p className="fin-recon-note"><span>Donor fee coverage applied</span><strong>{summary.donorFeeCoverage}</strong></p>
          <p className="fin-recon-note"><span>Church-absorbed fees</span><strong>{summary.churchAbsorbedFees}</strong></p>
          <p className="fin-recon-note"><span>Excess donor fee coverage</span><strong>{summary.excessDonorFeeCoverage}</strong></p>
          <p className="fin-recon-note"><span>Refunds and reversals</span><strong>{summary.refunds}</strong></p>
          <p className="fin-recon-note"><span>Net processor proceeds</span><strong>{summary.netProcessorProceeds}</strong></p>
          <p className="fin-recon-note"><span>Matched payouts</span><strong>{summary.matchedPayouts}</strong></p>
          <p className="fin-recon-note"><span>Confirmed bank deposits</span><strong>{summary.bankDeposits}</strong></p>
        </>
      ) : <p className="fin-meta">The weekly summary has not been sent yet.</p>}
    </section>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return <article className="fin-panel fin-score"><span className="fin-meta">{label}</span><strong>{value}</strong></article>;
}
