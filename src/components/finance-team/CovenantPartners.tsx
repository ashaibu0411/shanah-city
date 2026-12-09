"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCents } from "@/lib/finance-team/money";
import { denverIsoDate, formatFinanceDay } from "@/lib/finance-team/periods";
import { monthLabel } from "@/lib/covenant-partners/logic";
import { FinanceEmailSuggest, FinanceMemberSearch } from "@/components/finance-team/FinanceMemberSearch";
import type { FinanceMemberMatch } from "@/lib/finance-team/member-search";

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
  label?: string;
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
  month: { commitmentCents: number; receivedCents: number; remainingCents: number; fulfillment: string; label?: string };
  allocations: { id: string; amountCents: number; periodKey: string; status: string; source: string }[];
  messages: { id: string; kind: string; status: string; periodKey: string }[];
};

type QueueIntent = { id: string; name: string; methodKey: string; amount: number; fund: string; partnershipId?: string };
type GiftMatch = { id: string; kind: "giving" | "contribution"; amountCents: number; method: string; givenOn: string; reference: string | null; fund: string; inServiceCount: boolean };
type ServiceCountChoice = { id: string; serviceDate: string; serviceKey: string; status: string };
type MessageRow = { id: string; name: string; kind: string; channel: string; status: string; periodKey: string; error: string | null };
type TemplateRow = { key: string; body: string; draftBody: string; approved: boolean };

function monthStart(iso = denverIsoDate()) {
  return `${iso.slice(0, 7)}-01`;
}

