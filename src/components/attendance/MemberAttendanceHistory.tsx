"use client";

import { useEffect, useState } from "react";

type History = {
  last: { serviceDateKey: string; checkedInAt: string; source: string } | null;
  yearCount: number;
  recent: { id: string; serviceDateKey: string; source: string }[];
  months: { month: string; count: number }[];
  note: string;
};

export function MemberAttendanceHistory({ userId, admin = false }: { userId?: string; admin?: boolean }) {
  const [history, setHistory] = useState<History | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const path = admin && userId
      ? `/api/admin/attendance?view=history&userId=${encodeURIComponent(userId)}`
      : "/api/attendance/history";
    void fetch(path, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          setHidden(true);
          return;
        }
        setHistory(await response.json());
      })
      .catch(() => setHidden(true));
  }, [admin, userId]);

  if (hidden || !history) return null;

  return (
    <section className="mt-6 rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
      <h2 className="font-display text-xl text-night-900 dark:text-sand-50">Attendance</h2>
      <p className="mt-2 text-sm text-night-600 dark:text-sand-300">{history.note}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <p className="text-base text-night-800 dark:text-sand-100">
          <span className="block text-sm text-night-600 dark:text-sand-300">Last recorded attendance</span>
          <strong>{history.last ? history.last.serviceDateKey : "None recorded"}</strong>
          {history.last?.source === "manual" ? " Manual entry" : ""}
        </p>
        <p className="text-base text-night-800 dark:text-sand-100">
          <span className="block text-sm text-night-600 dark:text-sand-300">Recorded this year</span>
          <strong className="font-display text-3xl">{history.yearCount}</strong>
        </p>
      </div>
      <h3 className="mt-4 text-base font-semibold text-night-900 dark:text-sand-50">Recent services</h3>
      {history.recent.length ? history.recent.map((row) => (
        <p key={row.id} className="mt-2 text-base text-night-800 dark:text-sand-100">
          {row.serviceDateKey} {row.source === "manual" ? "Manual entry" : "Location verified"}
        </p>
      )) : <p className="mt-2 text-base text-night-600 dark:text-sand-300">No recorded services yet.</p>}
      <h3 className="mt-4 text-base font-semibold text-night-900 dark:text-sand-50">Monthly history</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {history.months.map((month) => (
          <p key={month.month} className="rounded-full bg-sand-100 px-3 py-2 text-sm text-night-800 dark:bg-white/10 dark:text-sand-100">{month.month} {month.count}</p>
        ))}
      </div>
    </section>
  );
}
