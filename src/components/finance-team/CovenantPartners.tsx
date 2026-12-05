"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCents } from "@/lib/finance-team/money";

const TABS = [
  ["overview", "Overview"],
  ["partners", "Partners"],
  ["enroll", "Enroll"],
  ["queue", "Contributions"],
  ["reminders", "Reminders"],
  ["reports", "Reports"],
  ["settings", "Settings"],
] as const;

type PartnerRow = {
  id: string;
  name: string;
  status: string;
  commitmentCents: number;
  receivedCents: number;
  remainingCents: number;
  fulfillment: string;
  followUp?: boolean;
};

type PartnerDetail = {
  id: string;
  inviteName: string;
  status: string;
  startDate: string;
  preferredDay: number;
  notes: string | null;
  followUp: boolean;
  remindersPaused: boolean;
  reversalReview: boolean;
  anniversary: string;
  annualCents: number;
  month: { commitmentCents: number; receivedCents: number; remainingCents: number; fulfillment: string };
  allocations: { id: string; amountCents: number; periodKey: string; status: string; source: string }[];
  messages: { id: string; kind: string; status: string; periodKey: string }[];
};

type QueueIntent = { id: string; name: string; methodKey: string; amount: number; fund: string };
type MessageRow = { id: string; name: string; kind: string; channel: string; status: string; periodKey: string; error: string | null };

type Overview = {
  label: string;
  active: number;
  expectedCents: number;
  actualCents: number;
  remainingCents: number;
  fulfillmentPercent: number;
  fulfilled: number;
  partial: number;
  pending: number;
  paused: number;
  followUp: number;
  projectedAnnualCents: number;
  actualAnnualCents: number;
  incomeNote: string;
  recent: { id: string; name: string; amountCents: number; source: string }[];
  trend: { periodKey: string; actualCents: number }[];
};

const SAMPLE_OVERVIEW: Overview = {
  label: "December 2026",
  active: 4,
  expectedCents: 100000,
  actualCents: 65000,
  remainingCents: 35000,
  fulfillmentPercent: 65,
  fulfilled: 1,
  partial: 1,
  pending: 2,
  paused: 1,
  followUp: 1,
  projectedAnnualCents: 1200000,
  actualAnnualCents: 65000,
  incomeNote: "Sample preview. Partnership totals classify tithe. They are not additional income.",
  recent: [
    { id: "s1", name: "Ada Mensah", amountCents: 15000, source: "cash" },
    { id: "s2", name: "Ada Mensah", amountCents: 10000, source: "zelle" },
  ],
  trend: [
    { periodKey: "2026-07", actualCents: 40000 },
    { periodKey: "2026-08", actualCents: 50000 },
    { periodKey: "2026-09", actualCents: 45000 },
    { periodKey: "2026-10", actualCents: 55000 },
    { periodKey: "2026-11", actualCents: 50000 },
    { periodKey: "2026-12", actualCents: 65000 },
  ],
};

const SAMPLE_PARTNERS: PartnerRow[] = [
  { id: "ada", name: "Ada Mensah", status: "active", commitmentCents: 25000, receivedCents: 25000, remainingCents: 0, fulfillment: "fulfilled" },
];

