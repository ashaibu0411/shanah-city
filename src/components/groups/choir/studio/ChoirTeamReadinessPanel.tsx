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

type SettingsDraft = {
  enabled: boolean;
  onPublish: boolean;
  remindAt48h: boolean;
  remindAt24h: boolean;
  remindAt3h: boolean;
  leadershipSummaryEnabled: boolean;
  hoursBeforeRehearsal: string;
  leadershipSummaryHoursBefore: number;
};

type PreviewPayload = {
  publish: { title: string; body: string; url: string };
  rehearsal: { title: string; body: string; url: string } | null;
  leadership: { title: string; body: string; url: string } | null;
  eligibleOutstandingCount: number;
  assignedCount: number;
};

const DEFAULT_DRAFT: SettingsDraft = {
  enabled: false,
  onPublish: false,
  remindAt48h: true,
  remindAt24h: true,
  remindAt3h: true,
  leadershipSummaryEnabled: true,
  hoursBeforeRehearsal: "48,24,3",
  leadershipSummaryHoursBefore: 2,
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
  const [settingsDraft, setSettingsDraft] = useState<SettingsDraft>(DEFAULT_DRAFT);
  const [preview, setPreview] = useState<PreviewPayload | null>(null);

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
          const next = data.overview as ChoirTeamReadinessOverview;
          setOverview(next);
          setPlanKey(next.planKey);
          setSettingsDraft({
            enabled: Boolean(next.reminderSettings.enabled),
            onPublish: Boolean(next.reminderSettings.onPublish),
            remindAt48h: next.reminderSettings.remindAt48h !== false,
            remindAt24h: next.reminderSettings.remindAt24h !== false,
            remindAt3h: next.reminderSettings.remindAt3h !== false,
            leadershipSummaryEnabled: next.reminderSettings.leadershipSummaryEnabled !== false,
            hoursBeforeRehearsal: next.reminderSettings.hoursBeforeRehearsal.join(","),
            leadershipSummaryHoursBefore: next.reminderSettings.leadershipSummaryHoursBefore,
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

  const schedulerSummary = useMemo(() => {
    if (!overview?.reminderSettings.lastSchedulerResult) return null;
    const result = overview.reminderSettings.lastSchedulerResult;
    return {
      remindersSent: Number(result.remindersSent ?? 0),
      leadershipSummaries: Number(result.leadershipSummaries ?? 0),
      failed: Number(result.failed ?? 0),
      skippedPref: Number(result.skippedPref ?? 0),
      skippedNoDevice: Number(result.skippedNoDevice ?? 0),
      duplicates: Number(result.duplicates ?? 0),
      skippedQuietHours: Boolean(result.skippedQuietHours),
      enabled: result.enabled !== false,
    };
  }, [overview]);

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

  async function saveSettings(action: "save_settings" | "restore_defaults" = "save_settings") {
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
        action,
        groupId,
        enabled: settingsDraft.enabled,
        onPublish: settingsDraft.onPublish,
        remindAt48h: settingsDraft.remindAt48h,
        remindAt24h: settingsDraft.remindAt24h,
        remindAt3h: settingsDraft.remindAt3h,
        leadershipSummaryEnabled: settingsDraft.leadershipSummaryEnabled,
        hoursBeforeRehearsal: hours,
        leadershipSummaryHoursBefore: settingsDraft.leadershipSummaryHoursBefore,
      }),
    });
    const data = await response.json();
    setBusy(false);
    setMessage(
      response.ok
        ? data.message ?? (action === "restore_defaults" ? "Defaults restored." : "Settings saved.")
        : data.error ?? "Could not save settings.",
    );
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
          className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold ${tab === "overview" ? "bg-[var(--choir-primary)] text-white" : "border border-[var(--choir-border)]"}`}
          onClick={() => setTab("overview")}
        >
          Overview
        </button>
        <button
          type="button"
          className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold ${tab === "settings" ? "bg-[var(--choir-primary)] text-white" : "border border-[var(--choir-border)]"}`}
          onClick={() => setTab("settings")}
        >
          Preparation Reminders
        </button>
      </div>

      {tab === "settings" ? (
        <section className="choir-wls-section choir-wls-card space-y-4 p-4">
          <div>
            <h2 className="choir-wls-section-title">Preparation Reminders</h2>
            <p className="mt-1 text-sm text-[var(--choir-muted)]">
              Push only — no SMS or WhatsApp. Automation stays off until you enable it here after
              pastoral approval.
            </p>
          </div>

          <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold text-[var(--choir-heading)]">
            <input
              type="checkbox"
              checked={settingsDraft.enabled}
              onChange={(event) =>
                setSettingsDraft((current) => ({ ...current, enabled: event.target.checked }))
              }
            />
            Master automation switch
          </label>

          <div className="space-y-2 border-t border-[var(--choir-border)] pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--choir-muted)]">
              Individual reminders
            </p>
            <label className="flex min-h-[44px] items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={settingsDraft.onPublish}
                onChange={(event) =>
                  setSettingsDraft((current) => ({ ...current, onPublish: event.target.checked }))
                }
              />
              Setlist publication notification
            </label>
            <label className="flex min-h-[44px] items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={settingsDraft.remindAt48h}
                onChange={(event) =>
                  setSettingsDraft((current) => ({ ...current, remindAt48h: event.target.checked }))
                }
              />
              48-hour rehearsal reminder
            </label>
            <label className="flex min-h-[44px] items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={settingsDraft.remindAt24h}
                onChange={(event) =>
                  setSettingsDraft((current) => ({ ...current, remindAt24h: event.target.checked }))
                }
              />
              24-hour rehearsal reminder
            </label>
            <label className="flex min-h-[44px] items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={settingsDraft.remindAt3h}
                onChange={(event) =>
                  setSettingsDraft((current) => ({ ...current, remindAt3h: event.target.checked }))
                }
              />
              3-hour rehearsal reminder
            </label>
            <label className="flex min-h-[44px] items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={settingsDraft.leadershipSummaryEnabled}
                onChange={(event) =>
                  setSettingsDraft((current) => ({
                    ...current,
                    leadershipSummaryEnabled: event.target.checked,
                  }))
                }
              />
              Leadership readiness summary
            </label>
          </div>

          <div className="space-y-3 border-t border-[var(--choir-border)] pt-3">
            <label className="block text-xs font-semibold text-[var(--choir-muted)]">
              Reminder offsets (hours before rehearsal, comma-separated)
              <input
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--choir-border)] bg-white px-3 text-sm"
                value={settingsDraft.hoursBeforeRehearsal}
                onChange={(event) =>
                  setSettingsDraft((current) => ({
                    ...current,
                    hoursBeforeRehearsal: event.target.value,
                  }))
                }
                inputMode="numeric"
              />
            </label>
            <label className="block text-xs font-semibold text-[var(--choir-muted)]">
              Leadership summary timing (hours before rehearsal)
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
          </div>

          <div className="rounded-xl bg-[var(--choir-surface-soft,#f5f5f3)] p-3 text-sm">
            <p className="font-semibold text-[var(--choir-heading)]">Recipient preview</p>
            <p className="mt-1 text-[var(--choir-body)]">
              {overview.recipientPreview.assignedCount} assigned ·{" "}
              {overview.recipientPreview.eligibleOutstandingCount} eligible for outstanding-task
              reminders · {overview.recipientPreview.fullyPreparedCount} complete ·{" "}
              {overview.recipientPreview.unavailableCount} unavailable (excluded)
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="choir-btn-secondary min-h-[44px] px-4 text-sm font-semibold disabled:opacity-60"
              disabled={busy}
              onClick={() => void saveSettings("save_settings")}
            >
              Save settings
            </button>
            <button
              type="button"
              className="choir-btn-secondary min-h-[44px] px-4 text-sm font-semibold disabled:opacity-60"
              disabled={busy}
              onClick={() => void saveSettings("restore_defaults")}
            >
              Restore recommended defaults
            </button>
            <button
              type="button"
              className="choir-btn-secondary min-h-[44px] px-4 text-sm font-semibold disabled:opacity-60"
              disabled={busy}
              onClick={() => void loadPreview()}
            >
              Preview messages
            </button>
          </div>
          {message && tab === "settings" ? (
            <p className="text-sm font-medium text-[var(--choir-primary)]">{message}</p>
          ) : null}

          {preview ? (
            <div className="space-y-3 rounded-xl bg-[var(--choir-surface-soft,#f5f5f3)] p-3 text-sm">
              <p className="font-semibold">Message preview</p>
              <PreviewBlock label="Publish" message={preview.publish} />
              {preview.rehearsal ? (
                <PreviewBlock label="Outstanding-task reminder" message={preview.rehearsal} />
              ) : null}
              {preview.leadership ? (
                <PreviewBlock label="Leadership summary" message={preview.leadership} />
              ) : null}
              <p className="text-xs text-[var(--choir-muted)]">
                Preview recipients: {preview.eligibleOutstandingCount} of {preview.assignedCount}{" "}
                assigned members for outstanding-task reminders.
              </p>
            </div>
          ) : null}

          <div className="space-y-2 border-t border-[var(--choir-border)] pt-3">
            <h3 className="font-semibold text-[var(--choir-heading)]">Scheduler status</h3>
            <p className="text-sm text-[var(--choir-body)]">
              Last successful run:{" "}
              {overview.reminderSettings.lastSchedulerAt
                ? new Date(overview.reminderSettings.lastSchedulerAt).toLocaleString()
                : "Not yet recorded"}
            </p>
            {schedulerSummary ? (
              <ul className="space-y-1 text-xs text-[var(--choir-muted)]">
                <li>
                  Sent: {schedulerSummary.remindersSent} member ·{" "}
                  {schedulerSummary.leadershipSummaries} leadership
                </li>
                <li>
                  Failed: {schedulerSummary.failed} · Skipped (prefs): {schedulerSummary.skippedPref} ·
                  No device: {schedulerSummary.skippedNoDevice} · Duplicates blocked:{" "}
                  {schedulerSummary.duplicates}
                </li>
                {schedulerSummary.skippedQuietHours ? (
                  <li>Quiet hours (9pm–8am America/Denver) — delivery deferred.</li>
                ) : null}
              </ul>
            ) : (
              <p className="text-xs text-[var(--choir-muted)]">No scheduler result yet.</p>
            )}
          </div>

          <div>
            <h3 className="font-semibold text-[var(--choir-heading)]">Delivery history</h3>
            <ul className="mt-2 max-h-56 space-y-2 overflow-auto">
              {overview.deliveryHistory.length === 0 ? (
                <li className="text-sm text-[var(--choir-muted)]">
                  No deliveries recorded for this plan yet.
                </li>
              ) : (
                overview.deliveryHistory.map((row) => (
                  <li key={row.id} className="text-xs text-[var(--choir-body)]">
                    {new Date(row.sentAt).toLocaleString()} · {row.kind} · member{" "}
                    {row.userId.slice(0, 8)}…
                  </li>
                ))
              )}
            </ul>
          </div>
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
            {message && tab === "overview" ? (
              <p className="mt-2 text-sm text-[var(--choir-muted)]">{message}</p>
            ) : null}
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

function PreviewBlock({
  label,
  message,
}: {
  label: string;
  message: { title: string; body: string; url: string };
}) {
  return (
    <div>
      <p className="font-semibold">{label}</p>
      <p>{message.title}</p>
      <p className="text-[var(--choir-muted)]">{message.body}</p>
      <p className="mt-1 text-xs">{message.url}</p>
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
