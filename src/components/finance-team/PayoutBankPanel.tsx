"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCents } from "@/lib/finance-team/money";
import {
  knownImport,
  matchAllocation,
  parseAnedotPayoutCsv,
  parseBankCsv,
  parseDonationLinkCsv,
  PAYOUT_BANK_NOTE,
  reconciliationReportRows,
  reconciliationStageLabel,
  summarizePayoutDashboard,
  type ParsedDeposit,
  type ParsedPayout,
  type PayoutStatus,
  type ReconciliationStage,
} from "@/lib/finance-team/payout-bank";

type Line = {
  donationId: string;
  givingRecordId: string | null;
  grossCents: number | null;
  donorFeeCents: number | null;
  processorFeeCents: number | null;
  refundCents: number | null;
  adjustmentCents: number | null;
  netCents: number | null;
};

type PayoutRow = {
  id: string;
  processor: string;
  payoutKey: string;
  payoutDate: string;
  bankLabel: string | null;
  status: string;
  payoutType: string;
  amountCents: number;
  allocatedCents: number;
  stage: ReconciliationStage;
  lines: Line[];
};

type DepositRow = {
  id: string;
  depositDate: string;
  amountCents: number;
  reference: string;
  description: string | null;
  evidenceNote: string | null;
  discrepancyNote: string | null;
  allocatedCents: number;
  unmatched: boolean;
  allocations: { id: string; payoutId: string; amountCents: number }[];
};

type HistoryRow = { id: string; actorName: string; action: string; summary: string; createdAt: string };

type Workspace = {
  note: string;
  dashboard: ReturnType<typeof summarizePayoutDashboard>;
  payouts: PayoutRow[];
  deposits: DepositRow[];
  history: HistoryRow[];
  report: string[][];
};

const SAMPLE_GIFTS = new Set(["gift-a", "gift-b", "gift-c"]);

function emptyWorkspace(): Workspace {
  return {
    note: PAYOUT_BANK_NOTE,
    dashboard: summarizePayoutDashboard({ gifts: [], payouts: [], deposits: [], refundCents: 0 }),
    payouts: [],
    deposits: [],
    history: [],
    report: reconciliationReportRows([]),
  };
}

function stageFor(payout: { status: string; amountCents: number; allocatedCents: number }): ReconciliationStage {
  if (payout.status === "rejected" || payout.status === "returned") return "discrepancy";
  if (payout.status === "ready" || payout.status === "notification_of_change") return "payout_recorded";
  if (Math.abs(payout.allocatedCents) >= Math.abs(payout.amountCents)) return "bank_reconciled";
  return "awaiting_bank";
}

