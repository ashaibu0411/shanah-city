"use client";

import { useRef, useState, type FormEvent } from "react";
import { FINANCE_EMAIL_START, type PaymentNotice } from "@/lib/finance-team/giving-email";
import type { GiverOption } from "@/lib/finance-team/giving-email-matching";
import { formatCents } from "@/lib/finance-team/money";

export type ConfirmationFund = { key: string; label: string };
export function GivingEmailConfirmation({ notice, giver, month, funds, sample, today, onBusy, onRecorded }: {
  notice: PaymentNotice; giver: GiverOption; month: string; funds: ConfirmationFund[]; sample: boolean; today: string;
  onBusy: (busy: boolean) => void; onRecorded: (message: string) => void;
}) {
  const [date, setDate] = useState("");
  const [fund, setFund] = useState("");
  const [payment, setPayment] = useState(false);
  const [identity, setIdentity] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  const [checkRequired, setCheckRequired] = useState(false);
  const lock = useRef(false);
  const ready = Boolean(date && date >= FINANCE_EMAIL_START && date <= today && fund && payment && identity && !busy && !checkRequired);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || lock.current) return;
    if (sample) { setPreview(true); return; }
    lock.current = true; setBusy(true); onBusy(true); setError("");
    try {
      const response = await fetch("/api/finance/giving-reconciliation", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-Finance-Email-Scan": "1" },
        body: JSON.stringify({ action: "record", month, notice, giverId: giver.id, giverName: giver.name, givenOn: date, fundKey: fund, paymentConfirmed: true, identityConfirmed: true }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(typeof result.error === "string" ? result.error : "Check Finance Activity and rescan before trying again.");
        if (response.status >= 409) setCheckRequired(true);
        return;
      }
      if (typeof result.contributionId !== "string") throw new Error("Unconfirmed result");
      onRecorded(result.acknowledgment === "delivered" ? "Gift recorded. In-app thank-you added to the giver’s inbox." :
        result.acknowledgment === "not_requested" ? "Gift recorded. No thank-you sent to this non-app giver." :
        "Gift recorded. Thank-you delivery needs attention in Finance; do not record again.");
    } catch {
      setCheckRequired(true);
      setError("Result not confirmed. Check Finance Activity and rescan before attempting again.");
    } finally { lock.current = false; setBusy(false); onBusy(false); }
  }
  return <form className="fin-email-confirmation" onSubmit={event => void submit(event)} data-testid="email-confirmation">
    <h4>Confirm payment</h4>
    <p className="fin-meta">{formatCents(notice.amountCents)} · {giver.name} · {giver.kind === "member" ? "In-app thank-you after recording" : "No automatic thank-you"}</p>
    <div className="fin-email-confirm-fields">
      <label>Actual payment date<input type="date" required value={date} min={FINANCE_EMAIL_START} max={today} disabled={busy || checkRequired} onChange={event => { setDate(event.target.value); setPreview(false); }} /></label>
      <label>Giving fund<select required value={fund} disabled={busy || checkRequired} onChange={event => { setFund(event.target.value); setPreview(false); }}><option value="">Choose the fund</option>{funds.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</select></label>
    </div>
    <label className="fin-email-check"><input type="checkbox" checked={payment} disabled={busy || checkRequired} onChange={event => { setPayment(event.target.checked); setPreview(false); }} /> <span>I verified the completed payment, date, amount and fund against the provider’s records.</span></label>
    <label className="fin-email-check"><input type="checkbox" checked={identity} disabled={busy || checkRequired} onChange={event => { setIdentity(event.target.checked); setPreview(false); }} /> <span>{giver.id === "non-app" ? "I checked the app directory and confirmed this payer is not an app member." : "I independently confirmed this payment belongs to the selected giver."}</span></label>
    <button type="submit" className="fin-primary" disabled={!ready}>{busy ? "Checking and recording…" : sample ? "Preview confirmation" : "Confirm and record gift"}</button>
    {sample && preview && <p role="status">Sample confirmation ready. No gift or thank-you was created.</p>}
    {error && <p role="alert" className="fin-email-warning">{error}</p>}
  </form>;
}
