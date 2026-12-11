"use client";

import { useEffect, useMemo, useState } from "react";
import { celebrationInitials } from "@/lib/birthday-center";
import {
  BIRTHDAY_INFORMATION_SOURCES,
  birthdayDirectoryStatus,
  birthdayEntryMessage,
  birthdaySourceLabel,
  daysInBirthdayMonth,
  filterBirthdayDirectory,
  formatBirthdayLabel,
  nextMissingBirthdayId,
  planAdministrativeBirthday,
  type BirthdayDirectoryFilter,
} from "@/lib/birthday-admin-entry";
import { BIRTHDAY_MONTHS } from "@/lib/birthday-center";

const portraitCache = new Map<string, string>();

export type BirthdayDirectoryRow = {
  userId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  campusId: string;
  participationType: string;
  standing: string;
  month: number | null;
  day: number | null;
  isMinor: boolean;
  guardianConsent: boolean;
  privacyException: boolean;
  notifyInApp?: boolean;
  informationSource?: string | null;
};

type RecordResult = {
  ok: boolean;
  code?: string;
  error?: string;
  month?: number;
  day?: number;
};

function MemberPortrait({ userId, name }: { userId: string; name: string }) {
  const initials = celebrationInitials(name);
  const [liveUrl, setLiveUrl] = useState<string | null>(portraitCache.get(userId) ?? null);
  const [liveFailed, setLiveFailed] = useState(false);

  useEffect(() => {
    if (portraitCache.has(userId)) return;
    const controller = new AbortController();
    let cancelled = false;
    void fetch(`/api/profile/avatar?userId=${encodeURIComponent(userId)}`, { signal: controller.signal })
      .then(async (response) => {
        const type = response.headers.get("content-type") ?? "";
        if (!response.ok || !type.startsWith("image/")) throw new Error("No profile photo.");
        return response.blob();
      })
      .then((blob) => {
        if (cancelled || !blob.type.startsWith("image/") || blob.size < 32) return;
        const objectUrl = URL.createObjectURL(blob);
        portraitCache.set(userId, objectUrl);
        setLiveUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setLiveFailed(true);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [userId]);

  if (liveUrl && !liveFailed) {
    return <img src={liveUrl} alt="" className="h-10 w-10 rounded-full object-cover ring-2 ring-[#c9a66b]" />;
  }
  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e7c98a] font-display text-sm font-semibold text-[#10264a] ring-2 ring-[#c9a66b]" aria-hidden>
      {initials}
    </div>
  );
}

export function BirthdayDirectory({
  people,
  onRecord,
}: {
  people: BirthdayDirectoryRow[];
  onRecord: (input: { userId: string; month: number; day: number; informationSource: string; confirmCorrection?: boolean }) => Promise<RecordResult>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<BirthdayDirectoryFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [source, setSource] = useState("");
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [intent, setIntent] = useState<"save" | "next">("save");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const filtered = useMemo(() => filterBirthdayDirectory(people, query, filter), [people, query, filter]);
  const dayCount = daysInBirthdayMonth(Number(month));

  function open(person: BirthdayDirectoryRow) {
    const recorded = birthdayDirectoryStatus(person.month, person.day) === "completed" && person.month && person.day;
    setEditingId(person.userId);
    setMonth(recorded ? String(person.month) : "");
    setDay(recorded ? String(person.day) : "");
    setSource(person.informationSource ?? "");
    setNeedsConfirm(false);
    setError("");
  }

  async function submit(nextIntent: "save" | "next", confirmed = false) {
    const person = people.find((item) => item.userId === editingId);
    if (!person) return;
    const plan = planAdministrativeBirthday({
      participationType: person.participationType,
      campusId: person.campusId,
      current: person.month && person.day
        ? {
            month: person.month,
            day: person.day,
            privacyException: person.privacyException,
            isMinor: person.isMinor,
            guardianConsent: person.guardianConsent,
            notifyInApp: Boolean(person.notifyInApp),
            informationSource: person.informationSource,
          }
        : null,
      month: Number(month),
      day: Number(day),
      informationSource: source,
      confirmCorrection: confirmed,
    });
    if (!plan.ok) {
      setIntent(nextIntent);
      setNeedsConfirm(plan.reason === "confirm_correction");
      setError(birthdayEntryMessage(plan.reason, "previous" in plan ? plan.previous : undefined, { month: Number(month), day: Number(day) }));
      return;
    }
    setSaving(true);
    setError("");
    const result = await onRecord({
      userId: person.userId,
      month: Number(month),
      day: Number(day),
      informationSource: source,
      confirmCorrection: confirmed,
    });
    setSaving(false);
    if (!result.ok) {
      setIntent(nextIntent);
      setNeedsConfirm(result.code === "confirm_correction");
      setError(result.error || "Could not save this birthday.");
      return;
    }
    if (nextIntent === "next") {
      const nextId = nextMissingBirthdayId(filtered, person.userId);
      const next = people.find((item) => item.userId === nextId);
      if (next) {
        open(next);
        return;
      }
    }
    setEditingId(null);
    setNeedsConfirm(false);
  }

  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-semibold">Member directory</h2>
      <p className="max-w-2xl text-sm leading-relaxed text-night-700 dark:text-sand-200">
        Enter a birth month and day only from verified church records, the member&apos;s own confirmation, or verified administrative records.
        The year is not collected. Saving writes the birthday onto that member&apos;s profile.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Birthday record filters">
        {([
          ["all", "All members"],
          ["missing", "Missing birthdays"],
          ["completed", "Completed birthdays"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${filter === id ? "bg-night-900 text-sand-50 dark:bg-sand-50 dark:text-night-900" : "bg-white text-night-900 ring-1 ring-night-900/10 dark:bg-night-900 dark:text-sand-50 dark:ring-white/10"}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="block text-sm font-semibold">Search members
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name, email, or phone"
          className="mt-1 min-h-11 w-full rounded-xl border border-night-900/15 bg-transparent px-3 font-normal dark:border-white/15"
        />
      </label>
      {filtered.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No members match this search.</p> : null}
      <ul className="divide-y divide-night-900/10 rounded-2xl bg-white ring-1 ring-night-900/10 dark:divide-white/10 dark:bg-night-900 dark:ring-white/10">
        {filtered.map((person) => {
          const recorded = birthdayDirectoryStatus(person.month, person.day) === "completed" && person.month && person.day;
          const openForm = editingId === person.userId;
          return (
            <li key={person.userId} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <MemberPortrait userId={person.userId} name={person.name} />
                  <div className="min-w-0">
                    <p className="font-semibold">{person.name}</p>
                    <p className="text-sm text-night-600 dark:text-sand-300">
                      {recorded ? `Birthday recorded, ${formatBirthdayLabel(person.month!, person.day!)}` : "Birthday missing"}
                      {person.standing !== "active" ? `, ${person.standing}` : ""}
                    </p>
                    {person.email || person.phone ? (
                      <p className="truncate text-sm text-night-600 dark:text-sand-300">{[person.email, person.phone].filter(Boolean).join(", ")}</p>
                    ) : null}
                  </div>
                </div>
                <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold underline" onClick={() => openForm ? setEditingId(null) : open(person)}>
                  {recorded ? "Edit birthday" : "Add birthday"}
                </button>
              </div>
              {openForm ? (
                <form
                  className="mt-3 grid gap-3 sm:grid-cols-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void submit(intent);
                  }}
                >
                  <label className="text-sm font-semibold">Birth month
                    <select className="mt-1 min-h-11 w-full rounded-xl border border-night-900/15 bg-transparent px-3 font-normal dark:border-white/15" value={month} onChange={(event) => { setMonth(event.target.value); setDay(""); setNeedsConfirm(false); }} required>
                      <option value="">Month</option>
                      {BIRTHDAY_MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">Birth day
                    <select className="mt-1 min-h-11 w-full rounded-xl border border-night-900/15 bg-transparent px-3 font-normal dark:border-white/15" value={day} onChange={(event) => { setDay(event.target.value); setNeedsConfirm(false); }} required>
                      <option value="">Day</option>
                      {Array.from({ length: dayCount }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">Information source
                    <select className="mt-1 min-h-11 w-full rounded-xl border border-night-900/15 bg-transparent px-3 font-normal dark:border-white/15" value={source} onChange={(event) => { setSource(event.target.value); setNeedsConfirm(false); }} required>
                      <option value="">Where was this verified?</option>
                      {BIRTHDAY_INFORMATION_SOURCES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </label>
                  {person.privacyException ? <p className="text-sm text-night-700 sm:col-span-3 dark:text-sand-200">This privacy exception stays in place.</p> : null}
                  {person.isMinor && !person.guardianConsent ? <p className="text-sm text-night-700 sm:col-span-3 dark:text-sand-200">Guardian permission is still required before a celebration.</p> : null}
                  {recorded && person.informationSource ? <p className="text-sm text-night-600 sm:col-span-3 dark:text-sand-300">Current source: {birthdaySourceLabel(person.informationSource)}</p> : null}
                  {error ? <p className="text-sm text-rose-700 sm:col-span-3" role="alert">{error}</p> : null}
                  <div className="flex flex-wrap gap-2 sm:col-span-3">
                    {needsConfirm ? (
                      <button type="button" className="min-h-11 rounded-full bg-night-900 px-4 text-sm font-semibold text-sand-50 disabled:opacity-60 dark:bg-sand-50 dark:text-night-900" disabled={saving} onClick={() => void submit(intent, true)}>
                        Confirm correction
                      </button>
                    ) : (
                      <>
                        <button type="button" className="min-h-11 rounded-full bg-night-900 px-4 text-sm font-semibold text-sand-50 disabled:opacity-60 dark:bg-sand-50 dark:text-night-900" disabled={saving} onClick={() => void submit("save")}>
                          Save birthday
                        </button>
                        <button type="button" className="min-h-11 rounded-full px-4 text-sm font-semibold underline disabled:opacity-60" disabled={saving} onClick={() => void submit("next")}>
                          Save and add next
                        </button>
                      </>
                    )}
                  </div>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
