"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { birthdayReminderVisible } from "@/lib/birthday-center";

export function BirthdayProfileReminder() {
  const { user, loading } = useAuth();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!user) {
      setMissing(false);
      return;
    }
    let cancelled = false;
    void fetch("/api/birthday", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!cancelled) setMissing(Boolean(response.ok && birthdayReminderVisible(payload?.birthday)));
      })
      .catch(() => {
        if (!cancelled) setMissing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading || !user || !missing) return null;

  return (
    <p className="mx-auto mb-4 max-w-3xl rounded-xl bg-sand-100 px-4 py-3 text-sm text-night-800 ring-1 ring-night-900/10 dark:bg-night-800 dark:text-sand-100 dark:ring-white/10">
      Add your birth month and day to finish your profile.{" "}
      <Link className="font-semibold underline" href="/profile#birthday">Update profile</Link>
    </p>
  );
}
