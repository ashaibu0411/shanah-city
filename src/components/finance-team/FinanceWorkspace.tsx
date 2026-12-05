"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { SYSTEM_FUNDS } from "@/lib/finance-team/funds";
import { CASH_DENOMINATIONS, denominationTotal } from "@/lib/finance-team/reconciliation";
import { centsFromInput, formatCents, sumCents } from "@/lib/finance-team/money";
import { FINANCE_THANK_YOU } from "@/lib/finance-team/acknowledgments";

const SECTIONS = [
  ["", "Dashboard"],
  ["record", "Record donation"],
  ["count", "Sunday count"],
  ["sheets", "Weekly sheets"],
  ["pending", "Pending"],
  ["reconcile", "Reconciliation"],
  ["donors", "Donors"],
  ["thanks", "Thank-you"],
  ["reports", "Reports"],
  ["statements", "Statements"],
  ["settings", "Settings"],
] as const;

const METHODS = ["cash", "cashapp", "zelle", "check", "other"] as const;
const COUNT_METHODS = ["cash", "cashapp", "zelle", "check"] as const;
const METHOD_LABELS: Record<string, string> = { cash: "Cash", cashapp: "Cash App", zelle: "Zelle", check: "Check", other: "Other" };
const SERVICE_LABELS: Record<string, string> = { sunday_celebration: "Sunday Celebration", friday_glory: "Friday Glory Encounter", other: "Other service" };
const field = "mt-1 w-full min-h-12 rounded-lg border border-night-900/15 bg-white px-3 text-base text-night-900 outline-none focus:border-clay-500 dark:border-white/15 dark:bg-night-950 dark:text-sand-50";
const labelClass = "block text-sm font-medium text-night-800 dark:text-sand-100";

