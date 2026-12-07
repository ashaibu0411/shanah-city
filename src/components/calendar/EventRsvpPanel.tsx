"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  eventRsvpFormToPayload,
  EventRsvpCreateFields,
  eventToRsvpFormState,
} from "@/components/calendar/EventRsvpCreateFields";
import {
  eventAttendanceFormToPayload,
  EventAttendanceFields,
  type EventAttendanceFormState,
} from "@/components/calendar/EventAttendanceFields";
import { Button } from "@/components/ui";
import type { EventRsvpStatus, EventRsvpView } from "@/lib/event-rsvp-types";
import { eventRsvpStatusLabel } from "@/lib/event-rsvp-types";
import {
  daysUntilDeadline,
  formatRsvpDeadlineLabel,
} from "@/lib/event-rsvp-utils";
import type { ChurchEvent } from "@/lib/types";

const STATUS_OPTIONS: EventRsvpStatus[] = ["going", "maybe", "not_going"];

function attendanceFromEvent(event: ChurchEvent): EventAttendanceFormState {
  return {
    attendanceEnabled: Boolean(event.attendanceEnabled),
    attendanceOpenTime: event.attendanceOpenTime ?? "",
    attendanceCloseTime: event.attendanceCloseTime ?? "",
  };
}

type EventRsvpPanelProps = {
  event: ChurchEvent;
  canManage: boolean;
  onEventUpdated?: (event: ChurchEvent) => void;
  onRsvpChanged?: () => void;
};

