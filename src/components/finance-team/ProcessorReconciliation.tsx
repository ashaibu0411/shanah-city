"use client";

import { useEffect, useState } from "react";
import { fundLabel } from "@/lib/finance-team/funds";
import { formatCents } from "@/lib/finance-team/money";
import { formatFinanceDay, formatFinanceTimestamp } from "@/lib/finance-team/periods";
import {
  sampleProcessorPreview,
  SETTLEMENT_APPROVAL_PHRASE,
  settlementReasonLabel,
  type KnownCents,
  type ProcessorPreviewLine,
  type ProcessorPreviewSummary,
  type ProcessorReconciliationStatus,
} from "@/lib/finance-team/processor-reconciliation";

type PreviewBody = {
  generatedAt: string;
  lines: ProcessorPreviewLine[];
  summary: ProcessorPreviewSummary;
  anedotNote: string;
  status: ProcessorReconciliationStatus;
};

function money(cents: number | null) {
  return cents == null ? "Not recorded" : formatCents(cents);
}

function knownMoney(sum: KnownCents) {
  if (sum.recorded === 0) return "Not recorded";
  const gifts = sum.recorded === 1 ? "gift" : "gifts";
  if (sum.missing === 0) return formatCents(sum.cents);
  return `${formatCents(sum.cents)} verified on ${sum.recorded} ${gifts}. ${sum.missing} not recorded.`;
}

function Line({ line }: { line: ProcessorPreviewLine }) {
  const reason = settlementReasonLabel(line.reason);
  const rows: Array<[string, string]> = [
    ["Original contribution", formatCents(line.contributionCents)],
    ["Total charged", money(line.chargedCents)],
    ["Donor-covered fees", money(line.donorCoveredFeeCents)],
    ["Actual processor fees", money(line.processorFeeCents)],
    ["Church-absorbed fees", money(line.churchAbsorbedFeeCents)],
    ["Refunds", money(line.refundCents)],
    ["Adjustments", money(line.adjustmentCents)],
    ["Net processor proceeds", money(line.netProceedsCents)],
    ["Processor balance", line.processorBalance],
    ["Payout", line.payout],
    ["Bank deposit", line.bankDeposit],
  ];
  return (
    <article className="fin-recon-line">
      <h3>{formatFinanceDay(line.givenOn)}</h3>
      <p className="fin-meta">{line.source === "stripe" ? "Stripe" : "Anedot"}, {fundLabel(line.fund)}</p>
      {line.referenceTail ? <p className="fin-meta">Reference ending {line.referenceTail}</p> : <p className="fin-meta">No payment reference</p>}
      {line.balanceTail ? <p className="fin-meta">Balance transaction ending {line.balanceTail}</p> : null}
      {line.settlementDate ? <p className="fin-meta">Processor settlement date {formatFinanceTimestamp(line.settlementDate)}</p> : <p className="fin-meta">Processor settlement date not recorded</p>}
      {rows.map(([label, value]) => (
        <p key={label}><span>{label}</span> <strong>{value}</strong></p>
      ))}
      {reason ? <p className="fin-meta">{reason}</p> : null}
      <p className="fin-meta">{line.willStore ? "Verified figures can be stored after approval." : "This gift stays outstanding. Missing amounts are not stored as zero."}</p>
    </article>
  );
}

function Group({ title, lines }: { title: string; lines: ProcessorPreviewLine[] }) {
  return (
    <section className="fin-panel">
      <h2>{title}</h2>
      {lines.length ? lines.map((line, index) => <Line key={`${line.source}-${line.givenOn}-${line.idTail}-${index}`} line={line} />) : <p className="fin-meta">None in this preview.</p>}
    </section>
  );
}

