"use client";

import { useState } from "react";
import Image from "next/image";
import type {
  KidsAnnouncement,
  KidsLeaderSnapshot,
  KidsLessonCompletion,
  KidsTeacherAssignment,
  KidsVolunteerProfile,
} from "@/lib/kids-workspace-types";
import type { KidsChildSearchResult } from "@/lib/kids-workspace-types";
import type { KidsLesson } from "@/lib/kids-types";
import type { KidsAttendanceSummary } from "@/lib/kids-server";
import { KidsTeamPanel } from "@/components/kids/KidsTeamPanel";
import { Button, Card } from "@/components/ui";

const ROOM_TINTS = ["#E9E2DA", "#DFE6DF", "#E5E1E7", "#ECE0E5"];

function KidsIcon({ name }: { name: "check" | "roster" | "pickup" | "parent" }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "check") {
    return <svg {...common}><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" x2="3" y1="12" y2="12" /></svg>;
  }
  if (name === "roster") {
    return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
  }
  if (name === "pickup") {
    return <svg {...common}><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" /><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" /><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></svg>;
  }
  return <svg {...common}><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></svg>;
}

export function KidsTeacherHomeTab({
  service,
  attendance,
  rooms,
  myLesson,
  canManage = false,
  onOpenCheckIn,
  onOpenRoster,
  onOpenRoom,
  onOpenPickup,
  onOpenContact,
  onOpenTeam,
  onOpenCurriculum,
  onOpenLessons,
}: {
  service: string;
  attendance: KidsAttendanceSummary;
  rooms: { ageGroup: string; count: number }[];
  myLesson: KidsLesson | null;
  canManage?: boolean;
  onOpenCheckIn: () => void;
  onOpenRoster: () => void;
  onOpenRoom: (ageGroup: string) => void;
  onOpenPickup: () => void;
  onOpenContact: () => void;
  onOpenTeam?: () => void;
  onOpenCurriculum: () => void;
  onOpenLessons: () => void;
}) {
  const lessonLabel = myLesson?.status === "published" ? myLesson.title : "No weekly lesson published";
  return (
    <div className="kids-home">
      <section className="kids-home-context" aria-label="Your service">
        <div><h2>Teacher workspace</h2><p>{service} · {attendance.assignmentLabel === "None" ? "No classroom assigned" : attendance.assignmentLabel}</p></div>
      </section>
      <section className="kids-teaching" aria-label="Teaching resources">
        <button type="button" className="kids-curriculum-launch" onClick={onOpenCurriculum}>
          <Image src="/kids-curriculum/2027-q1/week-01.webp" alt="" width={100} height={76} unoptimized />
          <span className="kids-curriculum-launch-copy">
            <strong>Curriculum</strong>
            <span>Growing in God · Jan–Mar 2027</span>
            <span className="kids-curriculum-action">Browse lessons <span aria-hidden="true">→</span></span>
          </span>
        </button>
        <button type="button" className="kids-weekly-launch" onClick={onOpenLessons}>
          <span><strong>Weekly lessons</strong><small>{lessonLabel}</small></span><span aria-hidden="true">›</span>
        </button>
      </section>
      <section className="kids-home-section" aria-label="Service actions">
        <h2>Quick actions</h2>
        <div className="kids-actions" aria-label="Quick actions">
        <button type="button" className="kids-action" onClick={onOpenCheckIn}>
          <span className="kids-orb kids-orb-check" aria-hidden="true"><KidsIcon name="check" /></span>
          <span>Check in</span>
        </button>
        <button type="button" className="kids-action" onClick={onOpenRoster}>
          <span className="kids-orb kids-orb-roster" aria-hidden="true"><KidsIcon name="roster" /></span>
          <span>Roster</span>
        </button>
        <button type="button" className="kids-action" onClick={onOpenPickup}>
          <span className="kids-orb kids-orb-pickup" aria-hidden="true"><KidsIcon name="pickup" /></span>
          <span>Pickup</span>
        </button>
        <button type="button" className="kids-action" onClick={onOpenContact}>
          <span className="kids-orb kids-orb-parent" aria-hidden="true"><KidsIcon name="parent" /></span>
          <span>Contact Parent</span>
        </button>
      </div>
      </section>
      <section className="kids-home-section" aria-label="Attendance">
        <h2>{attendance.assignmentValid ? "Classroom attendance" : "Service attendance"}</h2>
        <dl className="kids-stats">
          <div><dt>{attendance.checkedInLabel}</dt><dd>{attendance.checkedIn}</dd></div>
          <div><dt>Awaiting pickup</dt><dd>{attendance.awaitingPickup}</dd></div>
          <div><dt>Checked out</dt><dd>{attendance.checkedOut}</dd></div>
        </dl>
        <p className="kids-scope">{attendance.scopeNote} {attendance.assignmentValid ? `Service-wide checked in: ${attendance.serviceCheckedIn}. ` : ""}Guests: {attendance.guestArrivals}.</p>
      </section>
      <section className="kids-home-section">
        <h2>Classrooms</h2>
        <ul className="kids-rooms" aria-label="Classrooms">
        {rooms.map((room, index) => (
          <li key={room.ageGroup}>
            <button type="button" className="kids-room" style={{ background: ROOM_TINTS[index % ROOM_TINTS.length] }} onClick={() => onOpenRoom(room.ageGroup)}>
              <span>{room.ageGroup}</span>
              <strong>{room.count}</strong>
            </button>
          </li>
        ))}
      </ul>
      </section>
      {canManage && onOpenTeam ? (
        <button type="button" className="kids-team-shortcut" onClick={onOpenTeam}>Ministry Team</button>
      ) : null}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#e4d4b9] bg-white p-3 dark:border-slate-600 dark:bg-slate-800">
      <p className="text-xs font-semibold text-night-600 dark:text-slate-300">{label}</p>
      <p className="mt-1 text-2xl font-bold text-night-900 dark:text-white">{value}</p>
    </div>
  );
}