export function EventRsvpPanel({
  event,
  canManage,
  onEventUpdated,
  onRsvpChanged,
}: EventRsvpPanelProps) {
  const { user } = useAuth();
  const [rsvp, setRsvp] = useState<EventRsvpView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [spouseAttending, setSpouseAttending] = useState(false);
  const [spouseName, setSpouseName] = useState("");
  const [settings, setSettings] = useState(() => eventToRsvpFormState(event));
  const [attendance, setAttendance] = useState<EventAttendanceFormState>(() => attendanceFromEvent(event));
  const [showSettings, setShowSettings] = useState(false);

  async function loadRsvp() {
    setLoading(true);
    const response = await fetch(`/api/events/${encodeURIComponent(event.id)}/rsvp`);
    const data = await response.json();
    setLoading(false);
    if (response.ok) {
      setRsvp(data.rsvp ?? null);
      setNote(data.rsvp?.myNote ?? "");
      setSpouseAttending((data.rsvp?.myGuestCount ?? 1) >= 2);
      setSpouseName(data.rsvp?.mySpouseName ?? "");
    }
  }

  useEffect(() => {
    void loadRsvp();
  }, [event.id, event.rsvpEnabled]);

  useEffect(() => {
    setSettings(eventToRsvpFormState(event));
  }, [event]);

  useEffect(() => {
    if (!user?.family?.length || spouseName.trim()) return;
    const spouse = user.family.find((member) => member.relationship === "spouse");
    if (spouse?.name) {
      setSpouseName(spouse.name);
    }
  }, [user, spouseName]);

  useEffect(() => {
    if (spouseName.trim()) return;
    void fetch("/api/couple-link")
      .then((response) => response.json())
      .then((data) => {
        if (data.link?.status === "active" && data.link.partnerName) {
          setSpouseName(data.link.partnerName);
        }
      })
      .catch(() => undefined);
  }, [spouseName]);

  if (loading) {
    return null;
  }

  if (!rsvp?.enabled && !canManage) {
    return null;
  }

  if (rsvp?.enabled && user && !rsvp.inAudience && !canManage) {
    return (
      <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/80 p-4">
        <p className="text-sm text-night-700">
          RSVP is open for{" "}
          <strong>{rsvp.audienceGroupName ?? "selected group"}</strong> members.
        </p>
      </div>
    );
  }

  async function submitStatus(status: EventRsvpStatus) {
    setBusy(true);
    setMessage(null);
    const guestCount =
      status === "going" && rsvp?.couplesMode && spouseAttending ? 2 : 1;
    const response = await fetch(`/api/events/${encodeURIComponent(event.id)}/rsvp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        note,
        guestCount,
        spouseName: guestCount >= 2 ? spouseName : undefined,
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(data.error ?? "Could not save RSVP.");
      return;
    }
    setRsvp(data.rsvp);
    setMessage("RSVP saved.");
    onRsvpChanged?.();
  }

  async function saveSettings() {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: event.id,
        ...eventRsvpFormToPayload(settings),
        ...eventAttendanceFormToPayload(attendance),
        rsvpGroupId: settings.rsvpAudience === "group" ? event.groupId ?? null : null,
        notifyAudience: settings.notifyMembers,
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(data.error ?? "Could not save RSVP settings.");
      return;
    }
    onEventUpdated?.(data.event);
    setSettings(eventToRsvpFormState(data.event));
    setAttendance(attendanceFromEvent(data.event));
    setShowSettings(false);
    const notifyNote =
      data.notify?.sent > 0
        ? ` Notification sent to ${data.notify.sent} device${data.notify.sent === 1 ? "" : "s"}.`
        : "";
    setMessage(
      (settings.rsvpEnabled ? "RSVP is on for this event." : "RSVP turned off.") + notifyNote,
    );
    void loadRsvp();
    onRsvpChanged?.();
  }

  async function sendReminder() {
    setBusy(true);
    setMessage(null);
    const response = await fetch(
      `/api/events/${encodeURIComponent(event.id)}/rsvp/remind`,
      { method: "POST" },
    );
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setMessage(data.error ?? "Could not send reminder.");
      return;
    }
    setMessage(
      data.sent > 0
        ? `Reminder sent to ${data.sent} device${data.sent === 1 ? "" : "s"}.`
        : "No devices received the reminder.",
    );
  }

  const deadlineLabel = formatRsvpDeadlineLabel(rsvp?.deadline);
  const daysLeft = daysUntilDeadline(rsvp?.deadline);

  return (
    <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/80 p-4">
      {canManage ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-night-900">Event RSVP</p>
          <button
            type="button"
            onClick={() => setShowSettings((current) => !current)}
            className="text-xs font-semibold text-teal-800 underline-offset-2 hover:underline"
          >
            {showSettings ? "Hide settings" : rsvp?.enabled ? "Edit RSVP" : "Enable RSVP"}
          </button>
        </div>
      ) : rsvp?.enabled ? (
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-teal-800">
          RSVP requested
          {deadlineLabel
            ? daysLeft && daysLeft > 0
              ? ` · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left`
              : rsvp.closed
                ? " · closed"
                : ""
            : ""}
        </p>
      ) : null}

      {showSettings && canManage ? (
        <div className="mt-3">
          <EventRsvpCreateFields
            state={settings}
            onChange={setSettings}
            defaultAudience={event.groupId ? "group" : "church"}
            groupId={event.groupId}
            compact
          />
          <div className="mt-3">
            <EventAttendanceFields state={attendance} onChange={setAttendance} />
          </div>
          <Button className="mt-3" onClick={saveSettings} disabled={busy}>
            {busy ? "Saving…" : "Save RSVP settings"}
          </Button>
        </div>
      ) : null}

      {rsvp?.enabled && rsvp.instructions ? (
        <p className="mt-3 text-sm text-night-700">{rsvp.instructions}</p>
      ) : null}

      {rsvp?.enabled && user && rsvp.canRespond ? (
        <div className="mt-4">
          <div className="flex flex-wrap gap-2">
            {STATUS_OPTIONS.map((status) => {
              const active = rsvp.myStatus === status;
              return (
                <button
                  key={status}
                  type="button"
                  disabled={busy}
                  onClick={() => submitStatus(status)}
                  className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "bg-night-900 text-white"
                      : "bg-white text-night-800 ring-1 ring-night-900/10 hover:bg-sand-100"
                  }`}
                >
                  {eventRsvpStatusLabel(status)}
                </button>
              );
            })}
          </div>
          {rsvp.couplesMode ? (
            <div className="mt-3 space-y-3 rounded-xl bg-white/80 p-3 ring-1 ring-teal-200/80">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={spouseAttending}
                  onChange={(event) => setSpouseAttending(event.target.checked)}
                  className="mt-1"
                />
                <span className="text-sm text-night-800">My spouse is coming (+1)</span>
              </label>
              {spouseAttending ? (
                <label className="block">
                  <span className="text-xs font-semibold text-night-600">Spouse name</span>
                  <input
                    value={spouseName}
                    onChange={(event) => setSpouseName(event.target.value)}
                    placeholder="Spouse's name"
                    className="mt-1 w-full rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
                  />
                </label>
              ) : null}
            </div>
          ) : null}
          <label className="mt-3 block">
            <span className="text-xs font-semibold text-night-600">Optional note</span>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Can bring snacks, need a ride, etc."
              className="mt-1 w-full rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
          </label>
        </div>
      ) : null}

      {rsvp?.enabled && user && !rsvp.canRespond && !rsvp.closed && rsvp.myStatus ? (
        <p className="mt-3 text-sm text-night-700">
          You responded: <strong>{eventRsvpStatusLabel(rsvp.myStatus)}</strong>
        </p>
      ) : null}

      {rsvp?.enabled && rsvp.closed && !rsvp.myStatus ? (
        <p className="mt-3 text-sm text-night-600">RSVP is closed for this event.</p>
      ) : null}

      {rsvp?.enabled && !user ? (
        <p className="mt-3 text-sm text-night-600">Sign in to RSVP for this event.</p>
      ) : null}

      {rsvp?.enabled && rsvp.summary ? (
        <p className="mt-3 text-sm text-night-700">
          {rsvp.summary.going} attending · {rsvp.summary.maybe} maybe · {rsvp.summary.notGoing}{" "}
          can&apos;t go
          {rsvp.summary.capacity
            ? ` · ${rsvp.summary.going}/${rsvp.summary.capacity} spots`
            : ""}
        </p>
      ) : null}

      {rsvp?.enabled && rsvp.roster && rsvp.roster.length > 0 ? (
        <div className="mt-4 border-t border-teal-200/80 pt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-night-500">
            Responses (organizers only)
          </p>
          <ul className="mt-2 space-y-2">
            {rsvp.roster.map((entry) => (
              <li key={entry.userId} className="text-sm text-night-800">
                <span className="font-semibold">{entry.userName}</span>
                <span className="text-night-500"> · {eventRsvpStatusLabel(entry.status)}</span>
                {entry.note ? (
                  <span className="block text-xs text-night-600">&ldquo;{entry.note}&rdquo;</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {rsvp?.enabled && canManage && !rsvp.closed ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={sendReminder} disabled={busy}>
            {busy ? "Sending…" : "Send RSVP reminder"}
          </Button>
        </div>
      ) : null}

      {message ? <p className="mt-3 text-sm text-night-700">{message}</p> : null}
    </div>
  );
}
