"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCountdown, resolveUpperRoom, UPPER_ROOM_GUIDE_PATH } from "@/lib/upper-room/schedule";

type Snapshot = {
  phase: "before" | "live" | "archived";
  start: string;
  live: { hour: number; segment: "prayer" | "worship"; theme: string; nextAt: string; nextLabel: string } | null;
  serverNow: string;
};

export function UpperRoomHomeCard() {
  const [remote, setRemote] = useState<Snapshot | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    let stopped = false;
    async function load() {
      try {
        const response = await fetch("/api/upper-room", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as Snapshot;
        if (!stopped) {
          setRemote(body);
          setNow(new Date(body.serverNow));
        }
      } catch {
        /* Local Denver schedule remains visible. */
      }
    }
    setMounted(true);
    void load();
    const poll = window.setInterval(() => void load(), 20000);
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      stopped = true;
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, []);

  const local = resolveUpperRoom(now);
  const phase = remote?.phase ?? local.phase;
  const live = remote?.live ?? local.live;
  const start = remote?.start ?? local.start;
  if (phase === "archived") return null;

  return (
    <section className="rounded-2xl bg-[#10264a] px-4 py-4 text-white" aria-label="Upper Room prayer chain">
      <p className="text-xs font-semibold !text-[#e7c98a]">Day 12 · Fasting and Praying into 2027</p>
      <h2 className="mt-1 font-display text-2xl !text-white">Upper Room prayer chain</h2>
      {phase === "before" ? (
        <p className="mt-2 text-sm !text-[#f4efe4]">Begins tonight at 6:00 PM Denver time.{mounted ? ` ${formatCountdown(start, now)}` : ""}</p>
      ) : live ? (
        <>
          <p className="mt-2 text-sm font-semibold !text-[#e7c98a]">{live.segment === "worship" ? "Worship session" : "Live prayer chain"}</p>
          <p className="mt-1 !text-white">Hour {live.hour} · {live.theme}</p>
          <p className="mt-1 text-sm !text-[#f4efe4]">{live.nextLabel}{mounted ? ` in ${formatCountdown(live.nextAt, now)}` : ""}</p>
        </>
      ) : null}
      <Link href={UPPER_ROOM_GUIDE_PATH} className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#fbf7ef] px-4 font-semibold !text-[#10264a]">
        Open prayer guide
      </Link>
    </section>
  );
}
