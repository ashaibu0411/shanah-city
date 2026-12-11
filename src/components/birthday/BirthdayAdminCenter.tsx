"use client";

import { useEffect, useMemo, useState } from "react";
import { BirthdayCelebrationCard } from "@/components/birthday/BirthdayCelebrationCard";
import { BIRTHDAY_HEADING, BIRTHDAY_INVITATION, BIRTHDAY_MONTHS } from "@/lib/birthday-center";

type Person = {
  userId: string;
  name: string;
  campusId: string;
  participationType: string;
  standing: string;
  month: number | null;
  day: number | null;
  shareInCommunity: boolean;
  notifyInApp: boolean;
  isMinor: boolean;
  guardianConsent: boolean;
  privacyException: boolean;
  eligible: boolean;
  reason: string;
  celebrationDate: string | null;
};

type Snapshot = {
  today: string;
  publishing: boolean;
  paused: boolean;
  policy: string;
  templates: { id: string; body: string; active: boolean }[];
  people: Person[];
  stats: { members: number; localMembers: number; withBirthday: number; missingBirthday: number; privacyExceptions: number; eligible: number };
  celebrations: { id: string; displayName: string; year: number; status: string; reason: string | null }[];
  audits: { id: string; action: string; detail: string; createdAt: string }[];
};

const sampleSnapshot = (): Snapshot => ({
  today: "2026-12-10",
  publishing: false,
  paused: false,
  policy: "march-1",
  templates: [
    { id: "m01", body: "May the Lord bless you and keep you, and give you peace in this new year of life.", active: true },
  ],
  people: [
    { userId: "local", name: "Ama Boateng", campusId: "colorado", participationType: "member", standing: "active", month: 12, day: 10, shareInCommunity: true, notifyInApp: true, isMinor: false, guardianConsent: false, privacyException: false, eligible: true, reason: "eligible", celebrationDate: "2026-12-10" },
    { userId: "missing", name: "Kwame Mensah", campusId: "colorado", participationType: "member", standing: "active", month: null, day: null, shareInCommunity: false, notifyInApp: false, isMinor: false, guardianConsent: false, privacyException: false, eligible: false, reason: "missing_birthday", celebrationDate: null },
  ],
  stats: { members: 2, localMembers: 2, withBirthday: 1, missingBirthday: 1, privacyExceptions: 0, eligible: 1 },
  celebrations: [],
  audits: [{ id: "a1", action: "preview", detail: "Previewed Ama Boateng.", createdAt: "2026-12-10T14:00:00.000Z" }],
});

