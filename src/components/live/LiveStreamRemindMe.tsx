"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import type { LiveStreamSchedule } from "@/lib/live-schedule-types";

export function LiveStreamRemindMe({ schedule }: { schedule: LiveStreamSchedule }) {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState<{ saved: boolean; pushReady: boolean }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const url = `/api/live/reminder?scheduleId=${encodeURIComponent(schedule.id)}`;

  useEffect(() => {
    if (!user?.id) return;
    const controller = new AbortController();
    setMessage("");
    void fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        setStatus(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage("Could not load your reminder.");
      });
    return () => controller.abort();
  }, [url, user?.id, attempt]);

  async function toggleReminder() {
    if (!status || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(url, { method: status.saved ? "DELETE" : "PUT" });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || "Could not update your reminder.");
        return;
      }
      setStatus({ ...status, saved: result.saved });
      setMessage(result.saved ? "Reminder saved." : "Reminder canceled.");
    } catch {
      setMessage("Could not update your reminder. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return null;
  if (!user) {
    return (
      <p className="mt-2 text-sm text-white">
        <Link href="/sign-in" className="font-semibold text-gold-300 underline">Sign in</Link> to set a reminder.
      </p>
    );
  }

  return (
    <div className="mt-2">
      {status || message ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => status ? void toggleReminder() : setAttempt(attempt + 1)}
          className="min-h-11 rounded-lg bg-sand-50 px-4 text-sm font-semibold text-night-900 disabled:opacity-70"
        >
          {busy ? "Saving…" : !status ? "Retry" : status.saved ? "Cancel reminder" : "Remind me"}
        </button>
      ) : null}
      {message ? <p role="status" className="mt-1 text-xs text-white">{message}</p> : null}
      {status?.saved && !status.pushReady ? (
        <p className="mt-1 text-xs text-white">
          Enable device push in <Link href="/profile" className="font-semibold text-gold-300 underline">Profile</Link> to receive your reminder.
        </p>
      ) : null}
    </div>
  );
}
