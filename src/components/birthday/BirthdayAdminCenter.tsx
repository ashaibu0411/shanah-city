"use client";

import { useEffect, useMemo, useState } from "react";
import { BirthdayCelebrationCard } from "@/components/birthday/BirthdayCelebrationCard";
import { BirthdayDirectory } from "@/components/birthday/BirthdayDirectory";
import { birthdayEntryMessage, birthdaySourceLabel, formatBirthdayLabel, planAdministrativeBirthday } from "@/lib/birthday-admin-entry";
import { BIRTHDAY_HEADING, BIRTHDAY_INVITATION, BIRTHDAY_MONTHS, celebrationDate, celebrationDisplayName, describeBirthdayPublisher, parishEligibility, upcomingCelebrationEntries, type BirthdayPerson } from "@/lib/birthday-center";
import { collectionEligibility, profileCompletionStats } from "@/lib/birthday-profile-campaign";

type Person = {
  userId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  informationSource?: string | null;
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

type ProfileCampaign = {
  title: string;
  message: string;
  action: string;
  href: string;
  stats: { parishMembers: number; completed: number; missing: number; completionPercent: number; recipients: number; privacyExceptions: number; celebrationEligible: number; awaitingGuardian: number };
  incomplete: { userId: string; name: string; pushEnabled: boolean }[];
  approvedBy: string | null;
  initialSentAt: string | null;
  followUpDueAt: string | null;
  totals: { sent: number; failed: number; cancelled: number; pending: number };
  notices: { id: string; name: string; kind: string; status: string; reason: string | null; pushSent: number; inboxRecorded: boolean; createdAt: string }[];
};

type CelebrationRow = {
  id: string;
  userId: string;
  displayName: string;
  year: number;
  status: string;
  reason: string | null;
  attemptCount?: number;
  attemptedAt?: string | null;
  publishedAt?: string | null;
};

type PublisherStatus = {
  schedulerEnabled: boolean;
  launchDate: string;
  publishTime: string;
  timeZone: string;
  headline: string;
  paused: boolean;
  nextRunAt: string;
  lastAutomaticRunAt: string | null;
  lastAutomaticRunStatus: string | null;
  lastSuccessfulRunAt: string | null;
  upcoming: { userId: string; name: string; celebrationDate: string }[];
};

type Snapshot = {
  today: string;
  publishing: boolean;
  paused: boolean;
  policy: string;
  publisher: PublisherStatus;
  templates: { id: string; body: string; active: boolean }[];
  people: Person[];
  stats: { members: number; localMembers: number; withBirthday: number; missingBirthday: number; privacyExceptions: number; eligible: number };
  celebrations: CelebrationRow[];
  audits: { id: string; action: string; detail: string; createdAt: string; actorName?: string | null; memberName?: string | null; previousValue?: string | null; newValue?: string | null; informationSource?: string | null }[];
  profileCampaign?: ProfileCampaign;
};

const samplePeople = (): Person[] => [
  { userId: "local", name: "Ama Boateng", email: "ama@example.com", phone: "720-555-0101", informationSource: "church_records", campusId: "colorado", participationType: "member", standing: "active", month: 12, day: 10, shareInCommunity: true, notifyInApp: true, isMinor: false, guardianConsent: false, privacyException: false, eligible: true, reason: "eligible", celebrationDate: "2026-12-10" },
  { userId: "missing", name: "Kwame Mensah", email: "kwame@example.com", phone: "303-555-0199", campusId: "colorado", participationType: "member", standing: "active", month: null, day: null, shareInCommunity: false, notifyInApp: false, isMinor: false, guardianConsent: false, privacyException: false, eligible: false, reason: "missing_birthday", celebrationDate: null },
  { userId: "efua", name: "Efua Owusu", email: "efua@example.com", phone: "303-555-0142", campusId: "colorado", participationType: "member", standing: "active", month: null, day: null, shareInCommunity: false, notifyInApp: false, isMinor: false, guardianConsent: false, privacyException: false, eligible: false, reason: "missing_birthday", celebrationDate: null },
];

function samplePublisher(people: Person[], paused: boolean): PublisherStatus {
  const described = people.map((person) => ({ ...person, standing: person.standing === "inactive" || person.standing === "suspended" ? person.standing : "active" })) as BirthdayPerson[];
  return {
    ...describeBirthdayPublisher({
      today: "2026-12-10",
      now: new Date("2026-12-10T18:00:00.000Z"),
      paused,
      lastAutomaticRunAt: null,
      lastAutomaticRunStatus: null,
      lastSuccessfulRunAt: null,
    }),
    upcoming: upcomingCelebrationEntries(described, "2026-12-10", "march-1").slice(0, 8),
  };
}

const sampleSnapshot = (): Snapshot => ({
  today: "2026-12-10",
  publishing: false,
  paused: false,
  policy: "march-1",
  publisher: samplePublisher(samplePeople(), false),
  templates: [
    { id: "m01", body: "May the Lord bless you and keep you, and give you peace in this new year of life.", active: true },
  ],
  people: samplePeople(),
  stats: { members: 3, localMembers: 3, withBirthday: 1, missingBirthday: 2, privacyExceptions: 0, eligible: 1 },
  celebrations: [
    { id: "sample-failed", userId: "local", displayName: "Ama Boateng", year: 2027, status: "failed", reason: "publish_failed", attemptCount: 1, attemptedAt: "2027-01-01T14:05:00.000Z", publishedAt: null },
  ],
  audits: [{ id: "a1", action: "birthday_recorded", actorName: "Senior Pastor", memberName: "Ama Boateng", previousValue: "missing", newValue: "December 10", informationSource: "church_records", detail: "Ama Boateng: December 10 recorded. Source: Existing church records.", createdAt: "2026-12-10T14:00:00.000Z" }],
  profileCampaign: {
    title: "We Want to Celebrate You! 🎉",
    message: "As we prepare for our 2027 Year of Expansion, we look forward to celebrating every member of our Shanah City family. Please update your profile with your birth month and day so we can celebrate your special day.",
    action: "Update My Profile",
    href: "/profile#birthday",
    stats: { parishMembers: 3, completed: 1, missing: 2, completionPercent: 33, recipients: 2, privacyExceptions: 0, celebrationEligible: 1, awaitingGuardian: 0 },
    incomplete: [
      { userId: "missing", name: "Kwame Mensah", pushEnabled: true },
      { userId: "efua", name: "Efua Owusu", pushEnabled: true },
    ],
    approvedBy: null,
    initialSentAt: null,
    followUpDueAt: null,
    totals: { sent: 0, failed: 0, cancelled: 0, pending: 0 },
    notices: [],
  },
});

function applySampleBirthday(
  current: Snapshot,
  userId: string,
  write: { month: number; day: number; informationSource: string; privacyException: boolean; isMinor: boolean; guardianConsent: boolean; shareInCommunity: boolean; notifyInApp: boolean },
): Snapshot {
  const previous = current.people.find((person) => person.userId === userId);
  const year = Number(current.today.slice(0, 4));
  const policy = current.policy === "february-28" || current.policy === "skip" ? current.policy : "march-1";
  const people = current.people.map((person) => {
    if (person.userId !== userId) return person;
    const next = { ...person, ...write };
    const parish = parishEligibility({ ...next, standing: next.standing === "inactive" || next.standing === "suspended" ? next.standing : "active" });
    return {
      ...next,
      eligible: parish.ok,
      reason: parish.ok ? "eligible" : parish.reason,
      celebrationDate: celebrationDate(write.month, write.day, year, policy),
    };
  });
  const collected = people.map((person) => ({
    userId: person.userId,
    campusId: person.campusId,
    participationType: person.participationType,
    standing: (person.standing === "inactive" || person.standing === "suspended" ? person.standing : "active") as "active" | "inactive" | "suspended",
    month: person.month,
    day: person.day,
    privacyException: person.privacyException,
    pushEnabled: true,
  }));
  const withBirthday = people.filter((person) => person.month && person.day).length;
  return {
    ...current,
    publisher: {
      ...current.publisher,
      upcoming: upcomingCelebrationEntries(people.map((person) => ({
        ...person,
        standing: person.standing === "inactive" || person.standing === "suspended" ? person.standing : "active",
      })) as BirthdayPerson[], current.today, current.policy === "february-28" || current.policy === "skip" ? current.policy : "march-1").slice(0, 8),
    },
    people,
    stats: {
      ...current.stats,
      withBirthday,
      missingBirthday: people.length - withBirthday,
      eligible: people.filter((person) => person.eligible).length,
    },
    profileCampaign: current.profileCampaign
      ? {
          ...current.profileCampaign,
          stats: profileCompletionStats(collected),
          incomplete: collected.filter((person) => collectionEligibility(person).ok).map((person) => ({
            userId: person.userId,
            name: celebrationDisplayName(people.find((item) => item.userId === person.userId) ?? { name: "Member" }),
            pushEnabled: true,
          })),
        }
      : undefined,
    audits: [
      {
        id: `sample-${userId}-${write.month}-${write.day}`,
        action: previous?.month ? "birthday_corrected" : "birthday_recorded",
        actorName: "Senior Pastor",
        memberName: previous?.name ?? "Member",
        previousValue: previous?.month && previous.day ? formatBirthdayLabel(previous.month, previous.day) : "missing",
        newValue: formatBirthdayLabel(write.month, write.day),
        informationSource: write.informationSource,
        detail: "Sample birthday saved on the member profile.",
        createdAt: new Date().toISOString(),
      },
      ...current.audits,
    ],
  };
}

export function BirthdayAdminCenter({ sample = false }: { sample?: boolean }) {
  const [data, setData] = useState<Snapshot | null>(sample ? sampleSnapshot() : null);
  const [note, setNote] = useState(sample ? "Sample records. Nothing is published." : "");
  const [preview, setPreview] = useState<{ name: string; message: string; invitation: string; userId?: string } | null>(
    sample
      ? { name: "Ama Boateng", message: sampleSnapshot().templates[0].body, invitation: BIRTHDAY_INVITATION }
      : null,
  );
  const [month, setMonth] = useState("12");
  const [directoryQuery, setDirectoryQuery] = useState("");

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
      if (body.action === "operations" && typeof body.paused === "boolean") {
        const paused = body.paused;
        setData((current) => current ? { ...current, paused, publisher: { ...current.publisher, paused } } : current);
        setNote(paused ? "Sample only. Automatic publishing would stay paused. Nothing was published." : "Sample only. Automatic publishing would resume. Nothing was published.");
        return;
      }
      if (body.action === "preview") {
        const person = data?.people.find((item) => item.userId === body.userId) ?? data?.publisher.upcoming.find((item) => item.userId === body.userId);
        const name = person && "name" in person ? person.name : "Member";
        setPreview({ name, message: data?.templates[0]?.body ?? "", invitation: BIRTHDAY_INVITATION, userId: String(body.userId ?? "") });
        setNote("Sample preview. Nothing was published.");
        return;
      }
      setNote("Sample only. This was not saved and nothing was published.");
      return;
    }
    const response = await fetch("/api/admin/birthdays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    if (body.action === "send-profile-campaign") {
      setNote(response.ok
        ? `Initial reminder sent to ${payload?.sent ?? 0} members. ${payload?.failed ?? 0} could not be delivered. No text or email was sent.`
        : payload?.error || "Could not send.");
    } else {
      setNote(response.ok ? "Saved. Celebrations are not emailed or texted." : payload?.error || payload?.blocked || "Could not save.");
    }
    if (body.action === "preview" && payload?.card) {
      setPreview({ ...payload.card, userId: payload.person?.userId });
    }
    if (response.ok && body.action !== "preview") {
      const next = await fetch("/api/admin/birthdays", { cache: "no-store" }).then((item) => item.json());
      if (next.people) setData(next);
    }
  }

  async function recordBirthday(input: { userId: string; month: number; day: number; informationSource: string; confirmCorrection?: boolean }) {
    const person = data?.people.find((item) => item.userId === input.userId);
    if (sample) {
      if (!person || !data) return { ok: false, error: "Member not found." };
      const plan = planAdministrativeBirthday({
        participationType: person.participationType,
        campusId: person.campusId,
        current: person.month && person.day ? { month: person.month, day: person.day, privacyException: person.privacyException, isMinor: person.isMinor, guardianConsent: person.guardianConsent, notifyInApp: person.notifyInApp, informationSource: person.informationSource } : null,
        month: input.month,
        day: input.day,
        informationSource: input.informationSource,
        confirmCorrection: input.confirmCorrection,
      });
      if (!plan.ok) {
        return { ok: false, code: plan.reason, month: "previous" in plan ? plan.previous?.month : undefined, day: "previous" in plan ? plan.previous?.day : undefined, error: birthdayEntryMessage(plan.reason, "previous" in plan ? plan.previous : undefined, { month: input.month, day: input.day }) };
      }
      setData((current) => current ? applySampleBirthday(current, person.userId, plan.write) : current);
      setNote("Birthday saved on the sample profile. Publishing stays off until January 1, 2027.");
      return { ok: true };
    }
    const response = await fetch("/api/admin/birthdays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "record-birthday", ...input }),
    });
    const payload = await response.json().catch(() => null);
    if (response.status === 409 && payload?.code === "confirm_correction") {
      return { ok: false, code: "confirm_correction", month: payload.month, day: payload.day, error: payload.error || "Confirm the correction before replacing a recorded birthday." };
    }
    if (!response.ok) return { ok: false, error: payload?.error || "Could not save this birthday." };
    const next = await fetch("/api/admin/birthdays", { cache: "no-store" }).then((item) => item.json()).catch(() => null);
    if (next?.people) setData(next);
    setNote("Birthday saved on the member profile. Publishing stays off until January 1, 2027.");
    return { ok: true };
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
        {(data.profileCampaign ? [
          ["Active Aurora members", data.profileCampaign.stats.parishMembers],
          ["Recorded birthdays", data.profileCampaign.stats.completed],
          ["Missing birthdays", data.profileCampaign.stats.missing],
          ["Eligible to celebrate", data.profileCampaign.stats.celebrationEligible],
        ] : [
          ["With a birthday", data.stats.withBirthday],
          ["Missing birthday", data.stats.missingBirthday],
          ["Eligible to celebrate", data.stats.eligible],
          ["Privacy exceptions", data.stats.privacyExceptions],
        ]).map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-night-900/10 dark:bg-night-900 dark:ring-white/10">
            <p className="text-sm text-night-600 dark:text-sand-300">{label}</p>
            <p className="font-display text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </section>

      <PublisherPanel
        publisher={data.publisher}
        publishing={data.publishing}
        celebrations={data.celebrations}
        onPause={() => void post({ action: "operations", paused: !data.paused })}
        onPreview={(userId) => void post({ action: "preview", userId })}
        onRecover={(userId) => void post({ action: "publish", userId })}
      />

      <BirthdayDirectory people={data.people} onRecord={recordBirthday} />

      {data.profileCampaign ? <ProfileCampaignPanel campaign={data.profileCampaign} query={directoryQuery} onQuery={setDirectoryQuery} onSend={() => void post({ action: "send-profile-campaign", confirm: "send" })} /> : null}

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
        <h2 className="font-display text-xl font-semibold">February 29</h2>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm font-semibold">February 29
            <select className="ml-2 min-h-11 rounded-lg border border-night-900/15 bg-transparent px-3 dark:border-white/15" value={data.policy} onChange={(event) => void post({ action: "operations", policy: event.target.value })}>
              <option value="march-1">Celebrate on March 1</option>
              <option value="february-28">Celebrate on February 28</option>
              <option value="skip">Skip non-leap years</option>
            </select>
          </label>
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
          <BirthdayCelebrationCard name={preview.name} message={preview.message} invitation={preview.invitation} memberId={preview.userId} />
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="font-display text-xl font-semibold">Office history</h2>
        {data.audits.map((row) => (
          <p key={row.id} className="text-sm text-night-600 dark:text-sand-300">
            {row.previousValue
              ? `${row.actorName ?? "Administrator"} updated ${row.memberName ?? "a member"}. Previous value ${row.previousValue}. New value ${row.newValue}. Source: ${birthdaySourceLabel(row.informationSource) ?? "verified records"}. ${new Date(row.createdAt).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" })} Denver.`
              : `${row.action}: ${row.detail}`}
          </p>
        ))}
      </section>
      <p className="text-sm" role="status">{note}</p>
    </div>
  );
}

