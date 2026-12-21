"use client";

import { useEffect, useState } from "react";
import { FinanceNavHeader } from "@/components/finance-team/FinanceNavHeader";
import { formatCents } from "@/lib/finance-team/money";
import type { GroupProgress } from "@/lib/covenant-partners/group-progress";
import { monthLabel } from "@/lib/covenant-partners/logic";
import "@/components/finance-team/finance-workspace.css";

type Partnership = {
  name: string;
  fullName: string;
  status: string;
  startDate: string;
  preferredDay: number;
  month: { commitmentCents: number; receivedCents: number; remainingCents: number; fulfillment: string; label?: string };
  groupProgress?: GroupProgress | null;
  annualCents: number;
  recurringStatus: string;
  communityOptIn: boolean;
  groupId: string | null;
  messages: { id: string; kind: string; body: string }[];
  history: { id: string; periodKey: string; amountCents: number; source: string }[];
  remindersPaused: boolean;
  preferredChannel: string;
};

const SAMPLE: Partnership = {
  name: "Ada",
  fullName: "Ada Mensah",
  status: "active",
  startDate: "2024-12-01",
  preferredDay: 5,
  month: { commitmentCents: 25000, receivedCents: 25000, remainingCents: 0, fulfillment: "fulfilled" },
  groupProgress: { periodKey: "2026-12", asOf: "2026-12-20", targetCents: 1250000, receivedCents: 1000000, remainingCents: 250000, progressPercent: 80 },
  annualCents: 25000,
  recurringStatus: "none",
  communityOptIn: true,
  groupId: "group-covenant-partners",
  messages: [{ id: "m1", kind: "fulfilled", body: "Thank you for fulfilling your Covenant Partnership commitment for December 2026." }],
  history: [
    { id: "h1", periodKey: "2026-12", amountCents: 10000, source: "zelle" },
    { id: "h2", periodKey: "2026-12", amountCents: 15000, source: "cash" },
  ],
  remindersPaused: false,
  preferredChannel: "push",
};

export function CovenantUnavailable() {
  return (
    <div className="finance-shell" style={{ display: "block", height: "auto", overflow: "visible", maxWidth: 760, marginInline: "auto" }}>
      <FinanceNavHeader href="/give" label="Giving" />
      <header className="fin-page-title">
        <p className="fin-kicker">My Covenant Partnership</p>
        <h1>For enrolled partners</h1>
        <p>The Finance Team enrolls Covenant Partners. Individual partnership details are private.</p>
      </header>
    </div>
  );
}

