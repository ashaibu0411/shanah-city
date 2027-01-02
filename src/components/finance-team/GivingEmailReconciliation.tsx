"use client";

import { useEffect, useState } from "react";
import { FINANCE_EMAIL_START, FINANCE_INBOX, denverDay, type PaymentNotice } from "@/lib/finance-team/giving-email";
import { noticeKey, previewGiverMatches, type GiverMatch, type MatchingPreview } from "@/lib/finance-team/giving-email-matching";
import { GivingEmailGiverMatch, SAMPLE_IDENTITIES } from "./GivingEmailGiverMatch";
import type { ScanResult } from "@/lib/finance-team/giving-email-graph";
import { formatCents } from "@/lib/finance-team/money";
import { formatFinanceDay } from "@/lib/finance-team/periods";
import { SYSTEM_FUNDS } from "@/lib/finance-team/funds";
import type { ConfirmationFund } from "./GivingEmailConfirmation";
import "./giving-email-reconciliation.css";

export type GivingEmailAvailability = { configured: boolean; scanStarted: boolean; canScan: boolean; canMatch?: boolean; canRecord?: boolean; funds?: ConfirmationFund[]; month: string };
type MatchedScanResult = ScanResult & { matching?: MatchingPreview };
const SAMPLE_NOTICES: ScanResult = {
  month: "2027-01", duplicates: 1, conflicts: 0, review: 1, incomplete: false,
  candidates: [
    { method: "cashapp", donorName: "Sample Offering Giver", amountCents: 3000, feeCents: 93, reference: "D-TEST000013", noticeDate: "2027-01-03", suggestedFund: "offering", reportedStatus: "Complete" },
    { method: "zelle", donorName: "Sample Building Fund Donor", amountCents: 20000, feeCents: null, reference: "0000000014", noticeDate: "2027-01-02", suggestedFund: null, reportedStatus: "Deposited" },
    { method: "cashapp", donorName: "Sample Unmatched Payer", amountCents: 1000, feeCents: null, reference: "D-TEST000015", noticeDate: "2027-01-02", suggestedFund: "seed", reportedStatus: "Complete" },
    { method: "zelle", donorName: "Sample Alternate Member", amountCents: 5500, feeCents: null, reference: "0000000016", noticeDate: "2027-01-01", suggestedFund: null, reportedStatus: "Deposited" },
  ],
};
const SAMPLE: MatchedScanResult = { ...SAMPLE_NOTICES, matching: previewGiverMatches(SAMPLE_NOTICES.candidates, SAMPLE_IDENTITIES, [
  { method: "zelle", reference: null, amountCents: 20000, givenOn: "2027-01-02", donorName: "Sample Building Fund Donor", userId: null },
  { method: "zelle", reference: "0000000016", amountCents: 5500, givenOn: "2027-01-01", donorName: "Sample Alternate Member", userId: "sample-alternative" },
]) };
function NoticeRow({ notice, match, sample, month, funds, canRecord, today }: { notice: PaymentNotice; match?: GiverMatch; sample: boolean; month: string; funds: ConfirmationFund[]; canRecord: boolean; today: string }) {
  return <li className="fin-email-row">
    <div className="fin-email-row-header">
      <div className="fin-email-name"><h3>{notice.donorName}</h3><p className="fin-meta">{notice.method === "cashapp" ? "Cash App" : "Zelle · Bellco"} — {formatFinanceDay(notice.noticeDate)}</p></div>
      <strong className="fin-email-amount">{formatCents(notice.amountCents)}</strong>
    </div>
    <dl className="fin-email-fields">
      <div><dt>Reported status</dt><dd>{notice.reportedStatus}</dd></div>
      <div><dt>Suggested fund</dt><dd>{notice.suggestedFund ?? "Needs confirmation"}</dd></div>
      <div><dt>Reported fee</dt><dd>{notice.feeCents === null ? "Not specified" : formatCents(notice.feeCents)}</dd></div>
      <div><dt>Payment reference</dt><dd>{notice.reference}</dd></div>
    </dl>
    {match ? <GivingEmailGiverMatch match={match} sample={sample} notice={notice} month={month} funds={funds} canRecord={canRecord} today={today} /> : <p className="fin-meta">Needs Finance verification and donor matching. Not a recorded gift.</p>}
  </li>;
}
export function GivingEmailReconciliation({ sample = false, availability, statusError }: { sample?: boolean; availability?: GivingEmailAvailability; statusError?: string | null }) {
  const [month, setMonth] = useState("2027-01");
  const [result, setResult] = useState<MatchedScanResult | null>(sample ? SAMPLE : null);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  useEffect(() => { if (availability?.month) setMonth(availability.month); }, [availability?.month]);
  async function scan() {
    if (!availability?.configured || !availability.scanStarted || !availability.canScan || scanning || sample) return;
    setScanning(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/finance/giving-reconciliation", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-Finance-Email-Scan": "1" }, body: JSON.stringify({ month }),
      });
      const body = await response.json();
      if (!response.ok) { setError(typeof body.error === "string" ? body.error : "Unable to scan Outlook."); return; }
      setResult(body as MatchedScanResult);
    } catch { setError("Unable to scan Outlook. No records were created."); }
    finally { setScanning(false); }
  }
  const ready = !sample && Boolean(availability?.configured && availability.scanStarted && availability.canScan);
  return <div className="fin-page fin-email-reconciliation" data-testid="giving-email-reconciliation">
    <section className="fin-panel fin-email-config" aria-labelledby="fin-email-connection">
      <h2 id="fin-email-connection">Outlook payment notices</h2>
      <p className="fin-email-address">{FINANCE_INBOX}</p>
      <p className="fin-meta">Bellco Zelle and Cash App receipts from January 1, 2027, Denver time.</p>
      <p className="fin-email-status" role="status">{sample ? "Synthetic preview — no mailbox access" : !availability ? (statusError ? "Connection status unavailable" : "Checking connection…") : !availability.configured ? "Not connected — Microsoft authorization required" : !availability.scanStarted ? "Configured — scanning starts January 1, 2027" : !availability.canScan ? "Configured — scan permission required" : "Configured — ready for an on-demand scan"}</p>
      {!sample && <div className="fin-email-controls">
        <label>Received month <input type="month" min={FINANCE_EMAIL_START.slice(0, 7)} max={availability?.month} value={month} disabled={!ready || scanning} onChange={event => { setMonth(event.target.value); setResult(null); setError(""); }} /></label>
        <button className="fin-primary" type="button" disabled={!ready || scanning || !month} onClick={() => void scan()}>{scanning ? "Scanning Outlook…" : "Scan Outlook"}</button>
      </div>}
      <p>Scanning is read-only. Unique app members are matched automatically. Only authorized Finance confirmation creates a gift; verify actual payment records first.</p>
      {(error || statusError) && <p role="alert" className="fin-email-warning">{error || statusError}</p>}
    </section>
    <section className="fin-panel" aria-labelledby="fin-email-results">
      <h2 id="fin-email-results">Payment candidates</h2>
      {!result ? <p className="fin-meta">{scanning ? "Checking for payment notifications…" : "No scan results yet. Once the mailbox is connected, scan a month to inspect potential gifts."}</p> : <>
        <div className="fin-email-summary" role="status"><strong>{result.candidates.length} candidates</strong><span>{result.duplicates} repeat notices suppressed</span><span>{result.review + result.conflicts} need manual email review</span></div>
        {result.incomplete && <p role="alert" className="fin-email-warning">Scan limit reached. This list is incomplete; compare with the mailbox and payment providers.</p>}
        {result.review + result.conflicts > 0 && <p className="fin-meta">Some notices could not be safely parsed or had conflicting references. Inspect them in Outlook; they are not shown as gifts.</p>}
        {result.matching?.status === "ready" && result.candidates.length > 0 && <p className="fin-meta" role="status">Unique full-name matches are preselected; confirm the identity before recording. Review ambiguous or unmatched givers manually.</p>}
        {result.matching?.status === "permission_required" && <p className="fin-meta">Matching and ledger comparison require existing Finance read permission.</p>}
        {(!result.matching || result.matching.status === "unavailable") && result.candidates.length > 0 && <p role="alert" className="fin-email-warning">Giver matching and ledger comparison unavailable. The payment notices are still unverified.</p>}
        {result.candidates.length ? <ul className="fin-email-list">{result.candidates.map(notice => <NoticeRow key={noticeKey(notice)} notice={notice} sample={sample} month={result.month} funds={sample ? SYSTEM_FUNDS : availability?.funds ?? []} canRecord={!result.incomplete && (sample || Boolean(availability?.canRecord && availability?.funds?.length))} today={sample ? "2027-01-31" : denverDay(new Date())} match={result.matching?.status === "ready" ? result.matching.matches.find(item => item.key === noticeKey(notice)) : undefined} />)}</ul> : <p className="fin-meta">No supported payment notices found for this scan.</p>}
        <p className="fin-meta">Email dates, amounts, fees and categories are unverified. Existing reference and nearby payment checks are advisory; older entries may lack references. Possible duplicates are blocked. Check Finance Activity before recording again.</p>
      </>}
    </section>
  </div>;
}
