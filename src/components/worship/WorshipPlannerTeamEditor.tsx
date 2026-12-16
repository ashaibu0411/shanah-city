"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "@/components/ui";
import { worshipSearchMatches } from "@/lib/choir-search-match";
import {
  createGuestWorshipTeamMember,
  createLinkedWorshipTeamMember,
  importTeamFromScheduleAssignments,
  isLinkedWorshipTeamMember,
  worshipTeamPublishSummary,
  type WorshipRosterCandidate,
} from "@/lib/worship-team-link";
import {
  WORSHIP_GROUP_ID,
  WORSHIP_PART_ROLES,
  WORSHIP_ROLES,
  type WorshipPartRole,
  type WorshipRole,
  type WorshipTeamMember,
} from "@/lib/worship-types";

type UnmatchedRow = {
  role: string;
  personName: string;
  suggestions: WorshipRosterCandidate[];
};

export function WorshipPlannerTeamEditor({
  team,
  setTeam,
  roster,
  serviceDate,
  serviceTime,
  onMessage,
}: {
  team: WorshipTeamMember[];
  setTeam: Dispatch<SetStateAction<WorshipTeamMember[]>>;
  roster: WorshipRosterCandidate[];
  serviceDate: string;
  serviceTime: string;
  onMessage: (message: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [guestName, setGuestName] = useState("");
  const [importing, setImporting] = useState(false);
  const [unmatched, setUnmatched] = useState<UnmatchedRow[]>([]);
  const summary = useMemo(() => worshipTeamPublishSummary(team), [team]);

  const available = useMemo(() => {
    const assigned = new Set(team.filter(isLinkedWorshipTeamMember).map((m) => m.userId));
    return roster
      .filter((member) => !assigned.has(member.id))
      .filter((member) => !query.trim() || worshipSearchMatches(member.name, query))
      .slice(0, 12);
  }, [roster, team, query]);

  function addLinked(member: WorshipRosterCandidate, role: WorshipRole = "singer") {
    setTeam((current) => {
      if (current.some((entry) => entry.userId === member.id)) return current;
      return [
        ...current,
        createLinkedWorshipTeamMember({
          userId: member.id,
          name: member.name,
          role,
          partRole: member.partRole,
          photoUrl: member.photoUrl,
        }),
      ];
    });
    setQuery("");
    onMessage(`Added ${member.name} to this service roster.`);
  }

  function addGuest() {
    const name = guestName.trim();
    if (!name) return;
    setTeam((current) => [...current, createGuestWorshipTeamMember({ name, role: "other" })]);
    setGuestName("");
    onMessage(`Added ${name} as an unlinked guest (not eligible for preparation reminders).`);
  }

  function removeMember(userId: string) {
    setTeam((current) => current.filter((entry) => entry.userId !== userId));
  }

  function updateMember(userId: string, patch: Partial<WorshipTeamMember>) {
    setTeam((current) =>
      current.map((entry) => (entry.userId === userId ? { ...entry, ...patch } : entry)),
    );
  }

  function replaceWithLinked(guestUserId: string, member: WorshipRosterCandidate) {
    setTeam((current) => {
      const without = current.filter(
        (entry) => entry.userId !== guestUserId && entry.userId !== member.id,
      );
      const prior = current.find((entry) => entry.userId === guestUserId);
      return [
        ...without,
        createLinkedWorshipTeamMember({
          userId: member.id,
          name: member.name,
          role: prior?.role ?? "singer",
          partRole: prior?.partRole ?? member.partRole,
          photoUrl: member.photoUrl,
        }),
      ];
    });
  }

  async function importFromSchedule() {
    setImporting(true);
    onMessage(null);
    const response = await fetch(
      `/api/groups/service-schedule?groupId=${encodeURIComponent(WORSHIP_GROUP_ID)}`,
    );
    const data = await response.json();
    setImporting(false);
    if (!response.ok) {
      onMessage(data.error ?? "Could not load service schedule.");
      return;
    }

    const entries = (data.entries ?? []) as Array<{
      serviceDate: string;
      serviceTime: string;
      assignments: Array<{ role: string; personName: string; userId?: string | null }>;
    }>;
    const match = entries.find(
      (entry) => entry.serviceDate === serviceDate && entry.serviceTime === serviceTime,
    );
    if (!match) {
      onMessage(
        "No choir service schedule for this date and time. Add people under Groups → Choir → Service schedule, or search the directory below.",
      );
      return;
    }

    const result = importTeamFromScheduleAssignments(match.assignments, roster);
    setUnmatched(result.unmatched);

    setTeam((current) => {
      const seen = new Set(current.filter(isLinkedWorshipTeamMember).map((entry) => entry.userId));
      const merged = [...current];
      for (const member of result.matched) {
        if (!seen.has(member.userId)) {
          merged.push(member);
          seen.add(member.userId);
        }
      }
      return merged;
    });

    if (result.matched.length === 0 && result.unmatched.length === 0) {
      onMessage("Service schedule has no named assignments for this slot.");
      return;
    }

    onMessage(
      result.unmatched.length > 0
        ? `Imported ${result.matched.length} linked member(s). ${result.unmatched.length} name(s) need confirmation below.`
        : `Imported ${result.matched.length} linked member(s) from the service schedule.`,
    );
  }

  function confirmUnmatchedLink(row: UnmatchedRow, member: WorshipRosterCandidate) {
    addLinked(member, row.role === "worship" || row.role === "praise-worship" ? "worship-leader" : "singer");
    setUnmatched((current) =>
      current.filter(
        (entry) =>
          !(entry.personName === row.personName && entry.role === row.role),
      ),
    );
  }

  function keepUnmatchedAsGuest(row: UnmatchedRow) {
    setTeam((current) => [
      ...current,
      createGuestWorshipTeamMember({
        name: row.personName,
        role:
          row.role === "worship" || row.role === "praise-worship" ? "worship-leader" : "singer",
      }),
    ]);
    setUnmatched((current) =>
      current.filter(
        (entry) =>
          !(entry.personName === row.personName && entry.role === row.role),
      ),
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display text-lg font-semibold text-night-900">Team roster</h3>
        <p className="mt-1 text-sm text-night-600">
          Search the Worship Team directory and select accounts so preparation checklists and
          readiness stay linked. Guests without app accounts stay visible but are not notified.
        </p>
      </div>

      <div className="rounded-xl bg-sand-50 px-3 py-3 text-sm text-night-700">
        <p>
          <span className="font-semibold text-night-900">{summary.totalAssigned}</span> assigned ·{" "}
          <span className="font-semibold text-night-900">{summary.linkedCount}</span> linked ·{" "}
          <span className="font-semibold text-night-900">{summary.unlinkedCount}</span> unlinked ·{" "}
          <span className="font-semibold text-night-900">{summary.eligibleForReminders}</span>{" "}
          eligible for preparation reminders
        </p>
        {summary.linkedCount === 0 ? (
          <p className="mt-1 text-amber-900">
            No linked app accounts on this roster yet. Members will not receive preparation
            checklists or automated reminders until you link them.
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={importing} onClick={() => void importFromSchedule()}>
          {importing ? "Importing…" : "Import from service schedule"}
        </Button>
      </div>

      <label className="block text-sm text-night-700">
        <span className="font-semibold">Search Worship Team</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Type the first letter or name…"
          className="mt-1 min-h-[44px] w-full rounded-xl border border-night-900/10 bg-white px-3 py-2.5 text-sm"
        />
      </label>

      {query.trim() ? (
        <ul className="max-h-56 space-y-2 overflow-auto">
          {available.length === 0 ? (
            <li className="text-sm text-night-500">No matching directory members.</li>
          ) : (
            available.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-night-900/10 bg-white px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {member.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.photoUrl}
                      alt=""
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-night-900 text-sm font-bold text-white">
                      {member.name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-night-900">{member.name}</p>
                    <p className="truncate text-xs text-night-500">
                      {member.partRole || member.roleLabel || "Team member"}
                    </p>
                  </div>
                </div>
                <Button variant="secondary" onClick={() => addLinked(member)}>
                  Add
                </Button>
              </li>
            ))
          )}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[12rem] flex-1 text-sm text-night-700">
          <span className="font-semibold">Guest musician (no app account)</span>
          <input
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
            placeholder="Guest name"
            className="mt-1 min-h-[44px] w-full rounded-xl border border-night-900/10 bg-white px-3 py-2.5 text-sm"
          />
        </label>
        <Button variant="secondary" onClick={addGuest}>
          Add guest
        </Button>
      </div>

      {unmatched.length > 0 ? (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
          <p className="text-sm font-semibold text-night-900">
            Confirm schedule names before linking
          </p>
          <p className="text-xs text-night-600">
            Ambiguous names are not auto-linked. Choose a Worship Team account or keep as a guest.
          </p>
          {unmatched.map((row) => (
            <div
              key={`${row.role}-${row.personName}`}
              className="rounded-xl bg-white/80 px-3 py-3 text-sm"
            >
              <p className="font-semibold text-night-900">
                {row.personName}{" "}
                <span className="font-normal text-night-500">({row.role})</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {row.suggestions.map((member) => (
                  <Button
                    key={member.id}
                    variant="secondary"
                    onClick={() => confirmUnmatchedLink(row, member)}
                  >
                    Link {member.name}
                  </Button>
                ))}
                <Button variant="secondary" onClick={() => keepUnmatchedAsGuest(row)}>
                  Keep as guest
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-2">
        {team.length === 0 ? (
          <p className="text-sm text-night-500">No one assigned yet.</p>
        ) : (
          team.map((member) => {
            const linked = isLinkedWorshipTeamMember(member);
            return (
              <div
                key={member.userId}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-sand-50 px-4 py-3"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {member.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.photoUrl}
                      alt=""
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-night-900 text-sm font-bold text-white">
                      {member.name.trim().charAt(0).toUpperCase() || "?"}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-night-900">{member.name}</p>
                    <p className="text-xs text-night-500">
                      {linked
                        ? "Linked app account · eligible for preparation"
                        : "Unlinked guest · not notified automatically"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <select
                        value={member.role}
                        onChange={(event) =>
                          updateMember(member.userId, {
                            role: event.target.value as WorshipRole,
                          })
                        }
                        className="min-h-[40px] rounded-lg border border-night-900/10 bg-white px-2 py-1 text-xs"
                      >
                        {WORSHIP_ROLES.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={member.partRole ?? ""}
                        onChange={(event) =>
                          updateMember(member.userId, {
                            partRole: (event.target.value || undefined) as
                              | WorshipPartRole
                              | undefined,
                          })
                        }
                        className="min-h-[40px] rounded-lg border border-night-900/10 bg-white px-2 py-1 text-xs"
                        aria-label={`Part for ${member.name}`}
                      >
                        <option value="">Assign part…</option>
                        {WORSHIP_PART_ROLES.map((part) => (
                          <option key={part.value} value={part.value}>
                            {part.label}
                          </option>
                        ))}
                      </select>
                      {!linked ? (
                        <select
                          defaultValue=""
                          className="min-h-[40px] rounded-lg border border-night-900/10 bg-white px-2 py-1 text-xs"
                          onChange={(event) => {
                            const id = event.target.value;
                            if (!id) return;
                            const match = roster.find((entry) => entry.id === id);
                            if (match) replaceWithLinked(member.userId, match);
                            event.currentTarget.value = "";
                          }}
                        >
                          <option value="">Replace with directory member…</option>
                          {roster.map((entry) => (
                            <option key={entry.id} value={entry.id}>
                              {entry.name}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  </div>
                </div>
                <Button variant="secondary" onClick={() => removeMember(member.userId)}>
                  Remove
                </Button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function WorshipPublishSafeguard({ team }: { team: WorshipTeamMember[] }) {
  const summary = worshipTeamPublishSummary(team);
  return (
    <div className="mb-4 rounded-xl bg-sand-50 px-3 py-3 text-sm text-night-700">
      <p className="font-semibold text-night-900">Before you publish</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        <li>{summary.totalAssigned} assigned team member(s)</li>
        <li>{summary.linkedCount} linked to app accounts</li>
        <li>{summary.unlinkedCount} unlinked / guest</li>
        <li>{summary.eligibleForReminders} eligible for preparation reminders</li>
      </ul>
      {summary.linkedCount === 0 ? (
        <p className="mt-2 font-medium text-amber-900">
          Warning: no linked members. Publishing will not create personal preparation checklists or
          reminder eligibility until accounts are linked.
        </p>
      ) : null}
    </div>
  );
}