export function CovenantPartners({ sample, initialTab = "overview", initialStep = 0 }: { sample: boolean; initialTab?: string; initialStep?: number }) {
  const [tab, setTab] = useState(initialTab);
  const [step, setStep] = useState(initialStep);
  const [overview, setOverview] = useState<Overview | null>(sample ? SAMPLE_OVERVIEW : null);
  const [partners, setPartners] = useState<PartnerRow[]>(sample ? SAMPLE_PARTNERS : []);
  const [queueNote, setQueueNote] = useState(sample ? "Ada Mensah reported a Zelle gift. It stays in review until Finance matches it." : "");
  const [message, setMessage] = useState<string | null>(sample ? "Sample preview. Nothing here is a real partnership." : null);
  const [tone, setTone] = useState<"ok" | "error">(sample ? "ok" : "error");
  const [query, setQuery] = useState(sample ? "Ada" : "");
  const [members, setMembers] = useState<{ id: string; name: string; email: string }[]>(sample ? [{ id: "sample-member", name: "Ada Mensah", email: "ada@example.com" }] : []);
  const [selected, setSelected] = useState<{ id: string; name: string; email: string } | null>(sample ? { id: "sample-member", name: "Ada Mensah", email: "ada@example.com" } : null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [amount, setAmount] = useState("250.00");
  const [startDate, setStartDate] = useState("2026-12-01");
  const [preferredDay, setPreferredDay] = useState("5");
  const [kind, setKind] = useState("individual");
  const [channel, setChannel] = useState("push");
  const [sms, setSms] = useState(false);
  const [community, setCommunity] = useState(true);
  const [automation, setAutomation] = useState(false);
  const [ready, setReady] = useState(sample);
  const [period, setPeriod] = useState(sample ? "2026-12" : "");
  const [profile, setProfile] = useState<PartnerDetail | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [intents, setIntents] = useState<QueueIntent[]>([]);
  const [nextAmount, setNextAmount] = useState("250.00");
  const [nextDate, setNextDate] = useState("2027-01-01");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (sample || tab === "enroll") return;
    const view = tab === "reports" ? "report" : tab === "reminders" ? "messages" : tab === "queue" ? "queue" : tab === "settings" ? "settings" : tab === "partners" ? "partners" : "overview";
    const periodQuery = period ? `&period=${encodeURIComponent(period)}` : "";
    void fetch(`/api/finance/covenant?view=${view}${periodQuery}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load Covenant Partners.");
        if (body.overview) setOverview(body.overview);
        if (body.report?.overview) setOverview(body.report.overview);
        if (!period && (body.overview?.periodKey || body.report?.overview?.periodKey)) setPeriod(body.overview?.periodKey || body.report.overview.periodKey);
        if (body.partners) setPartners(body.partners);
        if (body.report?.partners) setPartners(body.report.partners);
        if (body.intents) {
          setIntents(body.intents);
          setQueueNote(body.intents.length ? `${body.intents.length} reported payments are waiting for a match.` : "No reported Zelle or Cash App payments are waiting.");
        }
        if (body.messages) setMessages(body.messages);
        if (body.settings) setAutomation(Boolean(body.settings.automation));
        setReady(true);
      })
      .catch((error: Error) => {
        setTone("error");
        setMessage(error.message);
        setReady(true);
      });
  }, [sample, tab, period, reloadKey]);

  useEffect(() => {
    if (sample || query.trim().length < 2) return;
    const handle = setTimeout(() => {
      void fetch(`/api/finance/team?view=members&q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((body) => setMembers(body.members ?? []));
    }, 200);
    return () => clearTimeout(handle);
  }, [query, sample]);

  async function enroll(event: React.FormEvent) {
    event.preventDefault();
    if (sample) {
      setStep(Math.min(3, step + 1));
      return;
    }
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "enroll",
        userId: selected?.id ?? null,
        inviteName: selected?.name ?? query,
        inviteEmail: selected?.email ?? inviteEmail,
        amountCents: Math.round(Number(amount) * 100),
        startDate,
        preferredDay: Number(preferredDay),
        kind,
        preferredChannel: channel,
        smsConsent: sms,
        communityOptIn: community,
        pushEnabled: channel !== "none",
        emailEnabled: true,
      }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? "Partnership active. The welcome is saved on their private page." : body.error || "Could not enroll.");
    if (response.ok) setStep(0);
  }

  async function saveAutomation(event: React.FormEvent) {
    event.preventDefault();
    if (sample) return;
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "settings", values: { "covenant.automation": automation ? "on" : "off" } }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? (automation ? "Automatic reminders are on." : "Automatic reminders are off.") : body.error || "Could not save settings.");
  }

  async function openPartner(id: string) {
    if (sample) {
      setProfile({
        id,
        inviteName: "Ada Mensah",
        status: "active",
        startDate: "2026-01-01",
        preferredDay: 5,
        notes: null,
        followUp: false,
        remindersPaused: false,
        reversalReview: false,
        anniversary: "January 2026",
        annualCents: 25000,
        month: { commitmentCents: 25000, receivedCents: 25000, remainingCents: 0, fulfillment: "fulfilled" },
        allocations: [
          { id: "s1", amountCents: 10000, periodKey: "2026-12", status: "applied", source: "cash" },
          { id: "s2", amountCents: 15000, periodKey: "2026-12", status: "applied", source: "zelle" },
        ],
        messages: [],
      });
      return;
    }
    const response = await fetch(`/api/finance/covenant?view=partner&id=${encodeURIComponent(id)}${period ? `&period=${encodeURIComponent(period)}` : ""}`, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setTone("error");
      setMessage(body.error || "Could not open this partnership.");
      return;
    }
    setProfile(body.partner);
  }

  async function partnerAction(action: string, extra: Record<string, unknown> = {}) {
    if (!profile) return;
    if (sample) {
      setTone("ok");
      setMessage("Sample preview. This does not change a real partnership.");
      return;
    }
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, partnershipId: profile.id, ...extra }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? "Partnership updated." : body.error || "Could not update this partnership.");
    if (response.ok) {
      setReloadKey((value) => value + 1);
      await openPartner(profile.id);
    }
  }

  const data = overview;

  return (
    <div className="fin-page">
      {message ? <p className={`fin-status${tone === "ok" ? " ok" : ""}`} role="status">{message}</p> : null}
      <nav className="fin-covenant-nav" aria-label="Covenant Partners">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" className={tab === key ? "is-current" : ""} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>

      {tab === "overview" ? (
        <>
          <section className="fin-panel">
            <label>Month
              <input type="month" value={period} onChange={(event) => setPeriod(event.target.value)} />
            </label>
            <p className="fin-kicker">{ready ? data?.label ?? "This month" : "Loading this month"}</p>
            <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{ready && data ? formatCents(data.actualCents) : "—"}</p>
            <p className="fin-meta">Received toward monthly commitments</p>
            <div className="fin-progress" aria-hidden="true"><i style={{ width: `${Math.min(100, data?.fulfillmentPercent ?? 0)}%`, background: "var(--fin-navy)" }} /></div>
            <p className="fin-meta">{ready && data ? `${data.fulfillmentPercent}% of this month's commitments` : "Loading"}</p>
            <p className="fin-meta">Year to date {ready && data ? formatCents(data.actualAnnualCents) : "—"}. A full year at this month's commitments would be {ready && data ? formatCents(data.projectedAnnualCents) : "—"}.</p>
            <p className="fin-meta">{data?.incomeNote}</p>
          </section>
          <div className="fin-scores">
            <Score label="Active partners" value={ready && data ? String(data.active) : "—"} />
            <Score label="Expected" value={ready && data ? formatCents(data.expectedCents) : "—"} />
            <Score label="Still open" value={ready && data ? formatCents(data.remainingCents) : "—"} />
            <Score label="Fulfilled" value={ready && data ? String(data.fulfilled) : "—"} />
            <Score label="Partial" value={ready && data ? String(data.partial) : "—"} />
            <Score label="Nothing yet" value={ready && data ? String(data.pending) : "—"} />
            <Score label="Paused" value={ready && data ? String(data.paused) : "—"} />
            <Score label="Needs a call" value={ready && data ? String(data.followUp) : "—"} />
          </div>
          <section className="fin-panel">
            <h2>Recent months</h2>
            {(data?.trend ?? []).map((item) => <p key={item.periodKey} className="fin-meta">{item.periodKey} · {formatCents(item.actualCents)}</p>)}
            <h2>Recent partnership gifts</h2>
            {(data?.recent ?? []).map((row) => <p key={row.id} className="fin-meta">{row.name} · {row.source} · {formatCents(row.amountCents)}</p>)}
            {ready && !data?.recent.length ? <p className="fin-meta">No partnership gifts this month.</p> : null}
          </section>
        </>
      ) : null}

      {tab === "enroll" ? (
        <form className="fin-panel" onSubmit={enroll}>
          <p className="fin-meta">Step {step + 1} of 4</p>
          {step === 0 ? (
            <>
              <label>Find a member
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, or phone" autoComplete="off" />
              </label>
              <div className="fin-list">
                {members.map((member) => (
                  <button type="button" key={member.id} className="fin-row" onClick={() => { setSelected(member); setQuery(member.name); }}>
                    <span><strong>{member.name}</strong><br /><span className="fin-meta">{member.email}</span></span>
                    <span>{selected?.id === member.id ? "Selected" : ""}</span>
                  </button>
                ))}
              </div>
              {selected ? <p className="fin-meta">{selected.name} is filled from the member record. {selected.email}</p> : (
                <label>Email for someone not in the app yet
                  <input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
                </label>
              )}
            </>
          ) : null}
          {step === 1 ? (
            <>
              <label>Monthly commitment
                <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
              </label>
              <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(Math.round(Number(amount || 0) * 100))}</p>
              <label>Start date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
              <label>Preferred day of the month
                <input inputMode="numeric" value={preferredDay} onChange={(event) => setPreferredDay(event.target.value)} />
              </label>
              <label>Partnership
                <select value={kind} onChange={(event) => setKind(event.target.value)}>
                  <option value="individual">Individual</option>
                  <option value="household">Household</option>
                </select>
              </label>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <label>Preferred channel
                <select value={channel} onChange={(event) => setChannel(event.target.value)}>
                  <option value="push">App notification</option>
                  <option value="email">Email</option>
                  <option value="sms">Text, only with consent</option>
                  <option value="none">No reminders</option>
                </select>
              </label>
              <label className="fin-check"><input type="checkbox" checked={sms} onChange={(event) => setSms(event.target.checked)} /> They agree to receive partnership texts</label>
              <label className="fin-check"><input type="checkbox" checked={community} onChange={(event) => setCommunity(event.target.checked)} /> Invite them to the private Covenant Partners family</label>
              <p className="fin-meta">Texts stay off until SMS is approved and they have consent. Monthly reminders stay off until automation is turned on.</p>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <h2>Review</h2>
              <p>{selected?.name || query || "New invite"}</p>
              <p className="fin-meta">{formatCents(Math.round(Number(amount || 0) * 100))} each month from {startDate}. Preferred day {preferredDay}. {kind}. {channel}.</p>
              <p className="fin-meta">Activating creates the partnership and their private page. It does not create a second tithe entry.</p>
            </>
          ) : null}
          <button className="fin-primary" type="submit">{step < 3 ? "Continue" : "Activate partnership"}</button>
          {step > 0 ? <button className="fin-secondary" type="button" onClick={() => setStep(step - 1)}>Back</button> : null}
        </form>
      ) : null}

      {tab === "partners" ? (
        <section className="fin-panel">
          {profile ? (
            <>
              <button className="fin-secondary" type="button" onClick={() => setProfile(null)}>All partners</button>
              <h2>{profile.inviteName}</h2>
              <p className="fin-meta">Started {profile.startDate}. Preferred day {profile.preferredDay}. Anniversary {profile.anniversary}.</p>
              <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(profile.month.receivedCents)}</p>
              <p className="fin-meta">{profile.month.fulfillment}. {formatCents(profile.month.receivedCents)} of {formatCents(profile.month.commitmentCents)} this month. {formatCents(profile.month.remainingCents)} still open. {formatCents(profile.annualCents)} this year.</p>
              {profile.reversalReview ? <p className="fin-meta">A refund reduced a gift. Review this partnership before another reminder goes out.</p> : null}
              <h2>Gifts this partnership</h2>
              {profile.allocations.length ? profile.allocations.map((row) => (
                <p key={row.id} className="fin-meta">{row.periodKey} {row.source} {formatCents(row.amountCents)} {row.status}</p>
              )) : <p className="fin-meta">No gifts are linked yet.</p>}
              {profile.notes ? <p className="fin-meta">{profile.notes}</p> : null}
              <button className="fin-secondary" type="button" onClick={() => void partnerAction("status", { status: profile.status === "active" ? "paused" : "active" })}>{profile.status === "active" ? "Pause" : "Reactivate"}</button>
              <button className="fin-secondary" type="button" onClick={() => void partnerAction("update", { followUp: !profile.followUp })}>{profile.followUp ? "Clear follow-up" : "Needs a call"}</button>
              <button className="fin-secondary" type="button" onClick={() => void partnerAction("update", { remindersPaused: !profile.remindersPaused })}>{profile.remindersPaused ? "Resume reminders" : "Pause reminders"}</button>
              <button className="fin-secondary" type="button" onClick={() => void partnerAction("match")}>Match verified tithe</button>
              <label>New monthly commitment
                <input inputMode="decimal" value={nextAmount} onChange={(event) => setNextAmount(event.target.value)} />
              </label>
              <label>Effective date
                <input type="date" value={nextDate} onChange={(event) => setNextDate(event.target.value)} />
              </label>
              <button className="fin-primary" type="button" onClick={() => void partnerAction("commitment", { amountCents: Math.round(Number(nextAmount) * 100), effectiveOn: nextDate })}>Save future commitment</button>
              <button className="fin-secondary" type="button" onClick={() => { if (sample || window.confirm("End this partnership? Past gifts stay in the books.")) void partnerAction("status", { status: "ended" }); }}>End partnership</button>
            </>
          ) : (
            <>
              <h2>Partners</h2>
              {partners.length ? partners.map((row) => (
                <button type="button" key={row.id} className="fin-row" onClick={() => void openPartner(row.id)}>
                  <span>
                    <strong>{row.name}</strong>
                    <br />
                    <span className="fin-meta">{row.fulfillment}. {formatCents(row.receivedCents)} of {formatCents(row.commitmentCents)}. {formatCents(row.remainingCents)} still open.</span>
                  </span>
                  <span>Open</span>
                </button>
              )) : <p className="fin-meta">{ready ? "No partnerships yet." : "Loading partners."}</p>}
            </>
          )}
        </section>
      ) : null}

      {tab === "queue" ? (
        <section className="fin-panel">
          <h2>Contributions</h2>
          <p className="fin-meta">Verified tithe linked to a partner is applied to that month. A gift is never added to church income a second time. Zelle and Cash App stay here until Finance matches the report.</p>
          <p>{queueNote || (ready ? "No reported payments are waiting." : "Loading the review queue.")}</p>
          {intents.map((intent) => (
            <p key={intent.id} className="fin-meta">{intent.name} reported {intent.methodKey} for {intent.fund}. {formatCents(Math.round(intent.amount * 100))} stays unmatched until the deposit is verified.</p>
          ))}
        </section>
      ) : null}

      {tab === "reminders" ? (
        <section className="fin-panel">
          <h2>Reminders</h2>
          <p className="fin-meta">The default Denver schedule is the 1st, the 10th, the 20th, and the 27th. A preferred giving date adds one reminder on that day. Fulfillment cancels the rest of the month. A refund flags the partnership for review instead of sending another reminder.</p>
          <button className="fin-primary" type="button" disabled={sample} onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test", kind: "gentle" }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? "Test message sent to you in the app." : body.error || "Could not send."); })}>Send a test to me</button>
          {messages.length ? messages.map((row) => (
            <p key={row.id} className="fin-meta">{row.name}. {row.kind}. {row.channel}. {row.status}{row.error ? `. ${row.error}` : ""}.</p>
          )) : <p className="fin-meta">{sample ? "No messages in this sample." : ready ? "No partnership messages yet." : "Loading messages."}</p>}
        </section>
      ) : null}

      {tab === "reports" ? (
        <section className="fin-panel">
          <h2>{data?.label ?? "This month"}</h2>
          <p className="fin-meta">Expected is the promise. Received is verified tithe. The pace for a year is not money already given.</p>
          <p>Received {data ? formatCents(data.actualCents) : "—"}</p>
          <p className="fin-meta">Expected {data ? formatCents(data.expectedCents) : "—"} · Year pace {data ? formatCents(data.projectedAnnualCents) : "—"} · Year received {data ? formatCents(data.actualAnnualCents) : "—"}</p>
          <div className="fin-actions-row">
            <a className="fin-secondary" href="/api/finance/covenant?format=csv">Download CSV</a>
            <a className="fin-secondary" href="/api/finance/covenant?format=pdf">Download PDF</a>
          </div>
        </section>
      ) : null}

      {tab === "settings" ? (
        <form className="fin-panel" onSubmit={saveAutomation}>
          <h2>Settings</h2>
          <p className="fin-meta">New partnerships default to $250. Quiet hours are 9pm to 8am Denver time. Pastor-signed templates send only after approval.</p>
          <label className="fin-check"><input type="checkbox" checked={automation} onChange={(event) => setAutomation(event.target.checked)} /> Send automatic reminders</label>
          <button className="fin-primary" type="submit" disabled={sample}>Save</button>
        </form>
      ) : null}

      <p className="fin-meta"><Link href="/covenant">Partner view</Link> · <Link href="/groups/group-covenant-partners">Covenant Partners family</Link></p>
    </div>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return <article className="fin-panel fin-score"><span className="fin-meta">{label}</span><strong>{value}</strong></article>;
}