function nextMonthStart(iso = denverIsoDate()) {
  const [year, month] = iso.split("-").map(Number);
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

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

export function CovenantPartners({ sample, initialTab = "overview", initialStep = 0, onNav, onOpenPdf }: { sample: boolean; initialTab?: string; initialStep?: number; onNav?: (nav: { label: string; onBack: () => void } | null) => void; onOpenPdf?: (pdf: { title: string; url: string; filename: string }) => void }) {
  const [tab, setTab] = useState(initialTab);
  const [step, setStep] = useState(initialStep);
  const [overview, setOverview] = useState<Overview | null>(sample ? SAMPLE_OVERVIEW : null);
  const [partners, setPartners] = useState<PartnerRow[]>(sample ? SAMPLE_PARTNERS : []);
  const [queueNote, setQueueNote] = useState(sample ? "Ada Mensah reported a Zelle gift. It stays in review until Finance matches it." : "");
  const [message, setMessage] = useState<string | null>(sample ? "Sample preview. Nothing here is a real partnership." : null);
  const [tone, setTone] = useState<"ok" | "error">(sample ? "ok" : "error");
  const [selected, setSelected] = useState<FinanceMemberMatch | null>(sample ? { id: "sample-member", name: "Ada Mensah", firstName: "Ada", lastName: "Mensah", email: "ada@example.com", phone: "3035550100", avatarUrl: null } : null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [amount, setAmount] = useState("250.00");
  const [notes, setNotes] = useState("");
  const [startDate, setStartDate] = useState(() => (sample ? "2026-12-01" : monthStart()));
  const [preferredDay, setPreferredDay] = useState("5");
  const [kind, setKind] = useState("individual");
  const [channel, setChannel] = useState("push");
  const [sms, setSms] = useState(false);
  const [community, setCommunity] = useState(true);
  const [automation, setAutomation] = useState(false);
  const [ready, setReady] = useState(sample);
  const [period, setPeriod] = useState(sample ? "2026-12" : "");
  const [profile, setProfile] = useState<PartnerDetail | null>(null);
  const [enrolledName, setEnrolledName] = useState<string | null>(null);
  const enrollDirty = tab === "enroll" && !enrolledName && (step > 0 || Boolean(selected) || inviteEmail.trim() !== "" || notes.trim() !== "" || amount.trim() !== "250.00");
  useEffect(() => {
    if (!onNav) return;
    if (profile) {
      onNav({ label: "Covenant Partners", onBack: () => setProfile(null) });
      return () => onNav(null);
    }
    if (tab === "enroll" && enrolledName) {
      onNav({ label: "Covenant Partners", onBack: () => { setEnrolledName(null); setTab("partners"); } });
      return () => onNav(null);
    }
    if (tab === "enroll" && step > 0) {
      onNav({ label: "Previous step", onBack: () => setStep((value) => Math.max(0, value - 1)) });
      return () => onNav(null);
    }
    if (tab === "enroll") {
      onNav({
        label: "Covenant Partners",
        onBack: () => {
          if (enrollDirty && !window.confirm("This enrollment has not been saved. Leave without saving?")) return;
          setTab("partners");
          setStep(0);
        },
      });
      return () => onNav(null);
    }
    onNav(null);
    return () => onNav(null);
  }, [onNav, profile, tab, step, enrollDirty, enrolledName]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [intents, setIntents] = useState<QueueIntent[]>([]);
  const [nextAmount, setNextAmount] = useState("250.00");
  const [nextDate, setNextDate] = useState(() => (sample ? "2027-01-01" : nextMonthStart()));
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState("all");
  const [personalNote, setPersonalNote] = useState("");
  const [giftMode, setGiftMode] = useState<"" | "record" | "match">("");
  const [giftAmount, setGiftAmount] = useState("");
  const [giftMethod, setGiftMethod] = useState("zelle");
  const [giftDate, setGiftDate] = useState(() => denverIsoDate());
  const [giftMonth, setGiftMonth] = useState("");
  const [giftReference, setGiftReference] = useState("");
  const [giftStatus, setGiftStatus] = useState("verified");
  const [giftEvidence, setGiftEvidence] = useState("");
  const [giftNotes, setGiftNotes] = useState("");
  const [giftReason, setGiftReason] = useState("");
  const [giftCount, setGiftCount] = useState("");
  const [serviceCounts, setServiceCounts] = useState<ServiceCountChoice[]>([]);
  const [matches, setMatches] = useState<GiftMatch[]>([]);
  const [matchReference, setMatchReference] = useState("");
  const [matchAmount, setMatchAmount] = useState("");
  const [matchMethod, setMatchMethod] = useState("");
  const [matchDate, setMatchDate] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [defaultAmount, setDefaultAmount] = useState("250.00");
  const [quietStart, setQuietStart] = useState("21");
  const [quietEnd, setQuietEnd] = useState("8");
  const [cooldown, setCooldown] = useState("72");
  const [smsApproved, setSmsApproved] = useState(false);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [templateKey, setTemplateKey] = useState("gentle");
  const [draft, setDraft] = useState("");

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
        if (body.settings) {
          setAutomation(Boolean(body.settings.automation));
          setDefaultAmount((Number(body.settings.defaultCents) / 100).toFixed(2));
          setQuietStart(String(body.settings.quietStart));
          setQuietEnd(String(body.settings.quietEnd));
          setCooldown(String(body.settings.cooldownHours));
          setSmsApproved(Boolean(body.settings.smsApproved));
          setFlags({
            monthOpen: Boolean(body.settings.monthOpen),
            appreciation: Boolean(body.settings.appreciation),
            midReminder: Boolean(body.settings.midReminder),
            finalReminder: Boolean(body.settings.finalReminder),
            fulfillment: Boolean(body.settings.fulfillment),
            teamSummary: Boolean(body.settings.teamSummary),
            welcome: Boolean(body.settings.welcome),
            anniversary: Boolean(body.settings.anniversary),
            email: Boolean(body.settings.emailDelivery),
            inbox: Boolean(body.settings.inboxDelivery),
            push: Boolean(body.settings.pushDelivery),
          });
        }
        if (body.templates) {
          setTemplates(body.templates);
          const selectedTemplate = body.templates.find((item: TemplateRow) => item.key === "gentle") ?? body.templates[0];
          if (selectedTemplate) setDraft(selectedTemplate.draftBody || selectedTemplate.body);
        }
        setReady(true);
      })
      .catch((error: Error) => {
        setTone("error");
        setMessage(error.message);
        setReady(true);
      });
  }, [sample, tab, period, reloadKey]);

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
        inviteName: selected?.name ?? inviteEmail,
        inviteEmail: selected?.email ?? inviteEmail,
        invitePhone: selected?.phone ?? null,
        amountCents: Math.round(Number(amount) * 100),
        startDate,
        preferredDay: Number(preferredDay),
        kind,
        preferredChannel: channel,
        smsConsent: sms,
        communityOptIn: community,
        notes,
        pushEnabled: channel !== "none",
        emailEnabled: true,
      }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? "Partnership active. The welcome is saved on their private page." : body.error || "Could not enroll.");
    if (response.ok) {
      setEnrolledName(selected?.name || inviteEmail || "This partner");
      setSelected(null);
      setInviteEmail("");
      setNotes("");
      setAmount("250.00");
      setStep(0);
    }
  }

  async function saveAutomation(event: React.FormEvent) {
    event.preventDefault();
    if (sample) return;
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "settings",
        values: {
          "covenant.automation": automation ? "on" : "off",
          "covenant.defaultCents": String(Math.round(Number(defaultAmount) * 100)),
          "covenant.quietStart": quietStart,
          "covenant.quietEnd": quietEnd,
          "covenant.cooldownHours": cooldown,
          "covenant.smsApproved": smsApproved ? "on" : "off",
          "covenant.monthOpen": flags.monthOpen ? "on" : "off",
          "covenant.appreciation": flags.appreciation ? "on" : "off",
          "covenant.midReminder": flags.midReminder ? "on" : "off",
          "covenant.finalReminder": flags.finalReminder ? "on" : "off",
          "covenant.fulfillment": flags.fulfillment ? "on" : "off",
          "covenant.teamSummary": flags.teamSummary ? "on" : "off",
          "covenant.welcome": flags.welcome ? "on" : "off",
          "covenant.anniversary": flags.anniversary ? "on" : "off",
          "covenant.email": flags.email ? "on" : "off",
          "covenant.inbox": flags.inbox ? "on" : "off",
          "covenant.push": flags.push ? "on" : "off",
        },
      }),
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
            <div className="fin-actions-row">
              <button className="fin-primary" type="button" onClick={() => setTab("enroll")}>{ready && data && data.active === 0 ? "Enroll First Covenant Partner" : "Enroll partner"}</button>
              <button className="fin-secondary" type="button" onClick={() => setTab("partners")}>Partner directory</button>
              <button className="fin-secondary" type="button" onClick={() => setTab("reminders")}>Communications</button>
              <button className="fin-secondary" type="button" onClick={() => setTab("reports")}>Reports</button>
            </div>
            {ready && data && data.active === 0 ? <p className="fin-meta">No Covenant Partners are enrolled. Giving to Covenant Partners on the public page does not create a partnership.</p> : null}
            <p className="fin-meta">Received toward monthly commitments</p>
            <div className="fin-progress" aria-hidden="true"><i style={{ width: `${Math.min(100, data?.fulfillmentPercent ?? 0)}%`, background: "var(--fin-navy)" }} /></div>
            <p className="fin-meta">{ready && data ? `${data.fulfillmentPercent}% of this month's commitments` : "Loading"}</p>
            <p className="fin-meta">Year to date {ready && data ? formatCents(data.actualAnnualCents) : "—"}. A full year at this month's commitments would be {ready && data ? formatCents(data.projectedAnnualCents) : "—"}.</p>
            <p className="fin-meta">{data?.incomeNote}</p>
          </section>
          <div className="fin-scores">
            <Score label="Active partners" value={ready && data ? String(data.active) : "—"} />
            <Score label="Monthly commitment" value={ready && data ? formatCents(data.expectedCents) : "—"} />
            <Score label="Remaining" value={ready && data ? formatCents(data.remainingCents) : "—"} />
            <Score label="Fulfilled" value={ready && data ? String(data.fulfilled) : "—"} />
            <Score label="Partially fulfilled" value={ready && data ? String(data.partial) : "—"} />
            <Score label="Awaiting contribution" value={ready && data ? String(data.pending) : "—"} />
            <Score label="Paused" value={ready && data ? String(data.paused) : "—"} />
            <Score label="Needs a call" value={ready && data ? String(data.followUp) : "—"} />
          </div>
          <section className="fin-panel">
            <h2>Recent months</h2>
            {(data?.trend ?? []).map((item) => <p key={item.periodKey} className="fin-meta">{monthLabel(item.periodKey)} · {formatCents(item.actualCents)}</p>)}
            <h2>Recent partnership gifts</h2>
            {(data?.recent ?? []).map((row) => <p key={row.id} className="fin-meta">{row.name} · {row.source} · {formatCents(row.amountCents)}</p>)}
            {ready && !data?.recent.length ? <p className="fin-meta">No partnership gifts this month.</p> : null}
          </section>
        </>
      ) : null}

      {tab === "enroll" && enrolledName ? (
        <section className="fin-panel">
          <h2>Partnership active</h2>
          <p>{enrolledName} is enrolled. The welcome stays on their private page. Automatic reminders and partnership texts stay off.</p>
          <button className="fin-primary" type="button" onClick={() => { setEnrolledName(null); setTab("partners"); }}>View Covenant Partners</button>
        </section>
      ) : null}
      {tab === "enroll" && !enrolledName ? (
        <form className="fin-panel" onSubmit={enroll}>
          <p className="fin-meta">Step {step + 1} of 4</p>
          {step === 0 ? (
            <>
              <FinanceMemberSearch sample={sample} label="Find a member" selected={selected} onSelect={setSelected} onClear={() => setSelected(null)} />
              {selected ? null : (
                <>
                  <label>Email for someone not in the app yet
                    <input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} autoComplete="off" />
                  </label>
                  <FinanceEmailSuggest sample={sample} email={inviteEmail} onUseMember={setSelected} />
                </>
              )}
              <label>Private note for Finance
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
              </label>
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
              <p>{selected?.name || inviteEmail || "New invite"}</p>
              <p className="fin-meta">{formatCents(Math.round(Number(amount || 0) * 100))} each month from {formatFinanceDay(startDate)}. Preferred day {preferredDay}. {kind}. {channel}.</p>
              <p className="fin-meta">Activating creates the partnership and their private page. It does not create a second tithe entry.</p>
            </>
          ) : null}
          <button className="fin-primary" type="submit">{step < 3 ? "Continue" : "Activate partnership"}</button>
        </form>
      ) : null}

      {tab === "partners" ? (
        <section className="fin-panel">
          {profile ? (
            <>
              <h2>{profile.inviteName}</h2>
              <p className="fin-meta">Started {profile.startDate}. Preferred day {profile.preferredDay}. Anniversary {profile.anniversary}.</p>
              <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(profile.month.receivedCents)}</p>
              <p className="fin-meta">{profile.month.label || profile.month.fulfillment}. {formatCents(profile.month.receivedCents)} of {formatCents(profile.month.commitmentCents)} this month. {formatCents(profile.month.remainingCents)} still open. {formatCents(profile.annualCents)} this year.</p>
              <div className="fin-actions-row">
                <button className="fin-primary" type="button" onClick={() => { setGiftMode("record"); setGiftMonth(period || giftMonth); if (!sample) void fetch("/api/finance/team?view=sheets", { cache: "no-store" }).then((response) => response.json()).then((body) => setServiceCounts(body.counts ?? [])).catch(() => setServiceCounts([])); }}>Record Covenant Contribution</button>
                <button className="fin-secondary" type="button" onClick={() => { setGiftMode("match"); setMatches([]); }}>Match Existing Contribution</button>
              </div>
              {giftMode === "record" ? (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (sample) { setMessage("Sample preview. This does not record a gift."); return; }
                  void partnerAction("record-gift", {
                    amountCents: Math.round(Number(giftAmount) * 100),
                    method: giftMethod,
                    givenOn: giftDate,
                    periodKey: giftMonth || period,
                    reference: giftReference,
                    verificationStatus: giftStatus,
                    evidence: giftEvidence,
                    notes: giftNotes,
                    reason: giftReason,
                    serviceCountId: giftCount || null,
                    idempotencyKey: `covenant-${profile.id}-${giftDate}-${giftAmount}-${giftReference}`,
                  });
                }}>
                  <p className="fin-meta">Partner: {profile.inviteName}. Category: Tithe. Designation: Covenant Partners. One income record is created, then the tithe is applied to this commitment.</p>
                  <label>Contribution amount<input inputMode="decimal" value={giftAmount} onChange={(event) => setGiftAmount(event.target.value)} /></label>
                  <label>Payment method
                    <select value={giftMethod} onChange={(event) => setGiftMethod(event.target.value)}>
                      <option value="cashapp">Cash App</option>
                      <option value="zelle">Zelle</option>
                      <option value="cash">Cash</option>
                      <option value="check">Check</option>
                      <option value="bank">Bank transfer</option>
                      <option value="other">Other approved method</option>
                    </select>
                  </label>
                  <label>Actual payment date<input type="date" value={giftDate} onChange={(event) => setGiftDate(event.target.value)} /></label>
                  <label>Commitment month<input type="month" value={giftMonth || period} onChange={(event) => setGiftMonth(event.target.value)} /></label>
                  <label>Payment reference<input value={giftReference} onChange={(event) => setGiftReference(event.target.value)} /></label>
                  <label>Verification status
                    <select value={giftStatus} onChange={(event) => setGiftStatus(event.target.value)}>
                      <option value="verified">Verified</option>
                      <option value="pending">Awaiting verification</option>
                    </select>
                  </label>
                  <label>Service count
                    <select value={giftCount} onChange={(event) => setGiftCount(event.target.value)}>
                      <option value="">Not part of a service count</option>
                      {serviceCounts.map((count) => <option key={count.id} value={count.id}>{formatFinanceDay(count.serviceDate)} · {count.serviceKey} · {count.status}</option>)}
                    </select>
                  </label>
                  <p className="fin-meta">Cash already included in an approved service count is classified here and does not increase that count. A separate payment is recorded once through the normal contribution workflow.</p>
                  <label>Supporting evidence<textarea value={giftEvidence} onChange={(event) => setGiftEvidence(event.target.value)} rows={2} /></label>
                  <label>Administrative notes<textarea value={giftNotes} onChange={(event) => setGiftNotes(event.target.value)} rows={2} /></label>
                  <label>Reason, required for a past month<textarea value={giftReason} onChange={(event) => setGiftReason(event.target.value)} rows={2} /></label>
                  <button className="fin-primary" type="submit">Save contribution</button>
                </form>
              ) : null}
              {giftMode === "match" ? (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (sample) return;
                  const amountCents = matchAmount ? Math.round(Number(matchAmount) * 100) : "";
                  void fetch(`/api/finance/covenant?view=gifts&id=${encodeURIComponent(profile.id)}&reference=${encodeURIComponent(matchReference)}&method=${encodeURIComponent(matchMethod)}&givenOn=${encodeURIComponent(matchDate)}&amountCents=${amountCents}&fund=tithe`, { cache: "no-store" })
                    .then((response) => response.json())
                    .then((body) => setMatches(body.gifts ?? []));
                }}>
                  <p className="fin-meta">Verified tithe that is not already matched. Matching classifies the existing gift. It does not add church income.</p>
                  <label>Reference<input value={matchReference} onChange={(event) => setMatchReference(event.target.value)} /></label>
                  <label>Amount<input inputMode="decimal" value={matchAmount} onChange={(event) => setMatchAmount(event.target.value)} /></label>
                  <label>Payment method
                    <select value={matchMethod} onChange={(event) => setMatchMethod(event.target.value)}>
                      <option value="">Any</option>
                      <option value="cashapp">Cash App</option>
                      <option value="zelle">Zelle</option>
                      <option value="cash">Cash</option>
                      <option value="check">Check</option>
                      <option value="bank">Bank transfer</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label>Payment date<input type="date" value={matchDate} onChange={(event) => setMatchDate(event.target.value)} /></label>
                  <label>Commitment month<input type="month" value={giftMonth || period} onChange={(event) => setGiftMonth(event.target.value)} /></label>
                  <label>Reason, required for a past month<textarea value={giftReason} onChange={(event) => setGiftReason(event.target.value)} rows={2} /></label>
                  <button className="fin-secondary" type="submit">Search contributions</button>
                  {matches.map((row) => (
                    <button type="button" key={`${row.kind}-${row.id}`} className="fin-row" onClick={() => void partnerAction("match-gift", { givingRecordId: row.kind === "giving" ? row.id : null, contributionId: row.kind === "contribution" ? row.id : null, periodKey: giftMonth || period, reason: giftReason })}>
                      <span><strong>{formatCents(row.amountCents)}</strong><br /><span className="fin-meta">{row.method} · {formatFinanceDay(row.givenOn)} · {row.reference || "No reference"}{row.inServiceCount ? " · Already in a service count" : ""}</span></span>
                      <span>Match</span>
                    </button>
                  ))}
                </form>
              ) : null}
              {profile.reversalReview ? <p className="fin-meta">A refund reduced a gift. Review this partnership before another reminder goes out.</p> : null}
              <h2>Gifts this partnership</h2>
              {profile.allocations.length ? profile.allocations.map((row) => (
                <div key={row.id}>
                  <p className="fin-meta">{monthLabel(row.periodKey)} · {row.source} · {formatCents(row.amountCents)} · {row.status}</p>
                  {row.status !== "void" ? <button className="fin-secondary" type="button" onClick={() => void partnerAction("correct-allocation", { allocationId: row.id, correction: "void", reason: correctionReason })}>Remove from partnership</button> : null}
                </div>
              )) : <p className="fin-meta">No gifts are linked yet.</p>}
              <label>Correction reason
                <input value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} placeholder="Required before a correction" />
              </label>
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
              <label>Personal note
                <textarea value={personalNote} onChange={(event) => setPersonalNote(event.target.value)} rows={4} />
              </label>
              <button className="fin-secondary" type="button" onClick={() => void partnerAction("note", { note: personalNote })}>Send this note</button>
              <button className="fin-secondary" type="button" onClick={() => { if (sample || window.confirm("End this partnership? Past gifts stay in the books.")) void partnerAction("status", { status: "ended" }); }}>End partnership</button>
            </>
          ) : (
            <>
              <h2>Partners</h2>
              <label>Show
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="all">All partnerships</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="ended">Ended</option>
                  <option value="followup">Needs a call</option>
                </select>
              </label>
              {partners.filter((row) => statusFilter === "all" || (statusFilter === "followup" ? row.followUp : row.status === statusFilter)).length ? partners.filter((row) => statusFilter === "all" || (statusFilter === "followup" ? row.followUp : row.status === statusFilter)).map((row) => (
                <button type="button" key={row.id} className="fin-row" onClick={() => void openPartner(row.id)}>
                  <span>
                    <strong>{row.name}</strong>
                    <br />
                    <span className="fin-meta">{row.label || row.fulfillment}. {formatCents(row.receivedCents)} of {formatCents(row.commitmentCents)}. {formatCents(row.remainingCents)} still open.</span>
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
          <p className="fin-meta">Reported Cash App and Zelle payments stay awaiting verification until Finance matches them to money actually received. They do not count toward a commitment before that.</p>
          <p>{queueNote || (ready ? "No reported payments are waiting." : "Loading the review queue.")}</p>
          {intents.map((intent) => (
            <div key={intent.id}>
              <p className="fin-meta">{intent.name} reported {intent.methodKey} for {intent.fund}. {formatCents(Math.round(intent.amount * 100))} is awaiting verification.</p>
              {intent.partnershipId && ["tithe", "tithes", "covenant"].includes(intent.fund) ? (
                <button className="fin-secondary" type="button" onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "record-gift", partnershipId: intent.partnershipId, amountCents: Math.round(intent.amount * 100), method: intent.methodKey, givenOn: denverIsoDate(), periodKey: period || denverIsoDate().slice(0, 7), offPlatformIntentId: intent.id, verificationStatus: "verified", idempotencyKey: `covenant-intent-${intent.id}` }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? (body.counted ? "Verified and applied to the commitment." : "Recorded and awaiting verification.") : body.error || "Could not record this payment."); if (response.ok) setReloadKey((value) => value + 1); })}>Verify and record once</button>
              ) : <p className="fin-meta">This reported fund is not tithe, so it is not applied to the Covenant commitment.</p>}
            </div>
          ))}
        </section>
      ) : null}

      {tab === "reminders" ? (
        <section className="fin-panel">
          <h2>Reminders</h2>
          <p className="fin-meta">Encouragement is ready for 8:00 AM Denver on the 1st. A mid-month reminder is ready on the 15th, and a final reminder on the 25th. The private Finance summary is ready at 9:00 AM Denver on the 1st for the month that just ended. Nothing is sent until each switch is turned on. A fulfilled month cancels the remaining reminders. A missed month is not carried forward.</p>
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
            <a className="fin-secondary" href={`/api/finance/covenant?format=csv${period ? `&period=${encodeURIComponent(period)}` : ""}`}>Download CSV</a>
            {sample || !onOpenPdf ? null : (
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({
                title: "Covenant Partners report",
                url: `/api/finance/covenant?format=pdf${period ? `&period=${encodeURIComponent(period)}` : ""}`,
                filename: `covenant-${period || "report"}.pdf`,
              })}>View PDF</button>
            )}
          </div>
        </section>
      ) : null}

      {tab === "settings" ? (
        <form className="fin-panel" onSubmit={saveAutomation}>
          <h2>Settings</h2>
          <p className="fin-meta">New partnerships default to $250 unless you change it here. Automatic reminders stay off until you turn them on. Texts stay off until SMS is approved and the partner has consented.</p>
          <label>Default monthly commitment
            <input inputMode="decimal" value={defaultAmount} onChange={(event) => setDefaultAmount(event.target.value)} />
          </label>
          <label>Quiet hours begin
            <input inputMode="numeric" value={quietStart} onChange={(event) => setQuietStart(event.target.value)} />
          </label>
          <label>Quiet hours end
            <input inputMode="numeric" value={quietEnd} onChange={(event) => setQuietEnd(event.target.value)} />
          </label>
          <label>Hours between reminders
            <input inputMode="numeric" value={cooldown} onChange={(event) => setCooldown(event.target.value)} />
          </label>
          <label className="fin-check"><input type="checkbox" checked={smsApproved} onChange={(event) => setSmsApproved(event.target.checked)} /> Allow partnership texts</label>
          <label className="fin-check"><input type="checkbox" checked={automation} onChange={(event) => setAutomation(event.target.checked)} /> Master switch for partner messages</label>
          {([
            ["monthOpen", "New month encouragement"],
            ["appreciation", "Contribution appreciation"],
            ["midReminder", "Mid-month reminder"],
            ["finalReminder", "Final monthly reminder"],
            ["fulfillment", "Monthly fulfillment appreciation"],
            ["teamSummary", "Monthly Finance Team summary"],
            ["welcome", "Welcome and pause or resume notes"],
            ["anniversary", "Anniversary appreciation"],
            ["email", "Email delivery"],
            ["inbox", "In-app delivery"],
            ["push", "Device push delivery"],
          ] as const).map(([key, label]) => (
            <label key={key} className="fin-check"><input type="checkbox" checked={Boolean(flags[key])} onChange={(event) => setFlags((current) => ({ ...current, [key]: event.target.checked }))} /> {label}</label>
          ))}
          <button className="fin-primary" type="submit" disabled={sample}>Save settings</button>
          <h2>Message templates</h2>
          <label>Template
            <select value={templateKey} onChange={(event) => {
              const key = event.target.value;
              setTemplateKey(key);
              const row = templates.find((item) => item.key === key);
              setDraft(row?.draftBody || row?.body || "");
            }}>
              {["welcome", "month_open", "gentle", "month_end", "partial", "fulfilled", "anniversary", "paused", "resumed", "quarterly", "annual"].map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
          <label>Message
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={8} />
          </label>
          <p className="fin-meta">Use [First Name], [Full Name], [Month], [Commitment], [Contributed], [Remaining], [Contribution], [Link], [Church], and [Signature]. Approving a template is what gets sent. A draft is not sent. Push previews never include dollar amounts.</p>
          <button className="fin-secondary" type="button" disabled={sample} onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "template", key: templateKey, draftBody: draft, approve: false }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? "Draft saved." : body.error || "Could not save the draft."); })}>Save draft</button>
          <button className="fin-secondary" type="button" disabled={sample} onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "template", key: templateKey, draftBody: draft, approve: true }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? "Template approved." : body.error || "Could not approve the template."); })}>Approve template</button>
          <button className="fin-secondary" type="button" disabled={sample} onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "family" }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? "The private Covenant Partners family is ready." : body.error || "Could not prepare the family."); })}>Prepare the family group</button>
        </form>
      ) : null}

      <p className="fin-meta"><Link href="/covenant">Partner view</Link> · <Link href="/groups/group-covenant-partners">Covenant Partners family</Link></p>
    </div>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return <article className="fin-panel fin-score"><span className="fin-meta">{label}</span><strong>{value}</strong></article>;
}