export function FinanceWorkspace({ section = "", sample = false }: { section?: string; sample?: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(sample ? "Sample records only. Nothing here is a real gift." : null);
  const [data, setData] = useState<Record<string, unknown>>(sample ? sampleData(section) : {});
  const [amount, setAmount] = useState(sample ? "150.00" : "");
  const [fundAmount, setFundAmount] = useState(sample ? "100.00" : "");
  const [secondFund, setSecondFund] = useState(sample ? "50.00" : "");
  const [donorKind, setDonorKind] = useState(sample ? "member" : "member");
  const [query, setQuery] = useState(sample ? "Ada" : "");
  const [members, setMembers] = useState<{ id: string; name: string; email: string }[]>(sample ? [{ id: "sample-member", name: "Ada Mensah", email: "ada@example.com" }] : []);
  const [denoms, setDenoms] = useState<Record<string, number>>(sample ? { "2000": 10, "1000": 4 } : {});
  const [cells, setCells] = useState<Record<string, string>>(sample ? { "offering:cash": "800.00" } : {});
  const [entryKey, setEntryKey] = useState(() => (sample ? "sample-key" : `entry-${Date.now()}`));
  const countForm = useRef<HTMLFormElement>(null);

  function submitCount(submit: boolean) {
    if (!countForm.current) return;
    const form = new FormData(countForm.current);
    const lines = Object.entries(cells).map(([key, amountValue]) => {
      const [fundKey, method] = key.split(":");
      return { fundKey, method, amount: amountValue };
    });
    void post({ action: submit ? "submit-count" : "save-count", serviceDate: form.get("serviceDate"), serviceKey: form.get("serviceKey"), notes: form.get("notes"), discrepancyNotes: form.get("discrepancyNotes"), denominations: denoms, lines });
  }

  useEffect(() => {
    if (sample) return;
    const view = section === "reconcile" || section === "" ? "dashboard" : section === "reports" || section === "statements" ? "report" : section === "settings" ? "funds" : section;
    const path = section === "reports" || section === "statements" ? "report" : view === "count" ? "sheets" : view;
    void fetch(`/api/finance/team?view=${path}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load finance.");
        setData(body);
      })
      .catch((error: Error) => setMessage(error.message));
  }, [sample, section]);

  useEffect(() => {
    if (sample || query.trim().length < 2) return;
    const handle = setTimeout(() => {
      void fetch(`/api/finance/team?view=members&q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((body) => setMembers(body.members ?? []));
    }, 200);
    return () => clearTimeout(handle);
  }, [query, sample]);

  const denomTotal = useMemo(() => denominationTotal(denoms), [denoms]);

  async function post(body: Record<string, unknown>) {
    if (sample) {
      setMessage("Sample mode does not save.");
      return;
    }
    const response = await fetch("/api/finance/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = await response.json();
    if (!response.ok) {
      setMessage(payload.error || "Request failed.");
      return;
    }
    if (body.action === "record") {
      setEntryKey(`entry-${Date.now()}`);
      setAmount("");
      setFundAmount("");
      setSecondFund("");
      setMessage("Saved. Enter the next gift.");
      return;
    }
    setMessage("Saved.");
    router.refresh();
  }

  function fundCountCents(fundKey: string) {
    return sumCents(COUNT_METHODS.map((method) => centsFromInput(cells[`${fundKey}:${method}`] ?? "") ?? 0));
  }

  function methodCountCents(method: string) {
    return sumCents(SYSTEM_FUNDS.map((fund) => centsFromInput(cells[`${fund.key}:${method}`] ?? "") ?? 0));
  }

  return (
    <div className="mx-auto w-full max-w-3xl text-night-900 dark:text-sand-50">
      <p className="font-display text-2xl text-night-950 dark:text-sand-50">Finance team</p>
      <p className="mt-1 text-sm text-night-600 dark:text-sand-300">Contributions, counts, and statements for authorized finance roles.</p>
      <nav className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Finance sections">
        {SECTIONS.map(([href, name]) => {
          const active = section === href;
          return (
            <Link key={href || "home"} href={sample ? `/finance/samples#${href || "dashboard"}` : `/finance/${href}`} className={`rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-night-900 text-sand-50 dark:bg-sand-100 dark:text-night-900" : "bg-sand-100 text-night-800 dark:bg-night-900 dark:text-sand-100"}`}>
              {name}
            </Link>
          );
        })}
      </nav>
      {message ? <p className="mt-4 text-sm text-night-700 dark:text-sand-200" role="status">{message}</p> : null}

      {section === "" ? <Dashboard data={data} /> : null}
      {section === "record" ? (
        <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void post({ action: "record", idempotencyKey: String(form.get("idempotencyKey")), donorKind, userId: form.get("userId"), donorName: form.get("donorName"), donorEmail: form.get("donorEmail"), donorPhone: form.get("donorPhone"), amount, method: form.get("method"), reference: form.get("reference"), givenOn: form.get("givenOn"), verificationStatus: form.get("verificationStatus"), acknowledgmentPreference: form.get("ack"), notes: form.get("notes"), serviceCountId: form.get("serviceCountId"), offPlatformIntentId: form.get("intentId"), confirmDuplicate: form.get("confirmDuplicate") === "on", allocations: [{ fundKey: form.get("fund"), amount: fundAmount || amount }, ...(secondFund ? [{ fundKey: form.get("fund2"), amount: secondFund }] : [])] }); }}>
          <input type="hidden" name="idempotencyKey" value={entryKey} readOnly />
          <Field label="Donor">
            <select name="donorKind" className={field} value={donorKind} onChange={(event) => setDonorKind(event.target.value)}>
              <option value="member">Member</option>
              <option value="non_app">Non-app donor</option>
              <option value="anonymous">Anonymous</option>
            </select>
          </Field>
          {donorKind === "member" ? (
            <Field label="Find member">
              <input className={field} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or email" autoComplete="off" />
              <div className="mt-2 space-y-1">
                {members.map((member) => (
                  <label key={member.id} className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="radio" name="userId" value={member.id} defaultChecked={sample} />
                    <span>{member.name}</span>
                  </label>
                ))}
              </div>
            </Field>
          ) : null}
          {donorKind !== "anonymous" ? (
            <>
              <Field label="Donor name"><input name="donorName" className={field} defaultValue={sample ? "Ada Mensah" : ""} /></Field>
              <Field label="Email"><input name="donorEmail" type="email" className={field} defaultValue={sample ? "ada@example.com" : ""} /></Field>
              <Field label="Phone"><input name="donorPhone" inputMode="tel" className={field} /></Field>
            </>
          ) : null}
          <Field label="Amount">
            <input className={field} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Amount" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fund"><select name="fund" className={field}>{SYSTEM_FUNDS.map((fund) => <option key={fund.key} value={fund.key}>{fund.label}</option>)}</select></Field>
            <Field label="Fund amount"><input className={field} inputMode="decimal" value={fundAmount} onChange={(event) => setFundAmount(event.target.value)} /></Field>
            <Field label="Second fund"><select name="fund2" className={field}><option value="">None</option>{SYSTEM_FUNDS.map((fund) => <option key={fund.key} value={fund.key}>{fund.label}</option>)}</select></Field>
            <Field label="Second amount"><input className={field} inputMode="decimal" value={secondFund} onChange={(event) => setSecondFund(event.target.value)} /></Field>
          </div>
          <Field label="Date received"><input name="givenOn" type="date" className={field} defaultValue="2026-12-06" /></Field>
          <Field label="Payment method"><select name="method" className={field}>{METHODS.map((method) => <option key={method} value={method}>{METHOD_LABELS[method]}</option>)}</select></Field>
          <Field label="Transaction reference"><input name="reference" className={field} defaultValue={sample ? "ZELLE-1001" : ""} /></Field>
          <Field label="Verification"><select name="verificationStatus" className={field}><option value="pending">Pending review</option><option value="verified">Verified</option></select></Field>
          <Field label="Acknowledgment"><select name="ack" className={field}><option value="auto">One suitable channel</option><option value="in_app">In-app</option><option value="email">Email</option><option value="sms">Text, if allowed</option><option value="none">None</option></select></Field>
          <Field label="Count batch"><input name="serviceCountId" className={field} placeholder="Optional count id" /></Field>
          <Field label="Reported payment id"><input name="intentId" className={field} placeholder="Optional Zelle or Cash App report" /></Field>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="confirmDuplicate" /> Confirm this reference is a separate gift</label>
          <Field label="Notes"><textarea name="notes" className={field} rows={3} /></Field>
          <Button type="submit" className="w-full min-h-12">Save and enter another</Button>
        </form>
      ) : null}

      {section === "count" ? (
        <form ref={countForm} className="mt-6 space-y-4" onSubmit={(event) => event.preventDefault()}>
          <Field label="Service date"><input name="serviceDate" type="date" className={field} defaultValue="2026-12-06" /></Field>
          <Field label="Service"><select name="serviceKey" className={field}><option value="sunday_celebration">Sunday Celebration</option><option value="friday_glory">Friday Glory Encounter</option><option value="other">Other service</option></select></Field>
          {SYSTEM_FUNDS.map((fund) => (
            <fieldset key={fund.key} className="space-y-2">
              <legend className="text-sm font-semibold">{fund.label}{fund.restricted ? " · restricted" : ""}</legend>
              <div className="grid grid-cols-2 gap-2">
                {COUNT_METHODS.map((method) => (
                  <label key={method} className={labelClass}>{METHOD_LABELS[method]}
                    <input inputMode="decimal" className={field} value={cells[`${fund.key}:${method}`] ?? ""} onChange={(event) => setCells((current) => ({ ...current, [`${fund.key}:${method}`]: event.target.value }))} />
                  </label>
                ))}
              </div>
              <p className="text-sm">Category total {formatCents(fundCountCents(fund.key))}</p>
            </fieldset>
          ))}
          <div className="space-y-1 text-sm">
            {COUNT_METHODS.map((method) => <p key={method}>{METHOD_LABELS[method]} total {formatCents(methodCountCents(method))}</p>)}
            <p className="font-semibold">Count total {formatCents(sumCents(SYSTEM_FUNDS.map((fund) => fundCountCents(fund.key))))}</p>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">Cash denominations</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {CASH_DENOMINATIONS.map((cents) => (
                <label key={cents} className={labelClass}>{formatCents(cents)}
                  <input inputMode="numeric" className={field} value={denoms[String(cents)] ?? ""} onChange={(event) => setDenoms((current) => ({ ...current, [String(cents)]: Number(event.target.value || 0) }))} />
                </label>
              ))}
            </div>
            <p className="mt-2 text-sm">Denomination total {formatCents(denomTotal)}</p>
          </fieldset>
          <Field label="Notes"><textarea name="notes" className={field} rows={2} /></Field>
          <Field label="Discrepancies"><textarea name="discrepancyNotes" className={field} rows={2} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" className="min-h-12" onClick={() => submitCount(false)}>Save draft</Button>
            <Button type="button" className="min-h-12" onClick={() => submitCount(true)}>Submit for review</Button>
          </div>
        </form>
      ) : null}

      {section === "sheets" ? <SheetList data={data} onApprove={(countId) => void post({ action: "approve-count", countId })} onReopen={(countId) => void post({ action: "reopen-count", countId, reason: "Correction after review" })} /> : null}
      {section === "pending" ? <PendingList data={data} onVerify={(contributionId) => void post({ action: "verify", contributionId })} /> : null}
      {section === "reconcile" ? <Reconcile data={data} /> : null}
      {section === "donors" ? <DonorList data={data} /> : null}
      {section === "thanks" ? (
        <section className="mt-6 space-y-3">
          <p className="text-sm leading-6">{FINANCE_THANK_YOU}</p>
          <AckList data={data} onResend={(contributionId) => void post({ action: "resend", contributionId })} />
        </section>
      ) : null}
      {section === "reports" ? <ReportView data={data} sample={sample} /> : null}
      {section === "statements" ? (
        <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void post({ action: "draft-statement", donorName: form.get("donorName"), start: form.get("start"), end: form.get("end") }); }}>
          <Field label="Donor name"><input name="donorName" className={field} defaultValue={sample ? "Ada Mensah" : ""} /></Field>
          <Field label="From"><input name="start" type="date" className={field} defaultValue="2026-01-01" /></Field>
          <Field label="Through"><input name="end" type="date" className={field} defaultValue="2026-12-31" /></Field>
          <Button type="submit" className="min-h-12">Draft statement for review</Button>
          {sample ? <p className="text-sm leading-6">No goods or services were provided in return, other than intangible religious benefits. Review before issuance.</p> : null}
        </form>
      ) : null}
      {section === "settings" ? (
        <div className="mt-6 space-y-6">
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void post({ action: "save-fund", key: form.get("key"), label: form.get("label"), restricted: form.get("restricted") === "on" }); }}>
            <Field label="Additional fund key"><input name="key" className={field} placeholder="youth_outreach" /></Field>
            <Field label="Name"><input name="label" className={field} /></Field>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input name="restricted" type="checkbox" /> Restricted designation</label>
            <Button type="submit" className="min-h-12">Save fund</Button>
          </form>
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void post({ action: "grant-role", userId: form.get("userId"), role: form.get("role"), enabled: true }); }}>
            <Field label="Member id"><input name="userId" className={field} /></Field>
            <Field label="Role"><select name="role" className={field}><option value="director">Finance Director</option><option value="entry">Entry Clerk</option><option value="counter">Counter</option><option value="reviewer">Reviewer</option><option value="viewer">Read-only Viewer</option></select></Field>
            <Button type="submit" variant="secondary" className="min-h-12">Grant role</Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className={labelClass}>{label}{children}</label>;
}