export function KidsRegisteredChildPicker({
  letter,
  results,
  onSelect,
}: {
  letter: string;
  results: KidsChildSearchResult[];
  onSelect: (child: KidsChildSearchResult) => void;
}) {
  if (letter.trim().length < 1) return null;
  if (!results.length) {
    return (
      <p className="mt-2 text-sm text-night-500">
        No registered children starting with “{letter.trim().toUpperCase()}”. You can still add a guest
        below.
      </p>
    );
  }
  return (
    <div className="mt-2 max-h-52 space-y-1 overflow-y-auto">
      {results.map((entry) => (
        <button
          key={entry.familyMemberId}
          type="button"
          onClick={() => onSelect(entry)}
          className="block w-full rounded-xl border border-night-900/10 bg-sand-50 px-4 py-3 text-left text-sm hover:bg-sand-100 dark:border-slate-600 dark:bg-slate-800"
        >
          <span className="block font-semibold text-night-900 dark:text-white">{entry.childName}</span>
          <span className="text-xs text-night-600 dark:text-slate-300">
            {entry.parentName}
            {entry.suggestedAgeGroup ? ` · ${entry.suggestedAgeGroup}` : ""}
          </span>
        </button>
      ))}
    </div>
  );
}

export function KidsTeamTab({
  assignments,
  volunteers,
  myUserId,
  canManage,
  ageGroups,
  service,
  serviceDate,
  onConfirm,
  onRequestReplacement,
  onAssign,
  onReload,
}: {
  assignments: KidsTeacherAssignment[];
  volunteers: KidsVolunteerProfile[];
  myUserId: string;
  canManage: boolean;
  ageGroups: string[];
  service: string;
  serviceDate: string;
  onConfirm: (id: string) => void;
  onRequestReplacement: (id: string) => void;
  onAssign: (payload: { userId: string; ageGroup: string; role: string; serviceDate?: string }) => void;
  onReload: () => Promise<void> | void;
}) {
  const mine = assignments.filter((row) => row.userId === myUserId);

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-bold text-night-900 dark:text-white">My schedule</h2>
        {mine.length === 0 ? (
          <p className="mt-2 text-sm text-night-600">No assignments on {serviceDate}.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {mine.map((row) => (
              <li key={row.id} className="rounded-xl bg-sand-50 px-4 py-3 text-sm dark:bg-slate-800">
                <p className="font-semibold">
                  {row.ageGroup} · {row.service}
                </p>
                <p className="text-night-600 dark:text-slate-300 capitalize">
                  {row.role} · {row.status.replaceAll("_", " ")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {row.status === "pending" && (
                    <Button variant="secondary" onClick={() => onConfirm(row.id)}>
                      Confirm
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => onRequestReplacement(row.id)}>
                    Need a substitute
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {canManage && (
        <>
        <KidsTeamPanel
          volunteers={volunteers}
          ageGroups={ageGroups}
          service={service}
          serviceDate={serviceDate}
          onAssign={onAssign}
          onReload={onReload}
        />
        <Card>
          <h3 className="font-semibold text-night-900 dark:text-white">Coverage today</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {assignments.map((row) => (
              <li key={row.id} className="rounded-lg bg-sand-50 px-3 py-2 dark:bg-slate-800">
                {row.userName}, {row.ageGroup}, {row.role} ({row.status})
              </li>
            ))}
          </ul>
        </Card>
        </>
      )}
    </div>
  );
}

export function KidsLeaderTab({ snapshot }: { snapshot: KidsLeaderSnapshot | null }) {
  if (!snapshot) {
    return (
      <Card>
        <p className="text-sm text-night-600">Leader metrics unavailable.</p>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-xl font-bold text-night-900 dark:text-white">Ministry pulse</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="Checked in" value={String(snapshot.totalChildrenCheckedIn)} />
          <StatCard label="Confirmed lead teachers" value={String(snapshot.assignmentsToday)} />
          <StatCard label="Lessons published" value={String(snapshot.publishedLessonsThisWeek)} />
          <StatCard label="Safeguarding gaps" value={String(snapshot.volunteersNeedingSafeguarding)} />
        </div>
      </Card>
      {snapshot.attentionItems.length > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <h3 className="font-bold text-amber-950">Needs attention</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
            {snapshot.attentionItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <h3 className="font-semibold text-night-900 dark:text-white">Upcoming assignments</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {snapshot.upcomingAssignments.map((row) => (
            <li key={row.id} className="rounded-lg bg-sand-50 px-3 py-2 dark:bg-slate-800">
              {row.serviceDate} · {row.userName} · {row.ageGroup}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export function KidsTrainingTab({
  announcements,
  safeguardingGuideUrl,
  onAttestSafeguarding,
  safeguardingSelfAttested,
  safeguardingLeaderVerified,
  canManage,
  volunteers,
  onVerifyVolunteerSafeguarding,
  onPublishAnnouncement,
}: {
  announcements: KidsAnnouncement[];
  safeguardingGuideUrl: string;
  onAttestSafeguarding: () => void;
  safeguardingSelfAttested: boolean;
  safeguardingLeaderVerified: boolean;
  canManage: boolean;
  volunteers: KidsVolunteerProfile[];
  onVerifyVolunteerSafeguarding: (userId: string) => void;
  onPublishAnnouncement: (title: string, body: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-bold text-night-900 dark:text-white">Safeguarding & onboarding</h2>
        <p className="mt-2 text-sm text-night-600 dark:text-slate-200">
          Complete safeguarding training before serving alone in a classroom.
        </p>
        <a
          href={safeguardingGuideUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-night-900 px-4 text-sm font-semibold text-white"
        >
          Open training guide
        </a>
        <Button
          className="mt-3 min-h-11 w-full sm:w-auto"
          variant="secondary"
          disabled={safeguardingSelfAttested}
          onClick={onAttestSafeguarding}
        >
          {safeguardingSelfAttested
            ? "You attested safeguarding training"
            : "I completed safeguarding training (self-attestation)"}
        </Button>
        {safeguardingLeaderVerified ? (
          <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            Leader verified — cleared to lead a classroom.
          </p>
        ) : (
          <p className="mt-2 text-sm text-night-600 dark:text-slate-300">
            A Kids Ministry leader must verify safeguarding before you are assigned as lead teacher.
          </p>
        )}
        {canManage && volunteers.length > 0 && (
          <div className="mt-4 border-t border-night-900/10 pt-4">
            <h3 className="text-sm font-bold text-night-900 dark:text-white">Leader safeguarding verification</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {volunteers
                .filter((row) => !row.safeguardingLeaderVerifiedAt)
                .slice(0, 12)
                .map((row) => (
                  <li
                    key={row.userId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand-50 px-3 py-2 dark:bg-slate-800"
                  >
                    <span className="font-semibold">{row.userName}</span>
                    <Button variant="secondary" className="min-h-10" onClick={() => onVerifyVolunteerSafeguarding(row.userId)}>
                      Verify safeguarding
                    </Button>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </Card>
      <Card>
        <h2 className="text-lg font-bold text-night-900 dark:text-white">Team announcements</h2>
        {announcements.length === 0 ? (
          <p className="mt-2 text-sm text-night-500">No announcements yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {announcements.map((item) => (
              <li key={item.id} className="rounded-xl bg-sand-50 px-4 py-3 text-sm dark:bg-slate-800">
                <p className="font-semibold text-night-900 dark:text-white">{item.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-night-700 dark:text-slate-200">{item.body}</p>
              </li>
            ))}
          </ul>
        )}
        {canManage && (
          <div className="mt-4 space-y-2 border-t border-night-900/10 pt-4">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement title"
              className="w-full rounded-xl border border-night-900/20 px-3 py-3 text-base"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              placeholder="Message for teachers"
              className="w-full rounded-xl border border-night-900/20 px-3 py-3 text-base"
            />
            <Button
              className="min-h-11"
              disabled={!title.trim() || !body.trim()}
              onClick={() => {
                onPublishAnnouncement(title, body);
                setTitle("");
                setBody("");
              }}
            >
              Publish announcement
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

export function KidsLessonCompletionButton({
  lesson,
  service,
  serviceDate,
  weekStarting,
  ageGroup,
  completions,
  onComplete,
}: {
  lesson: KidsLesson;
  service: string;
  serviceDate: string;
  weekStarting: string;
  ageGroup: string;
  completions: KidsLessonCompletion[];
  onComplete: () => void;
}) {
  const done = completions.some(
    (row) =>
      row.weekStarting === weekStarting &&
      row.ageGroup === ageGroup &&
      row.service === service &&
      row.serviceDate === serviceDate,
  );
  if (lesson.status !== "published") return null;
  return (
    <Button className="mt-3 min-h-11" variant={done ? "secondary" : undefined} disabled={done} onClick={onComplete}>
      {done ? "Lesson marked complete today" : "Mark lesson taught today"}
    </Button>
  );
}