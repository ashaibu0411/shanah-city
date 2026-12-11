"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { PageHeader } from "@/components/ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function BirthdayCenter() {
  const { user, loading } = useAuth();
  const [month, setMonth] = useState("1");
  const [day, setDay] = useState("1");
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!user) return;
    void fetch("/api/birthday", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (response.ok && payload?.birthday) {
          setMonth(String(payload.birthday.month));
          setDay(String(payload.birthday.day));
        }
      })
      .finally(() => setReady(true));
  }, [user]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setNote("");
    const response = await fetch("/api/birthday", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month: Number(month), day: Number(day) }),
    });
    const payload = await response.json().catch(() => null);
    setNote(response.ok ? "Saved. Celebrations are not published yet." : payload?.error || "Could not save.");
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6">
      <PageHeader
        backHref="/profile"
        backLabel="Profile"
        title="Birthday Celebration"
        description="Add the month and day you were born. Shanah City will not publish birthdays until January 1, 2027."
      />
      {loading ? <p className="mt-6 text-sm text-night-600 dark:text-sand-300">Loading your profile</p> : null}
      {!loading && !user ? (
        <p className="mt-6 text-sm text-night-700 dark:text-sand-200">
          <Link className="font-semibold underline" href="/sign-in?next=/birthday">Sign in</Link> to save your birthday.
        </p>
      ) : null}
      {user ? (
        <form className="mt-6 grid gap-4" onSubmit={(event) => void save(event)}>
          <label className="text-sm font-semibold text-night-800 dark:text-sand-100">Month
            <select className="mt-1 block min-h-11 w-full rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" value={month} onChange={(event) => setMonth(event.target.value)}>
              {MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-night-800 dark:text-sand-100">Day
            <input className="mt-1 block min-h-11 w-full rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" inputMode="numeric" min={1} max={31} value={day} onChange={(event) => setDay(event.target.value)} />
          </label>
          <button className="min-h-11 rounded-full bg-night-900 px-4 font-semibold text-sand-50 dark:bg-sand-50 dark:text-night-900" type="submit" disabled={!ready}>Save birthday</button>
          <p className="text-sm text-night-600 dark:text-sand-300" role="status">{note || "Only you can see this until celebrations open. The year is not collected."}</p>
        </form>
      ) : null}
    </div>
  );
}