export function BirthdayAdminCenter({ sample = false }: { sample?: boolean }) {
  const [data, setData] = useState<Snapshot | null>(sample ? sampleSnapshot() : null);
  const [note, setNote] = useState(sample ? "Sample records. Nothing is published." : "");
  const [preview, setPreview] = useState<{ name: string; message: string; invitation: string } | null>(
    sample
      ? { name: "Ama Boateng", message: sampleSnapshot().templates[0].body, invitation: BIRTHDAY_INVITATION }
      : null,
  );
  const [month, setMonth] = useState("12");

  useEffect(() => {
    if (sample) return;
    void fetch("/api/admin/birthdays", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) setNote(payload.error || "Could not open the center.");
        else setData(payload);
      })
      .catch(() => setNote("Could not open the center."));
  }, [sample]);

  async function post(body: Record<string, unknown>) {
    if (sample) {
      setNote("Sample only. This was not saved and nothing was published.");
      return;
    }
    const response = await fetch("/api/admin/birthdays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    setNote(response.ok ? "Saved. Celebrations are not emailed or texted." : payload?.error || payload?.blocked || "Could not save.");
    if (body.action === "preview" && payload?.card) setPreview(payload.card);
    if (response.ok && body.action !== "preview") {
      const next = await fetch("/api/admin/birthdays", { cache: "no-store" }).then((item) => item.json());
      if (next.people) setData(next);
    }
  }

  const calendar = useMemo(() => {
    if (!data) return [];
    return data.people.filter((person) => person.month === Number(month));
  }, [data, month]);

  if (!data) return <p className="text-sm text-night-600 dark:text-sand-300">{note || "Loading the Birthday Celebration Center"}</p>;

  const todayPeople = data.people.filter((person) => person.celebrationDate === data.today);
  const upcoming = data.people.filter((person) => person.celebrationDate && person.celebrationDate > data.today).slice(0, 12);

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 pb-28 text-night-900 dark:text-sand-50">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-night-600 dark:text-sand-300">Senior Pastor and authorized administrators</p>
        <h1 className="font-display text-3xl font-semibold">Birthday Celebration Center</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-night-700 dark:text-sand-200">
          Verified, active adult Aurora members are celebrated automatically on the private Community page at 7:00 AM Denver time.
          International, online, and guest connections are not included. Minors need guardian permission recorded here.
          A privacy exception is confidential and is recorded only after a member asks the church office.
          {data.publishing ? " The launch date has passed." : " Nothing is published until January 1, 2027."}
          {data.paused ? " Automation is paused." : ""}
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["With a birthday", data.stats.withBirthday],
          ["Missing birthday", data.stats.missingBirthday],
          ["Eligible to celebrate", data.stats.eligible],
          ["Privacy exceptions", data.stats.privacyExceptions],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-night-900/10 dark:bg-night-900 dark:ring-white/10">
            <p className="text-sm text-night-600 dark:text-sand-300">{label}</p>
            <p className="font-display text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Today and upcoming</h2>
        <PersonList people={todayPeople} empty="No birthdays fall on today." onPreview={(userId) => void post({ action: "preview", userId })} onPublish={(userId) => void post({ action: "publish", userId })} onPrivacy={(userId, exception) => void post({ action: "privacy", userId, exception })} onGuardian={(userId, consent) => void post({ action: "guardian", userId, consent })} />
        <PersonList people={upcoming} empty="No later birthdays are on file." onPreview={(userId) => void post({ action: "preview", userId })} onPrivacy={(userId, exception) => void post({ action: "privacy", userId, exception })} onGuardian={(userId, consent) => void post({ action: "guardian", userId, consent })} />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-xl font-semibold">Month</h2>
          <label className="text-sm font-semibold">Calendar month
            <select className="ml-2 min-h-11 rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" value={month} onChange={(event) => setMonth(event.target.value)}>
              {BIRTHDAY_MONTHS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
            </select>
          </label>
        </div>
        <PersonList people={calendar} empty="No birthdays in this month." onPreview={(userId) => void post({ action: "preview", userId })} onPrivacy={(userId, exception) => void post({ action: "privacy", userId, exception })} onGuardian={(userId, consent) => void post({ action: "guardian", userId, consent })} />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Missing birthdays</h2>
        <PersonList people={data.people.filter((person) => !person.month || !person.day).slice(0, 20)} empty="Every profile in this list has a month and day." />
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">February 29 and automation</h2>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm font-semibold">February 29
            <select className="ml-2 min-h-11 rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" value={data.policy} onChange={(event) => void post({ action: "operations", policy: event.target.value })}>
              <option value="march-1">Celebrate on March 1</option>
              <option value="february-28">Celebrate on February 28</option>
              <option value="skip">Skip non-leap years</option>
            </select>
          </label>
          <button type="button" className="min-h-11 rounded-full bg-night-900 px-4 text-sm font-semibold text-sand-50 dark:bg-sand-50 dark:text-night-900" onClick={() => void post({ action: "operations", paused: !data.paused })}>
            {data.paused ? "Resume automation" : "Pause automation"}
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Celebration messages</h2>
        {data.templates.map((template) => (
          <TemplateRow key={template.id} template={template} onSave={(body) => void post({ action: "template", id: template.id, body })} />
        ))}
      </section>

      {preview ? (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold">Preview</h2>
          <p className="text-sm text-night-600 dark:text-sand-300">{BIRTHDAY_HEADING} A preview is not a Community post.</p>
          <BirthdayCelebrationCard name={preview.name} message={preview.message} invitation={preview.invitation} />
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="font-display text-xl font-semibold">History</h2>
        {data.celebrations.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No celebrations have been published.</p> : null}
        {data.celebrations.map((row) => (
          <p key={row.id} className="text-sm">{row.displayName} · {row.year} · {row.status}{row.reason ? ` · ${row.reason}` : ""}</p>
        ))}
        {data.audits.map((row) => (
          <p key={row.id} className="text-sm text-night-600 dark:text-sand-300">{row.action}: {row.detail}</p>
        ))}
      </section>
      <p className="text-sm" role="status">{note}</p>
    </div>
  );
}

function PersonList({
  people,
  empty,
  onPreview,
  onPublish,
  onPrivacy,
  onGuardian,
}: {
  people: Person[];
  empty: string;
  onPreview?: (userId: string) => void;
  onPublish?: (userId: string) => void;
  onPrivacy?: (userId: string, exception: boolean) => void;
  onGuardian?: (userId: string, consent: boolean) => void;
}) {
  if (!people.length) return <p className="text-sm text-night-600 dark:text-sand-300">{empty}</p>;
  return (
    <ul className="divide-y divide-night-900/10 rounded-2xl bg-white ring-1 ring-night-900/10 dark:divide-white/10 dark:bg-night-900 dark:ring-white/10">
      {people.map((person) => (
        <li key={person.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="font-semibold">{person.name}</p>
            <p className="text-sm text-night-600 dark:text-sand-300">
              {person.month && person.day ? `${BIRTHDAY_MONTHS[person.month - 1]} ${person.day}` : "Birthday missing"} · {person.reason.replaceAll("_", " ")}
              {person.privacyException ? " · privacy exception" : ""}
              {person.isMinor ? " · minor" : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {onPreview ? <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold underline" onClick={() => onPreview(person.userId)}>Preview</button> : null}
            {onPublish ? <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold underline" onClick={() => onPublish(person.userId)}>Publish</button> : null}
            {onPrivacy && person.month && person.day ? (
              <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold underline" onClick={() => onPrivacy(person.userId, !person.privacyException)}>
                {person.privacyException ? "Clear privacy exception" : "Record privacy exception"}
              </button>
            ) : null}
            {onGuardian && person.isMinor && person.month && person.day ? (
              <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold underline" onClick={() => onGuardian(person.userId, !person.guardianConsent)}>
                {person.guardianConsent ? "Withdraw guardian permission" : "Record guardian permission"}
              </button>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function TemplateRow({ template, onSave }: { template: { id: string; body: string }; onSave: (body: string) => void }) {
  const [body, setBody] = useState(template.body);
  return (
    <label className="block text-sm font-semibold">
      {template.id}
      <textarea className="mt-1 min-h-20 w-full rounded-xl border border-night-900/15 bg-transparent px-3 py-2 font-normal dark:border-white/15" value={body} onChange={(event) => setBody(event.target.value)} />
      <button type="button" className="mt-2 min-h-11 rounded-full bg-night-900 px-4 text-sand-50 dark:bg-sand-50 dark:text-night-900" onClick={() => onSave(body)}>Save message</button>
    </label>
  );
}