function Dashboard({ data }: { data: Record<string, unknown> }) {
  const pending = Number(data.pending ?? 2);
  const counts = (data.counts as { serviceDate?: string; serviceKey?: string; status?: string }[]) ?? [{ serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "submitted" }];
  return (
    <section className="mt-6 space-y-3">
      <p className="text-sm">Pending verification: {pending}</p>
      <ul className="space-y-2 text-sm">
        {counts.map((count, index) => <li key={index}>{count.serviceDate} · {SERVICE_LABELS[count.serviceKey ?? ""] ?? count.serviceKey} · {count.status}</li>)}
      </ul>
    </section>
  );
}

function SheetList({ data, onApprove, onReopen }: { data: Record<string, unknown>; onApprove: (id: string) => void; onReopen: (id: string) => void }) {
  const counts = (data.counts as { id: string; serviceDate: string; serviceKey: string; status: string; countedByName?: string }[]) ?? [];
  return (
    <ul className="mt-6 space-y-3">
      {counts.map((count) => (
        <li key={count.id} className="border-b border-night-900/10 pb-3 dark:border-white/10">
          <p className="text-sm font-medium">{count.serviceDate} · {count.serviceKey} · {count.status}</p>
          <p className="text-sm text-night-600 dark:text-sand-300">Counted by {count.countedByName || "—"}</p>
          <div className="mt-2 flex gap-2">
            <Button type="button" className="min-h-11" onClick={() => onApprove(count.id)}>Approve</Button>
            <Button type="button" variant="secondary" className="min-h-11" onClick={() => onReopen(count.id)}>Reopen</Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PendingList({ data, onVerify }: { data: Record<string, unknown>; onVerify: (id: string) => void }) {
  const contributions = (data.contributions as { id: string; donorName: string; amountCents: number; method: string }[]) ?? [];
  const intents = (data.intents as { id: string; amount: number; methodKey: string }[]) ?? [];
  return (
    <div className="mt-6 space-y-4">
      <ul className="space-y-3">
        {contributions.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3 border-b border-night-900/10 pb-3 dark:border-white/10">
            <span className="text-sm">{row.donorName} · {row.method} · {formatCents(row.amountCents)}</span>
            <Button type="button" className="min-h-11" onClick={() => onVerify(row.id)}>Verify</Button>
          </li>
        ))}
      </ul>
      <div>
        <p className="text-sm font-medium">Reported Zelle and Cash App</p>
        <ul className="mt-2 space-y-1 text-sm">{intents.map((intent) => <li key={intent.id}>{intent.methodKey} · ${Number(intent.amount).toFixed(2)}</li>)}</ul>
      </div>
    </div>
  );
}

function Reconcile({ data }: { data: Record<string, unknown> }) {
  const report = data.report as { grossCents?: number; namedCents?: number; anonymousCents?: number; statementNote?: string } | undefined;
  return (
    <section className="mt-6 space-y-2 text-sm leading-6">
      <p>Named gifts inside a count stay inside that count. They are not added a second time.</p>
      <p>Gross {formatCents(report?.grossCents ?? 80000)}</p>
      <p>Named {formatCents(report?.namedCents ?? 50000)}</p>
      <p>Anonymous and unallocated {formatCents(report?.anonymousCents ?? 30000)}</p>
      <p>{report?.statementNote || "These totals are contributions, not a complete accounting statement."}</p>
    </section>
  );
}

function DonorList({ data }: { data: Record<string, unknown> }) {
  const donors = (data.donors as { id: string; donorName: string; donorKind: string; amountCents: number }[]) ?? [];
  return <ul className="mt-6 space-y-2 text-sm">{donors.map((donor) => <li key={donor.id}>{donor.donorName} · {donor.donorKind} · {formatCents(donor.amountCents)}</li>)}</ul>;
}

function AckList({ data, onResend }: { data: Record<string, unknown>; onResend: (id: string) => void }) {
  const rows = (data.acknowledgments as { id: string; channel: string; status: string; contribution?: { donorName: string }; contributionId?: string }[]) ?? [];
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.id} className="flex items-center justify-between gap-3 text-sm">
          <span>{row.contribution?.donorName} · {row.channel} · {row.status}</span>
          <Button type="button" variant="secondary" className="min-h-11" onClick={() => onResend(row.contributionId || row.id)}>Resend</Button>
        </li>
      ))}
    </ul>
  );
}

