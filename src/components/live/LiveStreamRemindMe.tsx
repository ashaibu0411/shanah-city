"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import type { NotificationPrefs } from "@/lib/auth-types";
import type { LiveStreamSchedule } from "@/lib/live-schedule-types";

type LiveStreamRemindMeProps = {
  schedule?: LiveStreamSchedule | null;
  compact?: boolean;
};

const defaultPrefs: NotificationPrefs = {
  pushEnabled: true,
  devotions: true,
  messages: true,
  groupChat: true,
  announcements: true,
  worship: true,
  kids: true,
};

export function LiveStreamRemindMe({ schedule, compact }: LiveStreamRemindMeProps) {
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    void fetch("/api/push", { credentials: "include" })
      .then((response) => response.json())
      .then((data) => {
        const prefs = (data.preferences ?? defaultPrefs) as NotificationPrefs;
        const hasLivePrefs = Boolean(prefs.worship && prefs.announcements);
        setReady(hasLivePrefs && Boolean(data.subscribed));
        setSubscribed(Boolean(data.subscribed));
      })
      .catch(() => undefined);
  }, [user]);

  if (!schedule) return null;

  async function enableReminders() {
    if (!user) return;
    setBusy(true);
    setMessage(null);
    try {
      const statusResponse = await fetch("/api/push", { credentials: "include" });
      const status = await statusResponse.json();
      const prefs = { ...(status.preferences ?? defaultPrefs), worship: true, announcements: true, pushEnabled: true };
      await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "preferences", ...prefs }),
      });
      if (!status.subscribed) {
        setMessage("Live alerts are on — enable push in Profile to get reminded on this device.");
        setReady(true);
        setBusy(false);
        return;
      }
      setReady(true);
      setSubscribed(true);
      setMessage("We’ll notify you when we go live.");
    } catch {
      setMessage("Could not save reminder preferences. Try again from Profile.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return null;

  if (!user) {
    return (
      <p className={`text-xs text-white/80 ${compact ? "mt-2" : "mt-3"}`}>
        <Link href="/sign-in" className="font-semibold text-gold-300 underline decoration-gold-300/50">
          Sign in
        </Link>{" "}
        to get a reminder before we go live.
      </p>
    );
  }

  return (
    <div className={compact ? "mt-2" : "mt-3"}>
      {ready ? (
        <p className="text-xs font-semibold text-sand-100">
          {subscribed ? "Reminders on for live worship." : "Preferences saved — enable push in Profile for this device."}
        </p>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void enableReminders()}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-night-900 shadow-lg transition active:scale-[0.98] disabled:opacity-70"
        >
          {busy ? "Saving…" : "Remind me"}
        </button>
      )}
      {message ? <p className="mt-1.5 text-[11px] text-white/75">{message}</p> : null}
      {!subscribed && ready ? (
        <Link href="/profile" className="mt-1 inline-block text-[11px] font-semibold text-gold-300 underline">
          Open notification settings →
        </Link>
      ) : null}
    </div>
  );
}