function formatDenver(value: string | null) {
  if (!value) return "Not yet";
  return `${new Date(value).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "full", timeStyle: "short" })} Denver`;
}

function formatCelebrationDay(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return `${BIRTHDAY_MONTHS[(month || 1) - 1] ?? "Month"} ${day}, ${year}`;
}

function lastRunCopy(status: string | null) {
  if (status === "waiting_for_launch") return "Checked. Publishing stays off until January 1, 2027.";
  if (status === "none_today") return "No eligible birthdays that morning.";
  if (status === "published") return "Celebrations published.";
  if (status === "failed") return "A celebration failed and can be recovered.";
  if (status === "paused") return "The scheduler ran and left publishing paused.";
  return "No scheduler check has been recorded yet.";
}

function PublisherPanel({
  publisher,
  publishing,
  celebrations,
  onPause,
  onPreview,
  onRecover,
}: {
  publisher: PublisherStatus;
  publishing: boolean;
  celebrations: CelebrationRow[];
  onPause: () => void;
  onPreview: (userId: string) => void;
  onRecover: (userId: string) => void;
}) {
  const history = celebrations.filter((row) => row.status === "published");
  const failed = celebrations.filter((row) => row.status === "failed");
  const facts = [
    ["Scheduler", publisher.schedulerEnabled ? "Enabled" : "Not enabled"],
    ["Scheduled launch date", "January 1, 2027"],
    ["Daily publishing time", `${publisher.publishTime} ${publisher.timeZone}`],
    ["Next scheduled execution", formatDenver(publisher.nextRunAt)],
    ["Last scheduler check", `${formatDenver(publisher.lastAutomaticRunAt)}. ${lastRunCopy(publisher.lastAutomaticRunStatus)}`],
    ["Last successful execution", formatDenver(publisher.lastSuccessfulRunAt)],
  ];
  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-semibold">Automatic publisher</h2>
      <p className="text-sm font-semibold">{publisher.headline}</p>
      {publisher.paused ? <p className="text-sm text-night-700 dark:text-sand-200">Automatic publishing is paused. The schedule stays in place.</p> : null}
      <dl className="space-y-2 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="border-b border-night-900/10 py-2 dark:border-white/10">
            <dt className="text-night-600 dark:text-sand-300">{label}</dt>
            <dd className="mt-1">{value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="min-h-11 rounded-full bg-night-900 px-4 text-sm font-semibold text-sand-50 dark:bg-sand-50 dark:text-night-900" onClick={onPause}>
        {publisher.paused ? "Resume automatic publishing" : "Pause automatic publishing"}
      </button>
      <div className="space-y-2">
        <h3 className="font-semibold">Upcoming eligible birthdays</h3>
        {publisher.upcoming.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No eligible birthdays are on the calendar yet.</p> : null}
        {publisher.upcoming.map((person) => (
          <div key={person.userId} className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p>{person.name}, {formatCelebrationDay(person.celebrationDate)}</p>
            <button type="button" className="min-h-11 rounded-full px-3 text-sm font-semibold underline" onClick={() => onPreview(person.userId)}>Preview upcoming celebration</button>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">Publishing history</h3>
        {history.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No celebrations have been published.</p> : null}
        {history.map((row) => (
          <p key={row.id} className="text-sm">{row.displayName}, {row.year}. Published {formatDenver(row.publishedAt ?? null)}.</p>
        ))}
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">Failed publications</h3>
        {failed.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No failed celebrations.</p> : null}
        {failed.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p>{row.displayName}, {row.year}. {row.attemptCount ?? 1} attempt{(row.attemptCount ?? 1) === 1 ? "" : "s"}. Last try {formatDenver(row.attemptedAt ?? null)}.</p>
            <button type="button" className="min-h-11 rounded-full bg-night-900 px-4 text-sm font-semibold text-sand-50 disabled:opacity-50 dark:bg-sand-50 dark:text-night-900" disabled={!publishing} onClick={() => onRecover(row.userId)}>
              {publishing ? "Recover celebration" : "Recovery opens January 1, 2027"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function ProfileCampaignPanel({
  campaign,
  query,
  onQuery,
  onSend,
}: {
  campaign: ProfileCampaign;
  query: string;
  onQuery: (value: string) => void;
  onSend: () => void;
}) {
  const filtered = campaign.incomplete.filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase()));
  const due = campaign.followUpDueAt ? new Date(campaign.followUpDueAt).toLocaleString("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" }) : null;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-semibold">Profile completion</h2>
      <p className="max-w-2xl text-sm leading-relaxed text-night-700 dark:text-sand-200">
        One in-app notice and one push go to active Aurora members who have push turned on and have not saved a birth month and day.
        A follow-up is sent seven days later only if the birthday is still missing. Nothing is texted or emailed.
        The homepage reminder stays until the profile is complete.
        A recorded birthday stays recorded when a privacy exception or missing guardian permission keeps that member out of the celebration.
      </p>
      <p className="text-sm text-night-700 dark:text-sand-200">
        Eligible to celebrate: {campaign.stats.celebrationEligible}. Confidential privacy exceptions: {campaign.stats.privacyExceptions}. Awaiting guardian permission: {campaign.stats.awaitingGuardian}.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Active Aurora members", campaign.stats.parishMembers],
          ["Recorded birthdays", campaign.stats.completed],
          ["Missing birthdays", campaign.stats.missing],
          ["Completion", `${campaign.stats.completionPercent}%`],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-night-900/10 dark:bg-night-900 dark:ring-white/10">
            <p className="text-sm text-night-600 dark:text-sand-300">{label}</p>
            <p className="font-display text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-night-900 dark:ring-white/10">
        <h3 className="font-semibold">Notification preview</h3>
        <p className="mt-3 text-sm font-semibold">{campaign.title}</p>
        <p className="mt-2 text-sm leading-relaxed">{campaign.message}</p>
        <p className="mt-3 text-sm">Action: {campaign.action}</p>
        <p className="text-sm text-night-600 dark:text-sand-300">Opens {campaign.href}</p>
        <p className="mt-3 text-sm font-semibold">Eligible recipients with push on: {campaign.stats.recipients}</p>
        <p className="mt-1 text-sm text-night-600 dark:text-sand-300">
          {campaign.stats.missing - campaign.stats.recipients} eligible members have push turned off. They still see the homepage reminder.
        </p>
        {campaign.initialSentAt ? (
          <p className="mt-3 text-sm">The initial reminder was sent. It will not be sent again.</p>
        ) : (
          <button type="button" className="mt-4 min-h-11 rounded-full bg-night-900 px-4 text-sm font-semibold text-sand-50 dark:bg-sand-50 dark:text-night-900" onClick={onSend}>
            Approve and send the initial notification
          </button>
        )}
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-semibold">Incomplete members
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Search by name"
            className="mt-1 min-h-11 w-full rounded-xl border border-night-900/15 bg-transparent px-3 font-normal dark:border-white/15"
          />
        </label>
        {filtered.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No incomplete members match this search.</p> : null}
        <ul className="divide-y divide-night-900/10 rounded-2xl bg-white ring-1 ring-night-900/10 dark:divide-white/10 dark:bg-night-900 dark:ring-white/10">
          {filtered.map((person) => (
            <li key={person.userId} className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="font-semibold">{person.name}</p>
              <p className="text-sm text-night-600 dark:text-sand-300">{person.pushEnabled ? "Push on" : "Push off"}</p>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-1 text-sm">
        <h3 className="font-semibold">Follow-up reminder</h3>
        {due ? <p>Due {due} Denver time.</p> : <p>Not scheduled until the initial reminder is sent.</p>}
        <p>Pending {campaign.totals.pending}. Sent {campaign.totals.sent}. Failed {campaign.totals.failed}. Cancelled {campaign.totals.cancelled}.</p>
      </div>
      <div className="space-y-1">
        <h3 className="font-semibold">Delivery history</h3>
        {campaign.notices.length === 0 ? <p className="text-sm text-night-600 dark:text-sand-300">No reminders have been sent.</p> : null}
        {campaign.notices.map((notice) => (
          <p key={notice.id} className="text-sm text-night-700 dark:text-sand-200">
            {notice.name}. {notice.kind}. {notice.status}{notice.reason ? `, ${notice.reason.replaceAll("_", " ")}` : ""}. In-app {notice.inboxRecorded ? "saved" : "not saved"}. Push devices {notice.pushSent}.
          </p>
        ))}
      </div>
    </section>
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
