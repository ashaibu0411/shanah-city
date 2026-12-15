"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ChoirTeamReadinessOverview } from "@/lib/choir-team-readiness-types";
import type { ChoirPreparationReadinessStatus } from "@/lib/choir-preparation-status";
import { choirAvailabilityTeamHref } from "@/lib/choir-availability-links";

type ChoirTeamReadinessPanelProps = {
  groupId: string;
  initialPlanKey?: string | null;
};

export function ChoirTeamReadinessPanel({
  groupId,
  initialPlanKey = null,
}: ChoirTeamReadinessPanelProps) {
  const [overview, setOverview] = useState<ChoirTeamReadinessOverview | null>(null);
  const [planKey, setPlanKey] = useState<string | null>(initialPlanKey);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ChoirPreparationReadinessStatus | "all">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams({ groupId });
    if (planKey) params.set("planKey", planKey);
    fetch(`/api/groups/choir-team-readiness?${params.toString()}`, { credentials: "include" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.overview) {
          setError(data.error ?? "Could not load team readiness.");
          setOverview(null);
        } else {
          setOverview(data.overview);
          setPlanKey(data.overview.planKey);
          setError(null);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Could not load team readiness.");
        setLoading(false);
      });
  }, [groupId, planKey]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredMembers = useMemo(() => {
    if (!overview) return [];
    const q = query.trim().toLowerCase();
    return overview.members.filter((member) => {
      if (statusFilter !== "all" && member.status !== statusFilter) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().startsWith(q) ||
        member.name.toLowerCase().includes(q) ||
        (member.partRole ?? "").toLowerCase().includes(q) ||
        member.role.toLowerCase().includes(q)
      );
    });
  }, [overview, query, statusFilter]);

  async function remindPending() {
    if (!overview) return;
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/groups/choir-team-readiness", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "remind_pending",
        groupId,
        planKey: overview.planKey,
      }),
    });
    const data = await response.json();
    setBusy(false);
    setMessage(
      response.ok
        ? `Reminder queued for ${data.result?.recipients ?? 0} member(s).`
        : data.error ?? "Could not send reminders.",
    );
  }

  async function followUp(userId: string) {
    if (!overview) return;
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/groups/choir-team-readiness", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "follow_up",
        groupId,
        planKey: overview.planKey,
        userIds: [userId],
      }),
    });
    const data = await response.json();
    setBusy(false);
    setMessage(response.ok ? "Follow-up sent." : data.error ?? "Could not send follow-up.");
  }

  if (loading && !overview) {
    return <p className="text-sm text-[var(--choir-muted)]">Loading team readiness…</p>;
  }

  if (error || !overview) {
    return (
      <div className="choir-wls-card p-4">
        <p className="text-sm text-red-700">{error ?? "Unavailable."}</p>
        <button type="button" className="choir-setlist-manage-link mt-3" onClick={load}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="choir-wls-stack">
      <section className="choir-wls-section">
        <h2 className="choir-wls-section-title">Team Readiness Overview</h2>
        <p className="mt-1 text-sm text-[var(--choir-muted)]">
          {overview.serviceTitle} · readiness is self-reported and never ranks members publicly.
        </p>

        <label className="mt-3 block text-xs font-semibold text-[var(--choir-muted)]">
          Rehearsal / service
          <select
            className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
            value={overview.planKey}
            onChange={(event) => setPlanKey(event.target.value)}
          >
            {overview.history.map((row) => (
              <option key={row.planKey} value={row.planKey}>
                {row.title} ({row.overallReadinessPct}%)
              </option>
            ))}
          </select>
        </label>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Assigned" value={String(overview.totalAssigned)} />
          <Stat label="Fully prepared" value={String(overview.fullyPrepared)} />
          <Stat label="Still preparing" value={String(overview.stillPreparing)} />
          <Stat label="Not responded" value={String(overview.notResponded)} />
          <Stat label="Needs assistance" value={String(overview.needsAssistance)} />
          <Stat label="Readiness" value={`${overview.overallReadinessPct}%`} />
        </div>
        {overview.unavailableSeparated > 0 ? (
          <p className="mt-2 text-xs text-[var(--choir-muted)]">
            {overview.unavailableSeparated} unavailable member(s) shown separately and excluded from readiness %.
          </p>
        ) : null}
        {overview.lastUpdatedAt ? (
          <p className="mt-1 text-xs text-[var(--choir-muted)]">
            Last updated {new Date(overview.lastUpdatedAt).toLocaleString()}
          </p>
        ) : null}
      </section>

      <section className="choir-wls-section">
        <h3 className="choir-wls-section-title">Task completion</h3>
        <ul className="mt-2 space-y-2">
          {overview.taskBreakdown.map((task) => (
            <li key={task.id} className="choir-wls-card flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="text-[var(--choir-body)]">{task.label}</span>
              <span className="font-semibold text-[var(--choir-heading)]">
                {task.completedCount}/{overview.totalAssigned}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="choir-wls-section">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="choir-btn-secondary min-h-[44px] px-4 text-sm font-semibold disabled:opacity-60"
            disabled={busy}
            onClick={() => void remindPending()}
          >
            Remind pending members
          </button>
          <Link
            href={choirAvailabilityTeamHref(groupId)}
            className="choir-btn-secondary inline-flex min-h-[44px] items-center px-4 text-sm font-semibold"
          >
            Team availability
          </Link>
        </div>
        {message ? <p className="mt-2 text-sm text-[var(--choir-muted)]">{message}</p> : null}
      </section>

      <section className="choir-wls-section">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="min-h-[44px] flex-1 rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
            placeholder="Search members (first character match supported)"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="min-h-[44px] rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as ChoirPreparationReadinessStatus | "all")
            }
          >
            <option value="all">All statuses</option>
            <option value="fully_prepared">Fully prepared</option>
            <option value="in_progress">In progress</option>
            <option value="not_started">Not started</option>
            <option value="not_responded">Not responded</option>
            <option value="needs_assistance">Needs assistance</option>
          </select>
        </div>

        <ul className="mt-3 space-y-2">
          {filteredMembers.map((member) => (
            <li key={member.userId} className="choir-wls-card px-3 py-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-[var(--choir-heading)]">{member.name}</p>
                  <p className="text-xs text-[var(--choir-muted)]">
                    {member.partRole || member.role} · {member.statusLabel} · {member.taskDoneCount}/
                    {member.taskTotalCount} tasks
                    {!member.eligibleForReadinessPct ? " · Unavailable" : ""}
                  </p>
                  {member.needsAssistance ? (
                    <p className="mt-1 text-xs text-[var(--choir-body)]">
                      Help: {member.assistanceFocus || "Unspecified"}
                      {member.assistanceNote ? ` — ${member.assistanceNote}` : ""}
                    </p>
                  ) : null}
                </div>
                {member.status !== "fully_prepared" ? (
                  <button
                    type="button"
                    className="shrink-0 text-xs font-bold text-[var(--choir-primary)] disabled:opacity-60"
                    disabled={busy}
                    onClick={() => void followUp(member.userId)}
                  >
                    Follow up
                  </button>
                ) : null}
              </div>
            </li>
          ))}
          {filteredMembers.length === 0 ? (
            <li className="text-sm text-[var(--choir-muted)]">No members match this filter.</li>
          ) : null}
        </ul>
      </section>

      <section className="choir-wls-section">
        <h3 className="choir-wls-section-title">Previous preparation history</h3>
        <ul className="mt-2 space-y-2">
          {overview.history.map((row) => (
            <li key={row.planKey}>
              <button
                type="button"
                className="choir-wls-card flex w-full items-center justify-between px-3 py-2 text-left text-sm"
                onClick={() => setPlanKey(row.planKey)}
              >
                <span>{row.title}</span>
                <span className="font-semibold">{row.overallReadinessPct}%</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="choir-wls-section choir-wls-card p-4">
        <h3 className="font-semibold text-[var(--choir-heading)]">Reminder automation</h3>
        <p className="mt-1 text-sm text-[var(--choir-muted)]">
          Uses in-app/push only (no SMS/WhatsApp). Defaults: publish, 48h/24h/3h before rehearsal,
          leadership summary {overview.reminderSettings.leadershipSummaryHoursBefore}h before.
          America/Denver scheduling. Deduped per member and kind.
        </p>
        <p className="mt-2 text-xs text-[var(--choir-muted)]">
          Status: {overview.reminderSettings.enabled ? "Enabled" : "Disabled"} · on publish{" "}
          {overview.reminderSettings.onPublish ? "on" : "off"} · offsets{" "}
          {overview.reminderSettings.hoursBeforeRehearsal.join(", ")}h
        </p>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="choir-wls-card px-3 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--choir-muted)]">{label}</p>
      <p className="mt-1 text-xl font-bold text-[var(--choir-heading)]">{value}</p>
    </div>
  );
}
