"use client";

import { useEffect, useState } from "react";
import { memberSearchRank } from "@/lib/finance-team/member-search";
import { KIDS_MINISTRY_ROLES, kidsMinistryRoleLabel } from "@/lib/kids-team-access";
import type { KidsVolunteerProfile } from "@/lib/kids-workspace-types";

type DirectoryMember = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  onTeam?: boolean;
  teamStatus?: string;
  ministryRole?: string | null;
};

type PanelId = "add" | "manage" | "classrooms" | "schedule" | "access";

export function KidsTeamPanel({
  volunteers,
  ageGroups,
  service,
  serviceDate,
  onAssign,
  onReload,
}: {
  volunteers: KidsVolunteerProfile[];
  ageGroups: string[];
  service: string;
  serviceDate: string;
  onAssign: (payload: { userId: string; ageGroup: string; role: string; serviceDate?: string }) => void;
  onReload: () => Promise<void> | void;
}) {
  const [panel, setPanel] = useState<PanelId>("add");
  const [approved, setApproved] = useState<DirectoryMember[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/kids/ministry?approvedTeam=1", { cache: "no-store" })
      .then((response) => response.json())
      .then((body) => {
        if (!cancelled && Array.isArray(body.members)) setApproved(body.members);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [volunteers]);

  async function post(body: Record<string, unknown>) {
    setError(null);
    setMessage(null);
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Request failed.");
    await onReload();
    return result;
  }

  return (
    <section className="kids-lesson">
      <h2 className="text-lg font-bold">Team</h2>
      <div className="mt-3 grid gap-2">
        <button type="button" className={`kids-team-action${panel === "add" ? " is-primary" : ""}`} onClick={() => setPanel("add")}>Add Team Member</button>
        <button type="button" className={`kids-team-action${panel === "manage" ? " is-primary" : ""}`} onClick={() => setPanel("manage")}>Manage Existing Team</button>
        <button type="button" className={`kids-team-action${panel === "classrooms" ? " is-primary" : ""}`} onClick={() => setPanel("classrooms")}>Assign Classrooms</button>
        <button type="button" className={`kids-team-action${panel === "schedule" ? " is-primary" : ""}`} onClick={() => setPanel("schedule")}>Assign Service Schedules</button>
        <button type="button" className={`kids-team-action is-danger${panel === "access" ? " is-primary" : ""}`} onClick={() => setPanel("access")}>Suspend or Revoke Access</button>
      </div>
      {message ? <p className="mt-3 text-sm font-semibold text-emerald-800" role="status">{message}</p> : null}
      {error ? <p className="mt-3 text-sm font-semibold text-rose-700" role="alert">{error}</p> : null}
      {panel === "add" ? (
        <AddMember
          onAdd={async (userId, ministryRole) => {
            try {
              await post({ action: "add-team-member", userId, ministryRole });
              setMessage("Added to the Kids team. The teacher workspace stays off until safeguarding is verified.");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not add this member.");
            }
          }}
        />
      ) : null}
      {panel === "manage" ? (
        <ul className="mt-4 grid gap-2">
          {volunteers.length === 0 ? <li className="text-sm">No team profiles yet. Add a member from the directory.</li> : null}
          {volunteers.map((row) => (
            <li key={row.userId} className="kids-team-hit">
              <Face name={row.userName} avatarUrl={null} />
              <span className="min-w-0">
                <strong className="block break-words">{row.userName}</strong>
                <span className="block text-xs">{kidsMinistryRoleLabel(row.ministryRole)}. {accessText(row)}</span>
              </span>
              {!row.safeguardingLeaderVerifiedAt ? (
                <button type="button" className="kids-team-action" onClick={() => void post({ action: "verify-volunteer-safeguarding", userId: row.userId }).then(() => setMessage("Safeguarding verified. The teacher workspace is now available.")).catch((e) => setError(e instanceof Error ? e.message : "Could not verify safeguarding."))}>Verify</button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {panel === "classrooms" ? (
        <AssignmentForm
          members={approved}
          ageGroups={ageGroups}
          service={service}
          serviceDate={serviceDate}
          showDate={false}
          onAssign={onAssign}
        />
      ) : null}
      {panel === "schedule" ? (
        <AssignmentForm
          members={approved}
          ageGroups={ageGroups}
          service={service}
          serviceDate={serviceDate}
          showDate
          onAssign={onAssign}
        />
      ) : null}
      {panel === "access" ? (
        <ul className="mt-4 grid gap-2">
          {volunteers.filter((row) => row.accessStatus !== "revoked").map((row) => (
            <li key={row.userId} className="grid gap-2">
              <span className="text-sm font-semibold">{row.userName}</span>
              <span className="text-xs">{accessText(row)}</span>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="kids-team-action is-danger" onClick={() => void post({ action: "suspend-team-access", userId: row.userId }).then(() => setMessage("Access suspended. Assignments and safeguarding stay on file.")).catch((e: Error) => setError(e.message))}>Suspend</button>
                <button type="button" className="kids-team-action is-danger" onClick={() => void post({ action: "revoke-team-access", userId: row.userId }).then(() => setMessage("Access revoked. Assignments and safeguarding stay on file.")).catch((e: Error) => setError(e.message))}>Revoke</button>
              </div>
              {row.accessStatus === "suspended" ? (
                <button type="button" className="kids-team-action is-primary" onClick={() => void post({ action: "restore-team-access", userId: row.userId }).then(() => setMessage("Access restored.")).catch((e: Error) => setError(e.message))}>Restore access</button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function accessText(row: KidsVolunteerProfile) {
  if (!row.safeguardingLeaderVerifiedAt) return "Safeguarding required before workspace access";
  if (row.accessStatus === "suspended") return "Access suspended";
  if (row.accessStatus === "revoked") return "Access revoked";
  if (row.accessStatus === "active") return "Workspace available";
  if (row.accessStatus === "pending") return "Waiting for safeguarding approval";
  return "Existing team record";
}

function Face({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const letters = name.split(" ").slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase() || "?";
  if (avatarUrl && (avatarUrl.startsWith("/") || avatarUrl.startsWith("https://"))) {
    return <span className="kids-team-face"><img src={avatarUrl} alt="" /></span>;
  }
  return <span className="kids-team-face">{letters}</span>;
}

function AddMember({ onAdd }: { onAdd: (userId: string, role: string) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<DirectoryMember[]>([]);
  const [selected, setSelected] = useState<DirectoryMember | null>(null);
  const [role, setRole] = useState("teacher");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (selected) return;
    const q = query.trim();
    if (q.length < 1) {
      setResults([]);
      return;
    }
    const handle = window.setTimeout(() => {
      void fetch(`/api/kids/ministry?directorySearch=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((body) => setResults(body.members ?? []))
        .catch(() => setResults([]));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [query, selected]);

  return (
    <div className="mt-4 grid gap-3">
      <p className="text-sm">Search the church directory. This uses the existing member record and does not create another account.</p>
      {selected ? (
        <div className="kids-team-hit">
          <Face name={selected.name} avatarUrl={selected.avatarUrl} />
          <span className="min-w-0">
            <strong className="block">{selected.name}</strong>
            <span className="block text-xs">{selected.email || "Email unavailable"}</span>
            <span className="block text-xs">{selected.phone || "Phone unavailable"}</span>
            {selected.onTeam ? <span className="block text-xs font-semibold">Already on the Kids Ministry team</span> : null}
          </span>
          <button type="button" className="text-sm font-semibold underline" onClick={() => setSelected(null)}>Change</button>
        </div>
      ) : (
        <>
          <label className="text-sm font-semibold">
            Member
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="First name, last name, email, or phone" className="mt-1 w-full" autoComplete="off" />
          </label>
          <div className="grid gap-2" role="listbox" aria-label="Matching members">
            {results.map((member) => (
              <button type="button" key={member.id} className="kids-team-hit" onClick={() => setSelected(member)}>
                <Face name={member.name} avatarUrl={member.avatarUrl} />
                <span className="min-w-0">
                  <strong className="block">{member.name || "Name unavailable"}</strong>
                  <span className="block text-xs">{member.email || "Email unavailable"}</span>
                  {member.onTeam ? <span className="block text-xs font-semibold">Already on the Kids Ministry team</span> : null}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <label className="text-sm font-semibold">
        Ministry role
        <select value={role} onChange={(event) => setRole(event.target.value)} className="mt-1 w-full">
          {KIDS_MINISTRY_ROLES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <button
        type="button"
        className="kids-team-action is-primary"
        disabled={!selected || selected.onTeam || busy}
        onClick={() => {
          if (!selected || selected.onTeam) return;
          setBusy(true);
          void onAdd(selected.id, role).finally(() => setBusy(false));
        }}
      >
        {busy ? "Adding…" : "Add to Kids team"}
      </button>
      <p className="text-xs">Classroom and service assignments stay separate. Workspace access turns on after documented safeguarding approval.</p>
    </div>
  );
}

function AssignmentForm({
  members,
  ageGroups,
  service,
  serviceDate,
  showDate,
  onAssign,
}: {
  members: DirectoryMember[];
  ageGroups: string[];
  service: string;
  serviceDate: string;
  showDate: boolean;
  onAssign: (payload: { userId: string; ageGroup: string; role: string; serviceDate?: string }) => void;
}) {
  const [query, setQuery] = useState("");
  const [userId, setUserId] = useState("");
  const [room, setRoom] = useState(ageGroups[0] ?? "");
  const [role, setRole] = useState("teacher");
  const [date, setDate] = useState(serviceDate);
  const needle = query.trim().toLowerCase();
  const visible = members.filter((member) => {
    if (!needle) return true;
    return memberSearchRank(needle, { id: member.id, name: member.name, email: member.email, phone: member.phone }) < 3;
  });

  return (
    <div className="mt-4 grid gap-3">
      <p className="text-sm">{showDate ? `Schedule for ${service}. Only approved team members are listed.` : `Classroom for ${service} on ${serviceDate}. Only approved team members are listed.`}</p>
      <label className="text-sm font-semibold">
        Approved team member
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type first letters of name" className="mt-1 w-full" />
      </label>
      <div className="grid max-h-52 gap-2 overflow-y-auto">
        {visible.length === 0 ? <p className="text-sm">No approved team members match. Verify safeguarding before assigning a classroom.</p> : null}
        {visible.map((member) => (
          <button type="button" key={member.id} className="kids-team-hit" aria-pressed={userId === member.id} onClick={() => setUserId(member.id)}>
            <Face name={member.name} avatarUrl={member.avatarUrl} />
            <span className="min-w-0">
              <strong className="block">{member.name}</strong>
              <span className="block text-xs">{kidsMinistryRoleLabel(member.ministryRole)}</span>
            </span>
          </button>
        ))}
      </div>
      <label className="text-sm font-semibold">
        Classroom
        <select value={room} onChange={(event) => setRoom(event.target.value)} className="mt-1 w-full">
          {ageGroups.map((group) => <option key={group} value={group}>{group}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Classroom role
        <select value={role} onChange={(event) => setRole(event.target.value)} className="mt-1 w-full">
          <option value="teacher">Teacher</option>
          <option value="assistant">Assistant</option>
          <option value="substitute">Substitute</option>
        </select>
      </label>
      {showDate ? (
        <label className="text-sm font-semibold">
          Service date
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 w-full" />
        </label>
      ) : null}
      <button
        type="button"
        className="kids-team-action is-primary"
        disabled={!userId}
        onClick={() => onAssign({ userId, ageGroup: room, role, serviceDate: showDate ? date : serviceDate })}
      >
        {showDate ? "Save service schedule" : "Assign classroom"}
      </button>
    </div>
  );
}
