"use client";

import { useState } from "react";
import { FinanceMemberSearch, MemberFace } from "@/components/finance-team/FinanceMemberSearch";
import type { FinanceMemberMatch } from "@/lib/finance-team/member-search";
import { formatFinanceTimestamp } from "@/lib/finance-team/periods";

export type FinanceAccessMember = {
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  label: string;
  level: string;
  status: "active" | "suspended";
  accessAdministrator: boolean;
  reconcile?: { view: boolean; preview: boolean; approve: boolean; export: boolean; history: boolean };
};

type AccessEvent = { id: string; actorName: string; summary: string; createdAt: string };

const LEVELS = [
  ["administrator", "Finance Administrator"],
  ["officer", "Finance Officer"],
  ["counter", "Sunday Offering Counter"],
  ["reconcile", "Reconciliation access only"],
] as const;

const RECONCILE_FIELDS = [
  ["view", "View processor reconciliation"],
  ["preview", "Run reconciliation preview"],
  ["approve", "Approve processor reconciliation"],
  ["export", "Download reconciliation reports"],
  ["history", "View reconciliation approval history"],
] as const;

function reconcileDefaults(level: string) {
  if (level === "administrator") return { view: true, preview: true, approve: true, export: true, history: true };
  if (level === "officer") return { view: true, preview: true, approve: false, export: true, history: true };
  return { view: false, preview: false, approve: false, export: false, history: false };
}

function asMatch(member: FinanceAccessMember): FinanceMemberMatch {
  const parts = member.name.split(" ").filter(Boolean);
  return {
    id: member.userId,
    name: member.name,
    firstName: parts[0] ?? null,
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : null,
    email: member.email,
    phone: member.phone,
    avatarUrl: member.avatarUrl,
  };
}

export function FinanceTeamAccess({
  sample,
  members,
  events,
  canAppointAccessAdmin,
  onSave,
}: {
  sample: boolean;
  members: FinanceAccessMember[];
  events: AccessEvent[];
  canAppointAccessAdmin: boolean;
  onSave: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
}) {
  const [adding, setAdding] = useState(false);
  const [person, setPerson] = useState<FinanceMemberMatch | null>(null);
  const [level, setLevel] = useState<(typeof LEVELS)[number][0]>("officer");
  const [accessAdmin, setAccessAdmin] = useState(false);
  const [reconcile, setReconcile] = useState(reconcileDefaults("officer"));
  const [busy, setBusy] = useState(false);

  function beginAdd() {
    setPerson(null);
    setLevel("officer");
    setAccessAdmin(false);
    setReconcile(reconcileDefaults("officer"));
    setAdding(true);
  }

  function edit(member: FinanceAccessMember) {
    const next = member.level === "administrator" || member.level === "counter" ? member.level : member.label === "Reconciliation access" ? "reconcile" : "officer";
    setPerson(asMatch(member));
    setLevel(next);
    setAccessAdmin(member.accessAdministrator);
    setReconcile(member.reconcile ?? reconcileDefaults(next));
    setAdding(true);
  }

  async function assign() {
    if (!person || busy) return;
    setBusy(true);
    const saved = await onSave({
      action: "set-access",
      userId: person.id,
      status: "active",
      level,
      ...(canAppointAccessAdmin ? { accessAdministrator: accessAdmin, reconcile } : {}),
    });
    setBusy(false);
    if (!saved && !sample) return;
    setAdding(false);
    setPerson(null);
  }

  async function update(member: FinanceAccessMember, status: "suspended" | "revoked" | "active") {
    const verb = status === "revoked" ? "Revoke" : status === "suspended" ? "Suspend" : "Restore";
    if (!sample && !window.confirm(`${verb} finance access for ${member.name}? Their member profile stays the same.`)) return;
    setBusy(true);
    await onSave({ action: "set-access", userId: member.userId, status });
    setBusy(false);
  }

  return (
    <div className="fin-page">
      <button type="button" className="fin-primary" onClick={beginAdd}>Add Finance Team Member</button>
      <p className="fin-meta">Search the member directory, then choose the person. This adds finance access only and does not change their ministry role.</p>

      {adding ? (
        <form className="fin-panel" onSubmit={(event) => { event.preventDefault(); void assign(); }}>
          <h2>{person ? "Finance access" : "Find a member"}</h2>
          <FinanceMemberSearch
            sample={sample}
            label="Member"
            selected={person}
            onSelect={(member) => {
              setPerson(member);
              const existing = members.find((item) => item.userId === member.id);
              if (!existing) return;
              setLevel(existing.level === "administrator" || existing.level === "counter" ? existing.level : "officer");
              setAccessAdmin(existing.accessAdministrator);
            }}
            onClear={() => setPerson(null)}
          />
          <label>Finance role
            <select value={level} onChange={(event) => {
              const next = event.target.value as (typeof LEVELS)[number][0];
              setLevel(next);
              setReconcile(reconcileDefaults(next));
            }}>
              {LEVELS.filter(([value]) => canAppointAccessAdmin || value !== "reconcile").map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {canAppointAccessAdmin ? (
            <fieldset className="fin-access-reconcile">
              <legend>Processor reconciliation</legend>
              {RECONCILE_FIELDS.map(([key, label]) => (
                <label key={key} className="fin-check fin-access-check">
                  <input type="checkbox" checked={reconcile[key]} onChange={(event) => setReconcile((current) => ({ ...current, [key]: event.target.checked }))} />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : null}
          {canAppointAccessAdmin ? (
            <label className="fin-check fin-access-check">
              <input type="checkbox" checked={accessAdmin} onChange={(event) => setAccessAdmin(event.target.checked)} />
              Can manage Finance Team access
            </label>
          ) : null}
          <p className="fin-meta">Sunday Offering Counters can enter service counts. They do not see donor histories, giving reports, or statements.</p>
          <button className="fin-primary" type="submit" disabled={!person || busy}>{busy ? "Saving" : "Assign access"}</button>
        </form>
      ) : null}

      <section className="fin-panel" aria-label="Finance team">
        <h2>Finance team</h2>
        {members.length ? members.map((member) => (
          <article className="fin-access-row" key={member.userId}>
            <MemberFace member={asMatch(member)} />
            <div>
              <strong>{member.name || "Name unavailable"}</strong>
              <p className="fin-meta">{member.label}</p>
              <p className="fin-meta">{member.status === "suspended" ? "Suspended" : "Active"}</p>
              {member.accessAdministrator ? <p className="fin-meta">Access administrator</p> : null}
              <div className="fin-access-actions">
                <button type="button" className="fin-secondary" onClick={() => edit(member)}>Change access</button>
                {member.status === "suspended" ? (
                  <button type="button" className="fin-secondary" onClick={() => void update(member, "active")}>Restore access</button>
                ) : (
                  <button type="button" className="fin-secondary" onClick={() => void update(member, "suspended")}>Suspend access</button>
                )}
                <button type="button" className="fin-secondary" onClick={() => void update(member, "revoked")}>Revoke access</button>
              </div>
            </div>
          </article>
        )) : <p className="fin-meta">No finance team members yet.</p>}
      </section>

      <section className="fin-panel" aria-label="Access history">
        <h2>Access history</h2>
        {events.length ? events.map((event) => (
          <p key={event.id}><strong>{event.actorName}</strong><br />{event.summary}<br /><span className="fin-meta">{formatFinanceTimestamp(event.createdAt)}</span></p>
        )) : <p className="fin-meta">Access changes will appear here.</p>}
      </section>
    </div>
  );
}
