"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DEFAULT_CLOSING_SESSION } from "@/lib/upper-room/content";
import type { UpperRoomControlState } from "@/lib/upper-room/schedule";

type Load = {
  control: UpperRoomControlState;
  view: { phase: string; live: { hour: number; segment: string; theme: string } | null };
};

export function UpperRoomAdmin() {
  const [load, setLoad] = useState<Load | null>(null);
  const [notice, setNotice] = useState("");
  const [closingTitle, setClosingTitle] = useState(DEFAULT_CLOSING_SESSION.title);
  const [closingFocus, setClosingFocus] = useState(DEFAULT_CLOSING_SESSION.focus);
  const [closingScriptures, setClosingScriptures] = useState(DEFAULT_CLOSING_SESSION.scriptures.join("\n"));
  const [closingPoints, setClosingPoints] = useState(DEFAULT_CLOSING_SESSION.points.join("\n"));
  const [leaders, setLeaders] = useState<Record<string, { prayer: string; worship: string }>>({});
  const [shift, setShift] = useState(0);
  const [endAt, setEndAt] = useState("");

  async function refresh() {
    const response = await fetch("/api/admin/upper-room", { cache: "no-store" });
    if (!response.ok) {
      setNotice("These controls are available to the Senior Pastor and administrators.");
      return;
    }
    const body = (await response.json()) as Load;
    setLoad(body);
    setLeaders(body.control.leaders ?? {});
    setShift(body.control.shiftMinutes ?? 0);
    if (body.control.closing) {
      setClosingTitle(body.control.closing.title);
      setClosingFocus(body.control.closing.focus);
      setClosingScriptures(body.control.closing.scriptures.join("\n"));
      setClosingPoints(body.control.closing.points.join("\n"));
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function send(body: unknown) {
    setNotice("");
    const response = await fetch("/api/admin/upper-room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setNotice(typeof payload.error === "string" ? payload.error : "The change was not saved.");
      return;
    }
    setNotice("Saved. Member phones will follow this on their next refresh.");
    await refresh();
  }

  return (
    <main className="reading-page reading-prose pb-10 pt-3 text-night-900 dark:text-sand-50">
      <h1 className="font-display text-3xl">Upper Room controls</h1>
      <p className="mt-2 text-sm">Preview the guide, assign leaders, and adjust tonight’s live schedule. Ordinary members cannot use this page.</p>
      <p className="mt-3"><Link className="font-semibold underline" href="/upper-room">Open the prayer guide</Link></p>
      {load?.view.live ? <p className="mt-3">Live now: Hour {load.view.live.hour}, {load.view.live.segment}. {load.view.live.theme}</p> : <p className="mt-3">Status: {load?.view.phase ?? "Loading"}</p>}
      {notice ? <p className="mt-3" role="status">{notice}</p> : null}

      <section className="mt-6 space-y-3">
        <h2 className="text-xl">Leaders</h2>
        {[1, 2, 3, 4, 5, 6, 7].map((hour) => (
          <div key={hour} className="grid gap-2 rounded-xl bg-white p-3 dark:bg-night-900 sm:grid-cols-2">
            <label className="text-sm">Hour {hour} prayer leader
              <input className="mt-1 w-full rounded-lg border px-3 py-2" value={leaders[String(hour)]?.prayer ?? ""} onChange={(event) => setLeaders((current) => ({ ...current, [String(hour)]: { prayer: event.target.value, worship: current[String(hour)]?.worship ?? "" } }))} />
            </label>
            <label className="text-sm">Hour {hour} worship leader
              <input className="mt-1 w-full rounded-lg border px-3 py-2" value={leaders[String(hour)]?.worship ?? ""} onChange={(event) => setLeaders((current) => ({ ...current, [String(hour)]: { prayer: current[String(hour)]?.prayer ?? "", worship: event.target.value } }))} />
            </label>
            <button type="button" className="min-h-11 rounded-xl bg-[#10264a] px-3 text-sm font-semibold text-white sm:col-span-2" onClick={() => void send({ type: "leaders", hour, prayer: leaders[String(hour)]?.prayer ?? "", worship: leaders[String(hour)]?.worship ?? "" })}>Save hour {hour} leaders</button>
          </div>
        ))}
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-xl">Live schedule</h2>
        <label className="block text-sm">Shift every session by minutes
          <input className="mt-1 w-full rounded-lg border px-3 py-2" type="number" value={shift} onChange={(event) => setShift(Number(event.target.value))} />
        </label>
        <button type="button" className="min-h-11 rounded-xl border px-4 font-semibold" onClick={() => void send({ type: "shift", minutes: shift })}>Save timing shift</button>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="min-h-11 rounded-xl bg-[#10264a] px-4 font-semibold text-white" onClick={() => void send({ type: "advance" })}>Advance to the next session</button>
          <button type="button" className="min-h-11 rounded-xl border px-4 font-semibold" onClick={() => void send({ type: "extend", minutes: 10 })}>Extend this session 10 minutes</button>
          <button type="button" className="min-h-11 rounded-xl border px-4 font-semibold" onClick={() => void send({ type: "end" })}>End the meeting now</button>
          <button type="button" className="min-h-11 rounded-xl border px-4 font-semibold" onClick={() => void send({ type: "archive" })}>Archive now</button>
          <button type="button" className="min-h-11 rounded-xl border px-4 font-semibold" onClick={() => void send({ type: "resume" })}>Return to the schedule</button>
        </div>
        <label className="block text-sm">End later, Denver date and time
          <input className="mt-1 w-full rounded-lg border px-3 py-2" type="datetime-local" value={endAt} onChange={(event) => setEndAt(event.target.value)} />
        </label>
        <button type="button" className="min-h-11 rounded-xl border px-4 font-semibold" onClick={() => void send({ type: "end", at: endAt ? new Date(endAt).toISOString() : null })}>Save a later ending time</button>
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-xl">Seventh closing session</h2>
        <p className="text-sm">The original six sessions stay unchanged. Only this closing session can be edited.</p>
        <label className="block text-sm">Title
          <textarea className="mt-1 w-full rounded-lg border px-3 py-2" rows={3} value={closingTitle} onChange={(event) => setClosingTitle(event.target.value)} />
        </label>
        <label className="block text-sm">Focus
          <textarea className="mt-1 w-full rounded-lg border px-3 py-2" rows={3} value={closingFocus} onChange={(event) => setClosingFocus(event.target.value)} />
        </label>
        <label className="block text-sm">Scriptures, one each line
          <textarea className="mt-1 w-full rounded-lg border px-3 py-2" rows={5} value={closingScriptures} onChange={(event) => setClosingScriptures(event.target.value)} />
        </label>
        <label className="block text-sm">Prayer points, one each line
          <textarea className="mt-1 w-full rounded-lg border px-3 py-2" rows={8} value={closingPoints} onChange={(event) => setClosingPoints(event.target.value)} />
        </label>
        <button type="button" className="min-h-11 rounded-xl bg-[#10264a] px-4 font-semibold text-white" onClick={() => void send({ type: "closing", title: closingTitle, focus: closingFocus, scriptures: closingScriptures, points: closingPoints })}>Save closing session</button>
      </section>
    </main>
  );
}
