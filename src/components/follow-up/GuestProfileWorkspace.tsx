"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { GuestCareProfile } from "@/components/frontliners/GuestCareProfile";
import { GuestContactHistory } from "@/components/frontliners/GuestContactHistory";
import { GuestReturnVisit } from "@/components/frontliners/GuestReturnVisit";
import { GuestContactActionsBar } from "@/components/follow-up/GuestContactActions";
import { GuestJourneySection } from "@/components/follow-up/GuestJourneySection";
import { GuestProfileSection } from "@/components/follow-up/GuestProfileSection";
import { FollowUpAssignmentSheet } from "@/components/follow-up/FollowUpAssignmentSheet";
import { useFollowUpWorkspace } from "@/components/follow-up/FollowUpWorkspaceContext";
import type { GuestSubmission } from "@/lib/frontliners-types";
import { guestStatusLabel, serviceTimeLabel } from "@/lib/frontliners-types";
import { guestDirectoryHref, workspacePath } from "@/lib/follow-up-workspace-paths";
import { useEffect, useState } from "react";

type Assignment = { guestId: string; workerName: string; dueAt: string; completedAt: string | null };

export function GuestProfileWorkspace({ guestId }: { guestId: string }) {
  const { permissions } = useAuth();
  const { variant } = useFollowUpWorkspace();
  const [guest, setGuest] = useState<GuestSubmission | null>(null);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [latestActivity, setLatestActivity] = useState<string | null>(null);
  const [assignSheet, setAssignSheet] = useState(false);
  const isLeader = permissions.canManageFollowUp || permissions.canManageGuestSubmissions;

  async function reload() {
    setLoading(true);
    setAccessDenied(null);
    try {
      const response = await fetch(`/api/guests/${encodeURIComponent(guestId)}`, { cache: "no-store" });
      const data = await response.json();
      if (response.status === 403 && data.error === "not_assigned") {
        setAccessDenied(data.message ?? "This guest is not assigned to you.");
        setGuest(null);
        return;
      }
      if (!response.ok) throw new Error(data.error || "Could not load guest.");
      setGuest(data.guest);
    } catch (e) {
      setAccessDenied(e instanceof Error ? e.message : "Could not load guest.");
      setGuest(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, [guestId]);

  useEffect(() => {
    void fetch("/api/follow-up/assignments")
      .then((r) => r.json())
      .then((d) => {
        const row = (d.assignments ?? []).find((a: Assignment) => a.guestId === guestId && !a.completedAt);
        setAssignment(row ?? null);
      })
      .catch(() => setAssignment(null));
    void fetch(`/api/follow-up/activities?guestId=${encodeURIComponent(guestId)}`)
      .then((r) => r.json())
      .then((d) => {
        const first = d.activities?.[0];
        if (first) {
          setLatestActivity(`${first.kind} · ${first.outcome} · ${new Date(first.createdAt).toLocaleString()}`);
        }
      })
      .catch(() => setLatestActivity(null));
  }, [guestId, guest?.status]);

  if (loading) return <p className="text-sm text-night-600 dark:text-sand-200">Loading guest…</p>;

  if (!guest) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-night-600 dark:text-sand-200">{accessDenied ?? "Guest not found."}</p>
        <Link href={workspacePath(variant, "assignments")} className="text-sm font-semibold text-[#10264a] underline">
          My tasks
        </Link>
      </div>
    );
  }

  const nextAction =
    guest.status === "new"
      ? assignment
        ? `Contact before ${new Date(assignment.dueAt).toLocaleDateString()}`
        : "Awaiting assignment"
      : guest.status === "contacted"
        ? "Continue journey or schedule callback"
        : "Archived — view history only";

  return (
    <div className="space-y-5">
      <Link href={guestDirectoryHref(variant)} className="text-sm font-semibold text-[#10264a] dark:text-sand-200">
        ← Back
      </Link>

      <header className="space-y-4 rounded-2xl bg-white p-5 dark:bg-night-900/30">
        <div>
          <h2 className="font-display text-2xl font-semibold text-night-900 dark:text-sand-50">{guest.name}</h2>
          <p className="mt-1 text-sm text-night-600 dark:text-sand-300">
            {guestStatusLabel(guest.status)} · {guest.isFirstVisit ? "First visit" : "Returning"} · Submitted{" "}
            {new Date(guest.submittedAt).toLocaleDateString()}
          </p>
        </div>

        <GuestContactActionsBar guestId={guest.id} phone={guest.phone} email={guest.email} />

        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-night-500">Assigned worker</dt>
            <dd className="text-night-900 dark:text-sand-50">
              {assignment?.workerName ?? "Unassigned"}
              {isLeader ? (
                <button
                  type="button"
                  onClick={() => setAssignSheet(true)}
                  className="ml-2 text-xs font-semibold text-[#10264a] underline"
                >
                  Manage
                </button>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-night-500">Next action</dt>
            <dd className="text-night-900 dark:text-sand-50">{nextAction}</dd>
          </div>
          {latestActivity ? (
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-night-500">Latest contact</dt>
              <dd className="text-night-700 dark:text-sand-200">{latestActivity}</dd>
            </div>
          ) : null}
        </dl>
      </header>

      <GuestProfileSection title="Record follow-up" defaultOpen>
        <GuestContactHistory guestId={guest.id} onConnected={() => void reload()} />
      </GuestProfileSection>

      <GuestProfileSection title="Journey & callbacks">
        <GuestJourneySection guestId={guest.id} />
      </GuestProfileSection>

      <GuestProfileSection title="Welcome checklist & referrals">
        <GuestCareProfile guestId={guest.id} isLeader={isLeader} />
      </GuestProfileSection>

      <GuestProfileSection title="Returning visits">
        <GuestReturnVisit guestId={guest.id} />
      </GuestProfileSection>

      {(guest.email || guest.phone) && (
        <GuestProfileSection title="Contact details">
          <ul className="space-y-1 text-sm text-night-700 dark:text-sand-200">
            {guest.email ? <li>Email: {guest.email}</li> : null}
            {guest.phone ? <li>Phone: {guest.phone}</li> : null}
            {guest.visitDate ? <li>Visit: {guest.visitDate}</li> : null}
            {guest.serviceTime ? <li>Service: {serviceTimeLabel(guest.serviceTime)}</li> : null}
          </ul>
        </GuestProfileSection>
      )}

      {guest.notes && isLeader ? (
        <GuestProfileSection title="Leader notes">
          <p className="whitespace-pre-wrap text-sm text-night-800 dark:text-sand-100">{guest.notes}</p>
        </GuestProfileSection>
      ) : null}

      {assignSheet ? (
        <FollowUpAssignmentSheet
          open
          guestId={guest.id}
          guestName={guest.name}
          onClose={() => setAssignSheet(false)}
          onAssigned={() => {
            void reload();
            setAssignSheet(false);
          }}
        />
      ) : null}
    </div>
  );
}