function downloadReport(rows: string[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, "\"\"")}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "shanah-payout-reconciliation.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function PayoutBankPanel({
  sample,
  canPreview,
  canApprove,
  canExport,
}: {
  sample: boolean;
  canPreview: boolean;
  canApprove: boolean;
  canExport: boolean;
}) {
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace);
  const [processor, setProcessor] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [query, setQuery] = useState("");
  const [payoutCsv, setPayoutCsv] = useState("Payout ID,Date,Bank,Status,Type,Amount\n");
  const [linkCsv, setLinkCsv] = useState("Donation ID,Payout ID,Gross,Donor fee,Processor fee,Refund,Adjustment,Net\n");
  const [bankCsv, setBankCsv] = useState("Date,Amount,Reference,Description\n");
  const [evidence, setEvidence] = useState("");
  const [manualDate, setManualDate] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualReference, setManualReference] = useState("");
  const [matchPayout, setMatchPayout] = useState("");
  const [matchDeposit, setMatchDeposit] = useState("");
  const [matchAmount, setMatchAmount] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState("");

  async function load() {
    if (sample) return;
    const params = new URLSearchParams({ view: "payouts" });
    if (processor) params.set("processor", processor);
    if (start) params.set("start", start);
    if (end) params.set("end", end);
    if (query) params.set("q", query);
    const response = await fetch(`/api/finance/team?${params}`, { cache: "no-store" });
    const body = await response.json();
    if (response.ok) setWorkspace(body as Workspace);
  }

  useEffect(() => {
    void load();
  }, [sample, processor, start, end, query]);

  const needle = query.trim().toLowerCase();
  const shownPayouts = workspace.payouts.filter((payout) => {
    if (processor && payout.processor !== processor) return false;
    if (start && payout.payoutDate < start) return false;
    if (end && payout.payoutDate > end) return false;
    if (needle && !`${payout.payoutKey} ${payout.bankLabel ?? ""}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  const shownDeposits = workspace.deposits.filter((deposit) => {
    if (start && deposit.depositDate < start) return false;
    if (end && deposit.depositDate > end) return false;
    if (needle && !`${deposit.reference} ${deposit.description ?? ""}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  const open = shownPayouts.find((payout) => payout.id === openId) ?? null;
  const dashboard = sample ? summarizePayoutDashboard({
    gifts: [],
    payouts: shownPayouts.map((payout) => ({
      status: payout.status as PayoutStatus,
      amountCents: payout.amountCents,
      allocatedCents: payout.allocatedCents,
      lineFeeCents: payout.lines.reduce((sum, line) => sum + (line.processorFeeCents ?? 0), 0),
      batchFeeCents: payout.payoutType === "anedot_fees" || payout.payoutType === "vendor_fees" ? Math.abs(payout.amountCents) : 0,
    })),
    deposits: shownDeposits.map((deposit) => ({
      amountCents: deposit.amountCents,
      allocatedCents: deposit.allocatedCents,
      openDiscrepancy: Boolean(deposit.discrepancyNote),
    })),
    refundCents: shownPayouts.reduce((sum, payout) => sum + payout.lines.reduce((lineSum, line) => lineSum + (line.refundCents ?? 0), 0), 0),
  }) : workspace.dashboard;
  const totals = useMemo(() => [
    ["Contributions awaiting settlement", formatCents(dashboard.awaitingSettlementCents)],
    ["Settled funds awaiting payout", formatCents(dashboard.settledAwaitingPayoutCents)],
    ["Payouts awaiting bank confirmation", formatCents(dashboard.payoutsAwaitingBankCents)],
    ["Reconciled bank deposits", formatCents(dashboard.reconciledBankCents)],
    ["Outstanding discrepancies", String(dashboard.discrepancyCount)],
    ["Processor fees", formatCents(dashboard.processorFeeCents)],
    ["Refunds", formatCents(dashboard.refundCents)],
  ], [dashboard]);

  function say(text: string) {
    setMessage(text);
  }

  function applySamplePayouts(rows: ParsedPayout[]) {
    setWorkspace((current) => {
      const payouts = [...current.payouts];
      for (const row of rows) {
        payouts.unshift({
          id: `sample-${row.payoutKey}-${row.payoutType}`,
          processor: row.processor,
          payoutKey: row.payoutKey,
          payoutDate: row.payoutDate,
          bankLabel: row.bankLabel,
          status: row.status,
          payoutType: row.payoutType,
          amountCents: row.amountCents,
          allocatedCents: 0,
          stage: stageFor({ status: row.status, amountCents: row.amountCents, allocatedCents: 0 }),
          lines: [],
        });
      }
      return refreshSample({ ...current, payouts });
    });
  }

  function refreshSample(current: Workspace): Workspace {
    const payouts = current.payouts.map((payout) => ({ ...payout, stage: stageFor(payout) }));
    const deposits = current.deposits.map((deposit) => ({
      ...deposit,
      unmatched: deposit.allocatedCents === 0 && !deposit.discrepancyNote,
    }));
    const dashboard = summarizePayoutDashboard({
      gifts: [],
      payouts: payouts.map((payout) => ({
        status: payout.status as PayoutStatus,
        amountCents: payout.amountCents,
        allocatedCents: payout.allocatedCents,
        lineFeeCents: payout.lines.reduce((sum, line) => sum + (line.processorFeeCents ?? 0), 0),
        batchFeeCents: payout.payoutType === "anedot_fees" || payout.payoutType === "vendor_fees" ? Math.abs(payout.amountCents) : 0,
      })),
      deposits: deposits.map((deposit) => ({
        amountCents: deposit.amountCents,
        allocatedCents: deposit.allocatedCents,
        openDiscrepancy: Boolean(deposit.discrepancyNote),
      })),
      refundCents: payouts.reduce((sum, payout) => sum + payout.lines.reduce((lineSum, line) => lineSum + (line.refundCents ?? 0), 0), 0),
    });
    return { ...current, payouts, deposits, dashboard, report: reconciliationReportRows(payouts) };
  }

  async function run(action: string, extra: Record<string, unknown>) {
    setBusy(true);
    try {
      const response = await fetch("/api/finance/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, processor: processor || "anedot", ...extra }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save that reconciliation.");
      say(summaryFor(action, body));
      await load();
    } catch (error) {
      say(error instanceof Error ? error.message : "Unable to save that reconciliation.");
    } finally {
      setBusy(false);
    }
  }

  function previewPayouts() {
    const parsed = parseAnedotPayoutCsv(payoutCsv, processor === "stripe" ? "stripe" : "anedot");
    const existing = new Set(workspace.payouts.map((row) => `${row.processor}:${row.payoutKey}:${row.payoutType}`));
    const plan = knownImport(parsed, existing, (row) => `${row.processor}:${row.payoutKey}:${row.payoutType}`);
    say(`${plan.accepted.length} ready, ${plan.duplicates.length} duplicates, ${plan.invalid.length} invalid. No contribution is created.`);
    return plan;
  }

  return (
    <div className="fin-page">
      <p className="fin-meta">{workspace.note}</p>
      <p className="fin-meta">A payout import links existing gifts. It does not create a contribution or change giving totals.</p>
      <section className="fin-panel" aria-label="Reconciliation totals">
        {totals.map(([label, value]) => (
          <p key={label} className="fin-row"><span>{label}</span><strong>{value}</strong></p>
        ))}
      </section>
      <label>Processor
        <select value={processor} onChange={(event) => setProcessor(event.target.value)}>
          <option value="">Anedot and Stripe</option>
          <option value="anedot">Anedot</option>
          <option value="stripe">Stripe</option>
        </select>
      </label>
      <label>From
        <input type="date" value={start} onChange={(event) => setStart(event.target.value)} />
      </label>
      <label>Through
        <input type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
      </label>
      <label>Search payouts and deposits
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>

      <section className="fin-panel">
        <h2>Import payouts</h2>
        <p className="fin-meta">Anedot: Finance, then Payouts, then export. Columns are Payout ID, Date, Bank, Status, Type, and Amount. Keep the bank label as the name and last four digits.</p>
        <label>Payout CSV
          <textarea rows={5} value={payoutCsv} onChange={(event) => setPayoutCsv(event.target.value)} />
        </label>
        <div className="fin-actions-row">
          <button type="button" className="fin-secondary" disabled={!canPreview || busy} onClick={() => {
            if (sample) previewPayouts();
            else void run("preview-payout-import", { csv: payoutCsv });
          }}>Preview</button>
          <button type="button" className="fin-primary" disabled={!canApprove || busy} onClick={() => {
            if (!sample) {
              void run("approve-payout-import", { csv: payoutCsv });
              return;
            }
            const plan = previewPayouts();
            applySamplePayouts(plan.accepted);
          }}>Approve import</button>
        </div>
      </section>

      <section className="fin-panel">
        <h2>Link existing donations</h2>
        <p className="fin-meta">From the payout transfer, copy Donation ID and Payout ID. Unknown donation IDs stay unmatched and are not posted as gifts.</p>
        <label>Donation link CSV
          <textarea rows={5} value={linkCsv} onChange={(event) => setLinkCsv(event.target.value)} />
        </label>
        <div className="fin-actions-row">
          <button type="button" className="fin-secondary" disabled={!canPreview || busy} onClick={() => {
            const parsed = parseDonationLinkCsv(linkCsv);
            if (sample) say(`${parsed.accepted.length} rows ready. Sample gifts are gift-a, gift-b, and gift-c.`);
            else void run("preview-donation-links", { csv: linkCsv });
          }}>Preview</button>
          <button type="button" className="fin-primary" disabled={!canApprove || busy} onClick={() => {
            if (!sample) {
              void run("approve-donation-links", { csv: linkCsv });
              return;
            }
            const parsed = parseDonationLinkCsv(linkCsv);
            setWorkspace((current) => {
              const payouts = current.payouts.map((payout) => ({ ...payout, lines: [...payout.lines] }));
              let linked = 0;
              let unknown = 0;
              for (const line of parsed.accepted) {
                const payout = payouts.find((row) => row.payoutKey === line.payoutKey);
                if (!payout || !SAMPLE_GIFTS.has(line.donationId) || payout.lines.some((row) => row.donationId === line.donationId)) {
                  if (!SAMPLE_GIFTS.has(line.donationId)) unknown += 1;
                  continue;
                }
                payout.lines.push({ ...line, givingRecordId: line.donationId });
                linked += 1;
              }
              say(`Linked ${linked}. ${unknown} unknown donation IDs were not posted.`);
              return refreshSample({ ...current, payouts });
            });
          }}>Approve links</button>
        </div>
      </section>

      <section className="fin-panel">
        <h2>Bank deposits</h2>
        <p className="fin-meta">Import a Date, Amount, Reference, Description file or record one verified deposit. Shanah City does not ask for bank login.</p>
        <label>Bank CSV
          <textarea rows={4} value={bankCsv} onChange={(event) => setBankCsv(event.target.value)} />
        </label>
        <label>Evidence note
          <input value={evidence} onChange={(event) => setEvidence(event.target.value)} placeholder="Statement date and where it was checked" />
        </label>
        <div className="fin-actions-row">
          <button type="button" className="fin-secondary" disabled={!canPreview || busy} onClick={() => {
            const plan = parseBankCsv(bankCsv);
            say(`${plan.accepted.length} deposits ready, ${plan.duplicates.length} duplicates, ${plan.invalid.length} invalid.`);
            if (!sample) void run("preview-bank-import", { csv: bankCsv });
          }}>Preview</button>
          <button type="button" className="fin-primary" disabled={!canApprove || busy || evidence.trim().length < 8} onClick={() => {
            if (!sample) {
              void run("approve-bank-import", { csv: bankCsv, evidenceNote: evidence });
              return;
            }
            const parsed = parseBankCsv(bankCsv);
            const existing = new Set(workspace.deposits.map((row) => `${row.depositDate}:${row.amountCents}:${row.reference}`));
            const plan = knownImport(parsed, existing, (row: ParsedDeposit) => `${row.depositDate}:${row.amountCents}:${row.reference}`);
            setWorkspace((current) => refreshSample({
              ...current,
              deposits: [
                ...plan.accepted.map((row) => ({
                  id: `sample-${row.reference}`,
                  depositDate: row.depositDate,
                  amountCents: row.amountCents,
                  reference: row.reference,
                  description: row.description,
                  evidenceNote: evidence,
                  discrepancyNote: null,
                  allocatedCents: 0,
                  unmatched: true,
                  allocations: [],
                })),
                ...current.deposits,
              ],
            }));
            say(`Recorded ${plan.accepted.length}. ${plan.duplicates.length} duplicates were skipped.`);
          }}>Approve deposits</button>
        </div>
        <label>Deposit date
          <input type="date" value={manualDate} onChange={(event) => setManualDate(event.target.value)} />
        </label>
        <label>Amount
          <input inputMode="decimal" value={manualAmount} onChange={(event) => setManualAmount(event.target.value)} />
        </label>
        <label>Reference
          <input value={manualReference} onChange={(event) => setManualReference(event.target.value)} />
        </label>
        <button type="button" className="fin-primary" disabled={!canApprove || busy} onClick={() => {
          const amount = Number(manualAmount.replace(/[$,]/g, ""));
          const amountCents = Number.isFinite(amount) ? Math.round(amount * 100) : 0;
          if (!sample) {
            void run("record-bank-deposit", { depositDate: manualDate, amountCents, reference: manualReference, evidenceNote: evidence });
            return;
          }
          if (!manualDate || !manualReference.trim() || amountCents === 0 || evidence.trim().length < 8) {
            say("A manual deposit needs a date, amount, reference, and evidence note.");
            return;
          }
          setWorkspace((current) => refreshSample({
            ...current,
            deposits: [{
              id: `sample-${manualReference}`,
              depositDate: manualDate,
              amountCents,
              reference: manualReference.trim(),
              description: null,
              evidenceNote: evidence,
              discrepancyNote: null,
              allocatedCents: 0,
              unmatched: true,
              allocations: [],
            }, ...current.deposits],
          }));
          say("Recorded the verified deposit. It is not reconciled until a payout is matched.");
        }}>Record verified deposit</button>
      </section>

      {message ? <p className="fin-status" role="status">{message}</p> : null}

      <section className="fin-panel">
        <h2>Payout history</h2>
        {shownPayouts.length === 0 ? <p className="fin-meta">No payouts in this view.</p> : shownPayouts.map((payout) => (
          <button key={payout.id} type="button" className="fin-secondary" onClick={() => setOpenId(payout.id === openId ? "" : payout.id)}>
            {payout.payoutDate} · {payout.processor} · {payout.payoutKey} · {formatCents(payout.amountCents)} · {reconciliationStageLabel(payout.stage)}
          </button>
        ))}
        {open ? (
          <div>
            <h3>{open.payoutKey}</h3>
            <p className="fin-meta">{reconciliationStageLabel(open.stage)}. Bank label: {open.bankLabel || "Not in the export"}.</p>
            {open.lines.length === 0 ? <p className="fin-meta">No donations are linked yet.</p> : open.lines.map((line) => (
              <p key={line.donationId} className="fin-meta">
                {line.donationId}
                {line.grossCents != null ? ` · Gross ${formatCents(line.grossCents)}` : ""}
                {line.donorFeeCents != null ? ` · Donor fee ${formatCents(line.donorFeeCents)}` : ""}
                {line.processorFeeCents != null ? ` · Processor fee ${formatCents(line.processorFeeCents)}` : ""}
                {line.refundCents ? ` · Refund ${formatCents(line.refundCents)}` : ""}
                {line.adjustmentCents ? ` · Adjustment ${formatCents(line.adjustmentCents)}` : ""}
                {line.netCents != null ? ` · Net ${formatCents(line.netCents)}` : ""}
              </p>
            ))}
          </div>
        ) : null}
      </section>

      <section className="fin-panel">
        <h2>Match a payout to a deposit</h2>
        <label>Payout
          <select value={matchPayout} onChange={(event) => setMatchPayout(event.target.value)}>
            <option value="">Choose</option>
            {shownPayouts.filter((payout) => payout.status === "sent").map((payout) => (
              <option key={payout.id} value={payout.id}>{payout.payoutKey} · {formatCents(payout.amountCents - payout.allocatedCents)} open</option>
            ))}
          </select>
        </label>
        <label>Deposit
          <select value={matchDeposit} onChange={(event) => setMatchDeposit(event.target.value)}>
            <option value="">Choose</option>
            {shownDeposits.map((deposit) => (
              <option key={deposit.id} value={deposit.id}>{deposit.depositDate} · {deposit.reference} · {formatCents(deposit.amountCents - deposit.allocatedCents)} open</option>
            ))}
          </select>
        </label>
        <label>Amount to allocate
          <input inputMode="decimal" value={matchAmount} onChange={(event) => setMatchAmount(event.target.value)} />
        </label>
        <button type="button" className="fin-primary" disabled={!canApprove || busy} onClick={() => {
          const amount = Number(matchAmount.replace(/[$,]/g, ""));
          const amountCents = Number.isFinite(amount) ? Math.round(amount * 100) : 0;
          const payout = workspace.payouts.find((row) => row.id === matchPayout);
          const deposit = workspace.deposits.find((row) => row.id === matchDeposit);
          if (!payout || !deposit) {
            say("Choose a sent payout and a recorded deposit.");
            return;
          }
          if (!sample) {
            void run("match-payout-deposit", { payoutId: payout.id, depositId: deposit.id, amountCents });
            return;
          }
          const decision = matchAllocation({
            payoutAmountCents: payout.amountCents,
            payoutAllocatedCents: payout.allocatedCents,
            depositAmountCents: deposit.amountCents,
            depositAllocatedCents: deposit.allocatedCents,
            amountCents,
            duplicatePair: false,
          });
          if (!decision.ok) {
            say(decision.reason);
            return;
          }
          setWorkspace((current) => refreshSample({
            ...current,
            payouts: current.payouts.map((row) => row.id === payout.id ? { ...row, allocatedCents: row.allocatedCents + amountCents } : row),
            deposits: current.deposits.map((row) => row.id === deposit.id ? { ...row, allocatedCents: row.allocatedCents + amountCents, allocations: [...row.allocations, { id: `sample-alloc-${row.allocations.length}`, payoutId: payout.id, amountCents }] } : row),
          }));
          say("Matched the allocation. The contribution record was not changed.");
        }}>Match</button>
        {shownDeposits.flatMap((deposit) => deposit.allocations.map((allocation) => (
          <button key={allocation.id} type="button" className="fin-secondary" disabled={!canApprove || busy} onClick={() => {
            if (!sample) {
              void run("reverse-allocation", { allocationId: allocation.id, reason: "Reversal recorded by a finance reviewer." });
              return;
            }
            setWorkspace((current) => refreshSample({
              ...current,
              payouts: current.payouts.map((row) => row.id === allocation.payoutId ? { ...row, allocatedCents: row.allocatedCents - allocation.amountCents } : row),
              deposits: current.deposits.map((row) => row.id === deposit.id ? { ...row, allocatedCents: row.allocatedCents - allocation.amountCents, allocations: row.allocations.filter((item) => item.id !== allocation.id) } : row),
            }));
            say("Reversed the match. The contribution record was not changed.");
          }}>Reverse {formatCents(allocation.amountCents)} on {deposit.reference}</button>
        )))}
      </section>

      <section className="fin-panel">
        <h2>Unmatched deposits</h2>
        {shownDeposits.filter((deposit) => deposit.unmatched).length === 0 ? <p className="fin-meta">No unmatched deposits.</p> : shownDeposits.filter((deposit) => deposit.unmatched).map((deposit) => (
          <p key={deposit.id} className="fin-meta">{deposit.depositDate} · {deposit.reference} · {formatCents(deposit.amountCents)}</p>
        ))}
      </section>
      <section className="fin-panel">
        <h2>Discrepancies</h2>
        {shownDeposits.filter((deposit) => deposit.discrepancyNote).length === 0
          && shownPayouts.filter((payout) => payout.stage === "discrepancy").length === 0
          ? <p className="fin-meta">No open discrepancies.</p>
          : null}
        {shownDeposits.filter((deposit) => deposit.discrepancyNote).map((deposit) => (
          <p key={deposit.id} className="fin-meta">{deposit.reference}: {deposit.discrepancyNote}</p>
        ))}
        {shownPayouts.filter((payout) => payout.stage === "discrepancy").map((payout) => (
          <p key={payout.id} className="fin-meta">{payout.payoutKey} is {payout.status}.</p>
        ))}
        <button type="button" className="fin-secondary" disabled={!canApprove || !matchDeposit || busy} onClick={() => {
          if (!sample) {
            void run("record-deposit-discrepancy", { depositId: matchDeposit, note: evidence || "Amount does not match the payout." });
            return;
          }
          setWorkspace((current) => refreshSample({
            ...current,
            deposits: current.deposits.map((row) => row.id === matchDeposit ? { ...row, discrepancyNote: evidence || "Amount does not match the payout." } : row),
          }));
          say("Recorded the discrepancy. The deposit is not marked reconciled.");
        }}>Mark selected deposit as a discrepancy</button>
      </section>

      {canExport ? (
        <button type="button" className="fin-secondary" onClick={() => downloadReport(sample ? reconciliationReportRows(shownPayouts) : workspace.report)}>Download reconciliation report</button>
      ) : null}
      {workspace.history.length ? (
        <section className="fin-panel">
          <h2>Audit history</h2>
          {workspace.history.map((event) => (
            <p key={event.id} className="fin-meta">{event.summary}</p>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function summaryFor(action: string, body: Record<string, unknown>) {
  if (action.startsWith("preview-payout")) return `${body.plan && typeof body.plan === "object" ? (body.plan as { accepted?: unknown[] }).accepted?.length ?? 0 : 0} payouts ready to approve.`;
  if (action === "approve-payout-import") return `Imported ${body.imported ?? 0}. Duplicates skipped: ${body.duplicates ?? 0}.`;
  if (action === "preview-donation-links") return `${Array.isArray(body.matched) ? body.matched.length : 0} existing gifts can be linked. Unknown: ${Array.isArray(body.unknown) ? body.unknown.length : 0}.`;
  if (action === "approve-donation-links") return `Linked ${body.linked ?? 0}. Unknown donation IDs were not posted.`;
  if (action === "preview-bank-import") return `${body.plan && typeof body.plan === "object" ? (body.plan as { accepted?: unknown[] }).accepted?.length ?? 0 : 0} deposits ready to approve.`;
  if (action === "approve-bank-import" || action === "record-bank-deposit") return `Recorded ${body.imported ?? 0} deposit.`;
  if (action === "match-payout-deposit") return "Matched the payout to the deposit.";
  if (action === "record-deposit-discrepancy") return "Recorded the discrepancy.";
  return "Saved.";
}