function ReportView({ data, sample }: { data: Record<string, unknown>; sample: boolean }) {
  const report = (data.report as { start?: string; end?: string; grossCents?: number; feeCents?: number; refundCents?: number; netCents?: number; statementNote?: string }) ?? {};
  const start = report.start || "2026-12-01";
  const end = report.end || "2026-12-07";
  return (
    <section className="mt-6 space-y-2 text-sm leading-6">
      <p>{start} to {end}</p>
      <p>Gross {formatCents(report.grossCents ?? 0)}</p>
      <p>Fees {formatCents(report.feeCents ?? 0)}</p>
      <p>Refunds {formatCents(report.refundCents ?? 0)}</p>
      <p>Net {formatCents(report.netCents ?? 0)}</p>
      <p>{report.statementNote}</p>
      {sample ? null : (
        <div className="flex flex-wrap gap-2 pt-2">
          <Button href={`/api/finance/team/export?format=pdf&period=custom&start=${start}&end=${end}`}>Download PDF</Button>
          <Button href={`/api/finance/team/export?format=xlsx&period=custom&start=${start}&end=${end}`} variant="secondary">Download Excel</Button>
        </div>
      )}
    </section>
  );
}

function sampleData(section: string): Record<string, unknown> {
  if (section === "pending") return { contributions: [{ id: "sample-1", donorName: "Ada Mensah", amountCents: 15000, method: "cash" }], intents: [{ id: "intent-1", amount: 40, methodKey: "zelle" }] };
  if (section === "donors") return { donors: [{ id: "sample-1", donorName: "Ada Mensah", donorKind: "member", amountCents: 15000 }] };
  if (section === "thanks") return { acknowledgments: [{ id: "ack-1", contributionId: "sample-1", channel: "in_app", status: "sent", contribution: { donorName: "Ada Mensah" } }] };
  if (section === "sheets") return { counts: [{ id: "count-1", serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "submitted", countedByName: "Jordan Cole" }] };
  if (section === "reports" || section === "reconcile") return { report: { start: "2026-12-01", end: "2026-12-07", grossCents: 80000, namedCents: 50000, anonymousCents: 30000, feeCents: 120, refundCents: 0, netCents: 79880, statementNote: "These totals are contributions and processor adjustments. They are not a complete accounting statement." } };
  return { pending: 2, counts: [{ serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "submitted" }] };
}