export function ProcessorReconciliation({ sample, status }: { sample: boolean; status?: ProcessorReconciliationStatus }) {
  const [currentStatus, setCurrentStatus] = useState<ProcessorReconciliationStatus>(status ?? {
    onlineGifts: 0,
    stripeGifts: 0,
    anedotGifts: 0,
    verifiedSettlements: 0,
    outstanding: 0,
  });
  const [preview, setPreview] = useState<PreviewBody | null>(null);
  const [running, setRunning] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (status) setCurrentStatus(status);
  }, [status]);
  const approved = reviewed && phrase === SETTLEMENT_APPROVAL_PHRASE && Boolean(preview) && !running;

  async function runPreview() {
    setNotice(null);
    setReviewed(false);
    setPhrase("");
    if (sample) {
      const samplePreview = sampleProcessorPreview();
      setPreview({
        generatedAt: new Date().toISOString(),
        lines: samplePreview.lines,
        summary: samplePreview.summary,
        anedotNote: "Sample Anedot ledger only. A missing settlement date stays not recorded.",
        status: currentStatus,
      });
      return;
    }
    setRunning(true);
    try {
      const response = await fetch("/api/finance/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "preview-processor-settlement" }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Stripe reconciliation preview failed.");
      setPreview(body as PreviewBody);
      if (body?.status) setCurrentStatus(body.status);
    } catch (error) {
      setPreview(null);
      setNotice(error instanceof Error ? error.message : "Stripe reconciliation preview failed.");
    } finally {
      setRunning(false);
    }
  }

  async function store() {
    if (!approved || !preview) return;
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
        body: JSON.stringify({ action: "apply-processor-settlement", approval: phrase }),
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

  const summary = preview?.summary;
  return (
    <div className="fin-page">
      <section className="fin-panel">
        <h2>Processor reconciliation</h2>
        {sample ? <p className="fin-meta">Sample preview. These amounts are not church records.</p> : <p className="fin-meta">Stripe is read on the server. This screen shows amounts and the last four characters of each reference.</p>}
        <p className="fin-meta">Net processor proceeds, an available Stripe balance, a payout, and a confirmed bank deposit are separate. A missing figure stays Not recorded.</p>
      </section>
      <div className="fin-scores">
        <Score label="Online gifts" value={String(currentStatus.onlineGifts)} />
        <Score label="Verified settlements" value={String(currentStatus.verifiedSettlements)} />
        <Score label="Outstanding" value={String(currentStatus.outstanding)} />
      </div>
      <p className="fin-meta">Stripe gifts {currentStatus.stripeGifts}. Anedot gifts {currentStatus.anedotGifts}.</p>
      <button type="button" className="fin-primary" disabled={running} onClick={() => void runPreview()}>
        {running ? "Reading processor records" : "Run Stripe reconciliation preview"}
      </button>
      {notice ? <p className="fin-panel">{notice}</p> : null}
      {summary ? (
        <>
          <section className="fin-panel">
            <h2>Dry-run summary</h2>
            <p className="fin-meta">Nothing is stored until you approve this preview.</p>
            <div className="fin-alloc-list">
              <p>Matched <strong>{summary.matched}</strong></p>
              <p>Unmatched <strong>{summary.unmatched}</strong></p>
              <p>Incomplete <strong>{summary.incomplete}</strong></p>
              <p>Ready to store <strong>{summary.readyToStore}</strong></p>
              <p>Available in Stripe <strong>{summary.availableInStripe}</strong></p>
              <p>Pending in Stripe <strong>{summary.pendingInStripe}</strong></p>
              <p>Payouts matched <strong>Not recorded</strong></p>
              <p>Confirmed bank deposits <strong>Not recorded</strong></p>
            </div>
            <p className="fin-recon-note"><span>Actual processor fees</span><strong>{knownMoney(summary.processorFees)}</strong></p>
            <p className="fin-recon-note"><span>Donor-covered fees</span><strong>{knownMoney(summary.donorCoveredFees)}</strong></p>
            <p className="fin-recon-note"><span>Church-absorbed fees</span><strong>{knownMoney(summary.churchAbsorbedFees)}</strong></p>
            <p className="fin-recon-note"><span>Refunds</span><strong>{knownMoney(summary.refunds)}</strong></p>
            <p className="fin-recon-note"><span>Net processor proceeds</span><strong>{knownMoney(summary.netProceeds)}</strong></p>
            <p className="fin-meta">Available in Stripe is the processor balance. It is not a payout and it is not a bank deposit.</p>
            <p className="fin-meta">{preview?.anedotNote}</p>
          </section>
          <Group title="Matched" lines={preview.lines.filter((line) => line.bucket === "matched")} />
          <Group title="Incomplete" lines={preview.lines.filter((line) => line.bucket === "incomplete")} />
          <Group title="Unmatched" lines={preview.lines.filter((line) => line.bucket === "unmatched")} />
          <section className="fin-panel">
            <h2>Senior Pastor approval</h2>
            <p className="fin-meta">Storing writes verified amounts beside the original gifts. It does not create gifts or change fund allocations. The server reads Stripe again and ignores any amounts from this page.</p>
            <label className="fin-check">
              <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
              <span>I reviewed the matched, unmatched, and incomplete records.</span>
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
