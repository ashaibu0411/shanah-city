"use client";

import { useCallback, useEffect, useState } from "react";

type ProgramView = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  effectiveEndDate: string;
  status: "upcoming" | "active" | "archived";
  allowsNotifications: boolean;
  href: string;
};

export function AdminPrayerFastingPrograms() {
  const [programs, setPrograms] = useState<ProgramView[]>([]);
  const [extendDates, setExtendDates] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/prayer-fasting-programs");
    const data = await response.json();
    if (response.ok) setPrograms(Array.isArray(data.programs) ? data.programs : []);
  }, []);

  useEffect(() => {
    void load().catch(() => setMessage("Could not load fasting programs."));
  }, [load]);

  async function act(programId: string, action: string, endDate?: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/prayer-fasting-programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programId, action, endDate }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not update.");
      await load();
      setMessage(
        action === "archive"
          ? "Program archived. Homepage promos and program reminders are off."
          : action === "restore"
            ? "Program restored for its remaining or extended window."
            : "Program schedule updated.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-night-900/8">
      <h2 className="text-lg font-semibold text-night-950">Fasting &amp; prayer programs</h2>
      <p className="mt-1 text-sm text-night-600">
        Archive, restore, or extend a program. Archived programs cannot promote on the homepage or
        send dedicated reminders. Shift Your Morning/Evening and daily devotionals stay separate.
      </p>
      <ul className="mt-4 grid gap-4">
        {programs.map((program) => (
          <li key={program.id} className="rounded-xl border border-night-900/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-night-500">
              {program.status} · notifications {program.allowsNotifications ? "on" : "off"}
            </p>
            <p className="mt-1 font-semibold">{program.title}</p>
            <p className="text-sm text-night-600">
              {program.startDate} → {program.effectiveEndDate}
              {program.effectiveEndDate !== program.endDate ? ` (extended from ${program.endDate})` : ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {program.status !== "archived" ? (
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-full bg-night-950 px-4 py-2 text-sm font-semibold text-white"
                  onClick={() => void act(program.id, "archive")}
                >
                  Archive now
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-full bg-[#122c54] px-4 py-2 text-sm font-semibold text-white"
                  onClick={() => void act(program.id, "restore")}
                >
                  Restore
                </button>
              )}
              <input
                type="date"
                className="rounded-xl border border-night-900/15 px-3 py-2 text-sm"
                value={extendDates[program.id] ?? program.effectiveEndDate}
                onChange={(event) =>
                  setExtendDates((prev) => ({ ...prev, [program.id]: event.target.value }))
                }
              />
              <button
                type="button"
                disabled={busy}
                className="rounded-full border border-night-900/15 px-4 py-2 text-sm font-semibold"
                onClick={() => void act(program.id, "extend", extendDates[program.id] ?? program.effectiveEndDate)}
              >
                Extend end date
              </button>
              {program.effectiveEndDate !== program.endDate ? (
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-full border border-night-900/15 px-4 py-2 text-sm font-semibold"
                  onClick={() => void act(program.id, "clear-extension")}
                >
                  Clear extension
                </button>
              ) : null}
              <a href={program.href} className="rounded-full px-4 py-2 text-sm font-semibold underline">
                Open guide
              </a>
            </div>
          </li>
        ))}
      </ul>
      {message ? <p className="mt-3 text-sm text-night-600">{message}</p> : null}
    </section>
  );
}
