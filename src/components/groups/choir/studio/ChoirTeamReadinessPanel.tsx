"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ChoirTeamReadinessOverview } from "@/lib/choir-team-readiness-types";
import type { ChoirPreparationReadinessStatus } from "@/lib/choir-preparation-status";
import { choirAvailabilityTeamHref } from "@/lib/choir-availability-links";
import { choirTeamReadinessHref } from "@/lib/choir-team-readiness-links";

type ChoirTeamReadinessPanelProps = {
  groupId: string;
  initialPlanKey?: string | null;
  initialTab?: "overview" | "settings";
};

export function ChoirTeamReadinessPanel({
  groupId,
  initialPlanKey = null,
  initialTab = "overview",
}: ChoirTeamReadinessPanelProps) {
  const [overview, setOverview] = useState<ChoirTeamReadinessOverview | null>(null);
  const [planKey, setPlanKey] = useState<string | null>(initialPlanKey);
  const [tab, setTab] = useState<"overview" | "settings">(initialTab);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ChoirPreparationReadinessStatus | "all" | "unavailable">(
    "all",
  );
  const [vocalFilter, setVocalFilter] = useState("all");
  const [instrumentFilter, setInstrumentFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [settingsDraft, setSettingsDraft] = useState({
    enabled: false,
    onPublish: false,
    hoursBeforeRehearsal: "48,24,3",
    leadershipSummaryHoursBefore: 2,
  });
  const [preview, setPreview] = useState<{
    publish: { title: string; body: string; url: string };
    rehearsal: { title: string; body: string; url: string } | null;
  } | null>(null);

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
          setSettingsDraft({
            enabled: Boolean(data.overview.reminderSettings.enabled),
            onPublish: Boolean(data.overview.reminderSettings.onPublish),
            hoursBeforeRehearsal: data.overview.reminderSettings.hoursBeforeRehearsal.join(","),
            leadershipSummaryHoursBefore: data.overview.reminderSettings.leadershipSummaryHoursBefore,
          });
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
      if (statusFilter === "unavailable" && member.eligibleForReadinessPct) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "unavailable" &&
        member.status !== statusFilter
      ) {
        return false;
      }
      if (vocalFilter !== "all" && member.vocalSection !== vocalFilter) return false;
      if (instrumentFilter !== "all" && member.instrument !== instrumentFilter) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().startsWith(q) ||
        member.name.toLowerCase().includes(q) ||
        (member.partRole ?? "").toLowerCase().includes(q) ||
        member.role.toLowerCase().includes(q)
      );
    });
  }, [overview, query, statusFilter, vocalFilter, instrumentFilter]);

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
    if (response.ok) load();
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
    if (response.ok) load();
  }

  async function saveSettings() {
    setBusy(true);
    setMessage(null);
    const hours = settingsDraft.hoursBeforeRehearsal
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const response = await fetch("/api/groups/choir-team-readiness", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_settings",
        groupId,
        enabled: settingsDraft.enabled,
        onPublish: settingsDraft.onPublish,
        hoursBeforeRehearsal: hours,
        leadershipSummaryHoursBefore: settingsDraft.leadershipSummaryHoursBefore,
      }),
    });
    const data = await response.json();
    setBusy(false);
    setMessage(response.ok ? "Notification settings saved." : data.error ?? "Could not save settings.");
    if (response.ok) load();
  }

  async function loadPreview() {
    if (!overview) return;
    setBusy(true);
    const response = await fetch("/api/groups/choir-team-readiness", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "preview",
        groupId,
        planKey: overview.planKey,
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (response.ok) setPreview(data.preview);
    else setMessage(data.error ?? "Could not load preview.");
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
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`min-h-[40px] rounded-xl px-3 text-sm font-semibold ${tab === "overview" ? "bg-[var(--choir-primary)] text-white" : "border border-[var(--choir-border)]"}`}
          onClick={() => setTab("overview")}
        >
          Overview
        </button>
        <button
          type="button"
          className={`min-h-[40px] rounded-xl px-3 text-sm font-semibold ${tab === "settings" ? "bg-[var(--choir-primary)] text-white" : "border border-[var(--choir-border)]"}`}
          onClick={() => setTab("settings")}
        >
          Notification settings
        </button>
      </div>

      {tab === "settings" ? (
        <section className="choir-wls-section choir-wls-card space-y-3 p-4">
          <h2 className="choir-wls-section-title">Preparation notification settings</h2>
          <p className="text-sm text-[var(--choir-muted)]">
            Push only — no SMS or WhatsApp. Automation stays off until enabled here.
          </p>
          <label className="flex min-h-[44px] items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={settingsDraft.enabled}
              onChange={(event) =>
                setSettingsDraft((current) => ({ ...current, enabled: event.target.checked }))
              }
            />
            Enable automated preparation reminders
          </label>
          <label className="flex min-h-[44px] items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={settingsDraft.onPublish}
              onChange={(event) =>
                setSettingsDraft((current) => ({ ...current, onPublish: event.target.checked }))
              }
            />
            Notify assigned members when a setlist is published
          </label>
          <label className="block text-xs font-semibold text-[var(--choir-muted)]">
            Hours before rehearsal (comma-separated)
            <input
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--choir-border)] bg-white px-3 text-sm"
              value={settingsDraft.hoursBeforeRehearsal}
              onChange={(event) =>
                setSettingsDraft((current) => ({
                  ...current,
                  hoursBeforeRehearsal: event.target.value,
                }))
              }
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--choir-muted)]">
            Leadership summary hours before rehearsal
            <input
              type="number"
              min={1}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--choir-border)] bg-white px-3 text-sm"
              value={settingsDraft.leadershipSummaryHoursBefore}
              onChange={(event) =>
                setSettingsDraft((current) => ({
                  ...current,
                  leadershipSummaryHoursBefore: Number(event.target.value) || 2,
                }))
              }
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="choir-btn-secondary min-h-[44px] px-4 text-sm font-semibold disabled:opacity-60"
              disabled={busy}
              onClick={() => void saveSettings()}
            >
              Save settings
            </button>
            <button
              type="button"
              className="choir-btn-secondary min-h-[44px] px-4 text-sm font-semibold disabled:opacity-60"
              disabled={busy}
              onClick={() => void loadPreview()}
            >
              Preview copy
            </button>
          </div>
          {preview ? (
            <div className="rounded-xl bg-[var(--choir-surface-soft,#f5f5f3)] p-3 text-sm">
              <p className="font-semibold">Publish preview</p>
              <p>{preview.publish.title}</p>
              <p className="text-[var(--choir-muted)]">{preview.publish.body}</p>
              <p className="mt-1 text-xs">{preview.publish.url}</p>
              {preview.rehearsal ? (
                <>
                  <p className="mt-3 font-semibold">Rehearsal preview</p>
                  <p>{preview.rehearsal.title}</p>
                  <p className="text-[var(--choir-muted)]">{preview.rehearsal.body}</p>
                  <p className="mt-1 text-xs">{preview.rehearsal.url}</p>
                </>
              ) : null}
            </div>
          ) : null}
          <div>
            <h3 className="font-semibold text-[var(--choir-heading)]">Delivery history</h3>
            <ul className="mt-2 max-h-56 space-y-2 overflow-auto">
              {overview.deliveryHistory.length === 0 ? (
                <li className="text-sm text-[var(--choir-muted)]">No deliveries recorded for this plan yet.</li>
              ) : (
                overview.deliveryHistory.map((row) => (
                  <li key={row.id} className="text-xs text-[var(--choir-body)]">
                    {new Date(row.sentAt).toLocaleString()} · {row.kind} · {row.userId}
                  </li>
                ))
              )}
            </ul>
          </div>
          {message ? <p className="text-sm text-[var(--choir-muted)]">{message}</p> : null}
        </section>
      ) : (
        <>
          <section className="choir-wls-section">
            <h2 className="choir-wls-section-title">Team Readiness Overview</h2>
            <p className="mt-1 text-sm text-[var(--choir-muted)]">
              {overview.serviceTitle}
              {overview.rehearsalDate ? ` · rehearsal ${overview.rehearsalDate}` : ""} · self-reported,
              never ranked publicly.
            </p>
            <p className="mt-1 text-xs font-semibold text-[var(--choir-muted)]">
              Automation: {overview.automationApproved ? "Enabled" : "Disabled until approved"}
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
              <Stat label="Unavailable" value={String(overview.unavailableSeparated)} />
              <Stat label="Needs assistance" value={String(overview.needsAssistance)} />
              <Stat label="Readiness" value={`${overview.overallReadinessPct}%`} />
            </div>
            {overview.lastUpdatedAt ? (
              <p className="mt-2 text-xs text-[var(--choir-muted)]">
                Last updated {new Date(overview.lastUpdatedAt).toLocaleString()}
              </p>
            ) : null}
          </section>

          <section className="choir-wls-section">
            <h3 className="choir-wls-section-title">Task completion</h3>
            <ul className="mt-2 space-y-2">
              {overview.taskBreakdown.map((task) => (
                <li
                  key={task.id}
                  className="choir-wls-card flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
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
              <Link
                href={choirTeamReadinessHref(groupId, overview.planKey)}
                className="choir-btn-secondary inline-flex min-h-[44px] items-center px-4 text-sm font-semibold"
              >
                Open dedicated page
              </Link>
            </div>
            {message ? <p className="mt-2 text-sm text-[var(--choir-muted)]">{message}</p> : null}
          </section>

          <section className="choir-wls-section">
            <div className="flex flex-col gap-2">
              <input
                className="min-h-[44px] w-full rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
                placeholder="Search members (first character match supported)"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  className="min-h-[44px] rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(
                      event.target.value as ChoirPreparationReadinessStatus | "all" | "unavailable",
                    )
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="fully_prepared">Fully prepared</option>
                  <option value="in_progress">In progress</option>
                  <option value="not_started">Not started</option>
                  <option value="not_responded">Not responded</option>
                  <option value="needs_assistance">Needs assistance</option>
                  <option value="unavailable">Unavailable</option>
                </select>
                <select
                  className="min-h-[44px] rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
                  value={vocalFilter}
                  onChange={(event) => setVocalFilter(event.target.value)}
                >
                  <option value="all">All vocal sections</option>
                  {overview.filterOptions.vocalSections.map((section) => (
                    <option key={section} value={section}>
                      {section}
                    </option>
                  ))}
                </select>
                <select
                  className="min-h-[44px] rounded-xl border border-[var(--choir-border,#E3E5E8)] bg-white px-3 text-sm"
                  value={instrumentFilter}
                  onChange={(event) => setInstrumentFilter(event.target.value)}
                >
                  <option value="all">All instruments</option>
                  {overview.filterOptions.instruments.map((instrument) => (
                    <option key={instrument} value={instrument}>
                      {instrument}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <ul className="mt-3 space-y-2">
              {filteredMembers.map((member) => (
                <li key={member.userId} className="choir-wls-card px-3 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {member.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.photoUrl}
                          alt=""
                          className="h-10 w-10 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--choir-primary)] text-sm font-bold text-white">
                          {member.name.trim().charAt(0).toUpperCase() || "?"}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--choir-heading)]">{member.name}</p>
                        <p className="text-xs text-[var(--choir-muted)]">
                          {member.partRole || member.role} · {member.statusLabel} ·{" "}
                          {member.taskDoneCount}/{member.taskTotalCount} tasks
                          {!member.eligibleForReadinessPct ? " · Unavailable" : ""}
                        </p>
                        {member.updatedAt ? (
                          <p className="text-[11px] text-[var(--choir-muted)]">
                            Updated {new Date(member.updatedAt).toLocaleString()}
                          </p>
                        ) : null}
                        {member.needsAssistance ? (
                          <p className="mt-1 text-xs text-[var(--choir-body)]">
                            Help: {member.assistanceFocus || "Unspecified"}
                            {member.assistanceNote ? ` — ${member.assistanceNote}` : ""}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    {member.status !== "fully_prepared" && member.eligibleForReadinessPct ? (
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
        </>
      )}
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