export function CovenantMember({ sample }: { sample: boolean }) {
  const [partnership, setPartnership] = useState<Partnership | null>(sample ? SAMPLE : null);
  const [message, setMessage] = useState<string | null>(sample ? "Sample preview for one partner. Other partners are not shown." : null);
  const [tone, setTone] = useState<"ok" | "error">("ok");

  useEffect(() => {
    if (sample) return;
    void fetch("/api/me/covenant", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Sign in to see your partnership.");
        setPartnership(body.partnership);
      })
      .catch((error: Error) => {
        setTone("error");
        setMessage(error.message);
      });
  }, [sample]);

  async function post(action: string, extra: Record<string, unknown> = {}) {
    if (sample) return;
    const response = await fetch("/api/me/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? "Saved." : body.error || "Could not save.");
    if (body.partnership) setPartnership(body.partnership);
  }

  const month = partnership?.month;
  const group = partnership?.groupProgress;
  const percent = month && month.commitmentCents > 0 ? Math.min(100, Math.round((month.receivedCents / month.commitmentCents) * 100)) : 0;

  return (
    <div className="finance-shell" style={{ display: "block", height: "auto", overflow: "visible", maxWidth: 760, marginInline: "auto" }}>
      {message ? <p className={`fin-status${tone === "ok" ? " ok" : ""}`} role="status">{message}</p> : null}
      <FinanceNavHeader href="/give" label="Giving" />
      <header className="fin-page-title">
        <p className="fin-kicker">My Covenant Partnership</p>
        <h1>{partnership ? `Hello, ${partnership.name}` : "Your partnership"}</h1>
        <p>{partnership ? `Partner since ${partnership.startDate}` : "Only your own partnership is shown here."}</p>
      </header>
      {partnership && (partnership.status === "active" || partnership.status === "paused") ? (
        <section className="fin-panel" aria-label="Collective progress">
          <h2>Together for Expansion</h2>
          {group ? (
            <>
              <p className="fin-meta">{monthLabel(group.periodKey)} · Group progress</p>
              <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(group.receivedCents)}</p>
              <p className="fin-meta">Verified contributions toward {formatCents(group.targetCents)}</p>
              <div className="fin-progress" role="progressbar" aria-label="Group monthly target" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, group.progressPercent)}><i style={{ width: `${Math.min(100, group.progressPercent)}%`, background: "var(--fin-navy)" }} /></div>
              <p><strong>{group.progressPercent}% achieved</strong> · {group.remainingCents === 0 ? "Group target reached" : `${formatCents(group.remainingCents)} remaining`}</p>
              <p className="fin-meta">Daily snapshot · {new Date(group.asOf + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" })}</p>
            </>
          ) : <p className="fin-meta">Collective progress will appear when enough partners have contributed and the daily snapshot is ready.</p>}
          <p className="fin-meta">Only combined totals are shared. Individual amounts and fulfillment are private.</p>
        </section>
      ) : null}
      <section className="fin-panel">
        <h2>My partnership · Private</h2>
        <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{month ? formatCents(month.receivedCents) : "—"}</p>
        <p className="fin-meta">{month ? `${formatCents(month.commitmentCents)} this month · ${formatCents(month.receivedCents)} contributed · ${formatCents(month.remainingCents)} remaining · ${month.label || month.fulfillment}` : "Loading"}</p>
        <div className="fin-progress" aria-hidden="true"><i style={{ width: `${percent}%`, background: "var(--fin-navy)" }} /></div>
        <p className="fin-meta">This year {partnership ? formatCents(partnership.annualCents) : "—"} · Preferred day {partnership?.preferredDay ?? "—"} · Recurring giving {partnership?.recurringStatus ?? "none"}</p>
      </section>
      <section className="fin-panel">
        <h2>This month</h2>
        {(partnership?.history ?? []).map((row) => <p key={row.id} className="fin-meta">{row.periodKey} · {row.source} · {formatCents(row.amountCents)}</p>)}
        <div className="fin-actions-row">
          <a className="fin-primary" href={month && month.remainingCents > 0 ? `/give?category=covenant&amount=${(month.remainingCents / 100).toFixed(2)}` : "/give?category=covenant"}>Complete my commitment</a>
          <a className="fin-secondary" href="/give?category=covenant">Make a partial contribution</a>
          <button className="fin-secondary" type="button" onClick={() => void post("recurring")}>Request monthly giving</button>
        </div>
        <p className="fin-meta">The remaining amount is a suggested gift. Nothing is charged until you choose to give. A card is never stored here, and the month is fulfilled only after the payment is verified. Covenant Seed and Covenant Partners are the same commitment, and those gifts are recorded as tithe. A one-time gift does not start a recurring payment.</p>
        <a className="fin-secondary" href="/give">Report Zelle or Cash App</a>
      </section>
      <section className="fin-panel">
        <h2>Notes for you</h2>
        {(partnership?.messages ?? []).map((row) => <p key={row.id}>{row.body}</p>)}
        {!partnership?.messages.length ? <p className="fin-meta">Thank-you notes appear here after a verified gift.</p> : null}
      </section>
      <section className="fin-panel">
        <button className="fin-secondary" type="button" onClick={() => void post("community")}>{partnership?.communityOptIn ? "You are in the family" : "Join the Covenant Partners family"}</button>
        {partnership?.communityOptIn ? <a className="fin-secondary" href="/community/covenant">Community</a> : null}
        <a className="fin-secondary" href="mailto:finance@shanahcity.org">Contact the Finance Team</a>
        <button className="fin-secondary" type="button" onClick={() => void post("correction", { note: "Please review my latest contribution." })}>Request a correction</button>
        <label>How we reach you
          <select value={partnership?.preferredChannel ?? "push"} onChange={(event) => void post("preferences", { preferredChannel: event.target.value })}>
            <option value="push">App notification</option>
            <option value="email">Email</option>
            <option value="sms">Text, only with consent</option>
            <option value="none">No reminders</option>
          </select>
        </label>
        <button className="fin-secondary" type="button" onClick={() => void post("preferences", { remindersPaused: !partnership?.remindersPaused })}>{partnership?.remindersPaused ? "Resume reminders" : "Pause reminders"}</button>
      </section>
    </div>
  );
}
