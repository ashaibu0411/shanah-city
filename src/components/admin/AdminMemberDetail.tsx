"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { participationTypeLabel } from "@/lib/member-participation";
import { campuses } from "@/lib/site";
import { personInitials } from "@/lib/people-directory";
import type { PastoralRole } from "@/lib/pastoral-roles-types";
import { PASTORAL_ROLE_LABELS, PASTORAL_ROLES } from "@/lib/pastoral-roles-types";
import type { AdminPeopleEntry } from "@/lib/member-types";
import { Button } from "@/components/ui";
import { MemberAttendanceHistory } from "@/components/attendance/MemberAttendanceHistory";

const relationships = [
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "sibling", label: "Sibling" },
  { value: "other", label: "Other" },
] as const;

const roleOptions = [
  { value: "member", label: "Member" },
  { value: "leader", label: "Leader" },
  { value: "team", label: "Team" },
  { value: "media", label: "Media" },
] as const;

const pastoralRoleOptions = PASTORAL_ROLES.map((role) => ({
  role,
  label: PASTORAL_ROLE_LABELS[role],
}));

export function AdminMemberDetail({
  person,
  canViewGiving = false,
  onClose,
  onUpdated,
}: {
  person: AdminPeopleEntry;
  canViewGiving?: boolean;
  onClose: () => void;
  onUpdated: (person: AdminPeopleEntry) => void;
}) {
  const [name, setName] = useState(person.name);
  const [phone, setPhone] = useState(person.phone ?? "");
  const [campusId, setCampusId] = useState(person.campusId);
  const [role, setRole] = useState(person.role ?? "member");
  const [familyName, setFamilyName] = useState("");
  const [relationship, setRelationship] =
    useState<(typeof relationships)[number]["value"]>("child");
  const [birthYear, setBirthYear] = useState("");
  const [childAllergies, setChildAllergies] = useState("");
  const [childMedicalNotes, setChildMedicalNotes] = useState("");
  const [pickupName, setPickupName] = useState("");
  const [pickupPhone, setPickupPhone] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [userIdCopied, setUserIdCopied] = useState(false);

  useEffect(() => {
    setName(person.name);
    setPhone(person.phone ?? "");
    setCampusId(person.campusId);
    setRole(person.role ?? "member");
  }, [person]);

  async function saveProfile() {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/people", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: person.id, name, phone, campusId, role }),
    });
    const data = await response.json();
    setBusy(false);

    if (response.ok) {
      onUpdated(data.person);
      setMessage("Profile saved.");
    } else {
      setMessage(data.error ?? "Could not save profile.");
    }
  }

  async function addFamilyMember() {
    if (!familyName.trim()) return;
    setBusy(true);
    setMessage(null);
    const payload: Record<string, unknown> = {
      userId: person.id,
      action: "add_family",
      name: familyName,
      relationship,
      birthYear,
    };
    if (relationship === "child") {
      payload.allergies = childAllergies;
      payload.medicalNotes = childMedicalNotes;
      if (pickupName.trim()) {
        payload.authorizedPickup = [
          {
            name: pickupName.trim(),
            phone: pickupPhone.trim() || undefined,
            relationship: "Authorized pickup",
          },
        ];
      }
    }
    const response = await fetch("/api/admin/people", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    setBusy(false);

    if (response.ok) {
      onUpdated(data.person);
      setFamilyName("");
      setBirthYear("");
      setChildAllergies("");
      setChildMedicalNotes("");
      setPickupName("");
      setPickupPhone("");
      setMessage("Family member added.");
    } else {
      setMessage(data.error ?? "Could not add family member.");
    }
  }

  async function saveFamilyMember(memberId: string) {
    setBusy(true);
    setMessage(null);
    const member = person.family.find((entry) => entry.id === memberId);
    const response = await fetch("/api/admin/people", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: person.id,
        action: "update_family",
        memberId,
        allergies: childAllergies,
        medicalNotes: childMedicalNotes,
        authorizedPickup: pickupName.trim()
          ? [
              {
                name: pickupName.trim(),
                phone: pickupPhone.trim() || undefined,
                relationship: "Authorized pickup",
              },
            ]
          : member?.authorizedPickup,
      }),
    });
    const data = await response.json();
    setBusy(false);

    if (response.ok) {
      onUpdated(data.person);
      setEditingMemberId(null);
      setChildAllergies("");
      setChildMedicalNotes("");
      setPickupName("");
      setPickupPhone("");
      setMessage("Child safety info updated.");
    } else {
      setMessage(data.error ?? "Could not update family member.");
    }
  }

  async function removeFamilyMember(memberId: string) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/people", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: person.id,
        action: "remove_family",
        memberId,
      }),
    });
    const data = await response.json();
    setBusy(false);

    if (response.ok) {
      onUpdated(data.person);
      setMessage("Family member removed.");
    } else {
      setMessage(data.error ?? "Could not remove family member.");
    }
  }

  async function setPastoralRole(role: PastoralRole, userId: string | null) {
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/pastoral-roles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, userId }),
    });
    const data = await response.json();
    setBusy(false);

    if (!response.ok) {
      setMessage(data.error ?? "Could not update pastoral role.");
      return;
    }

    const refresh = await fetch(`/api/admin/people?userId=${encodeURIComponent(person.id)}`);
    const refreshData = await refresh.json();
    if (refresh.ok && refreshData.person) {
      onUpdated(refreshData.person);
    }

    const label = PASTORAL_ROLE_LABELS[role];
    setMessage(
      userId
        ? `${person.name} is now the ${label}.`
        : `Removed ${label} role from ${person.name}.`,
    );
  }

  const hasPendingGroups = person.groups.some((group) => group.status === "pending");

  async function copyUserId() {
    try {
      await navigator.clipboard.writeText(person.id);
      setUserIdCopied(true);
      window.setTimeout(() => setUserIdCopied(false), 2000);
    } catch {
      setMessage("Could not copy user ID. Select and copy the text manually.");
    }
  }

  const standing = person.standing ?? "active";
  const campusName = campuses.find((campus) => campus.id === person.campusId)?.name ?? person.campusId;

  return (
    <div className="space-y-4">
      <header className="rounded-2xl bg-[#10264a] px-4 py-4 text-[#f8f4ea]">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e7c98a] text-lg font-semibold text-[#10264a]">
            {person.hasPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/profile/avatar?userId=${encodeURIComponent(person.id)}`} alt="" className="h-full w-full object-cover" />
            ) : (
              personInitials(person.name)
            )}
          </span>
          <div className="min-w-0">
            <h2 className="break-words font-display text-2xl font-semibold leading-tight">{person.name}</h2>
            <p className="mt-1 text-sm text-[#e7c98a]">
              {participationTypeLabel(person.participationType ?? "member")} · {standing} · {campusName}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {person.phone ? (
            <a className="inline-flex min-h-11 items-center rounded-full bg-[#c9a66b] px-4 text-sm font-semibold text-[#10264a]" href={`tel:${person.phone}`}>
              Call
            </a>
          ) : null}
          {person.email ? (
            <a className="inline-flex min-h-11 items-center rounded-full border border-[#e7c98a] px-4 text-sm font-semibold text-[#f8f4ea]" href={`mailto:${person.email}`}>
              Email
            </a>
          ) : null}
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-[#f8f4ea]/80">
            Close
          </button>
        </div>
      </header>

      <section>
        <h3 className="mb-2 font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Attendance</h3>
        <MemberAttendanceHistory userId={person.id} admin />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Personal information</h3>
          <div className="mt-3 grid gap-3">
            <div className="rounded-xl border border-night-900/10 bg-sand-50/80 px-3 py-2.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-night-500">
                User ID
              </p>
              <p className="mt-1 text-xs leading-snug text-night-600">
                Database account ID for server configuration (for example{" "}
                <code className="text-[11px]">MARRIAGE_COUNSELOR_ASSIGNMENT_ADMIN_USER_IDS</code>
                ). Not shown on public profiles.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-2 py-1.5 font-mono text-xs text-night-900 ring-1 ring-night-900/10">
                  {person.id}
                </code>
                <Button type="button" variant="secondary" onClick={() => void copyUserId()}>
                  {userIdCopied ? "Copied!" : "Copy ID"}
                </Button>
              </div>
            </div>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label="Name"
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Phone"
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
            <select
              value={campusId}
              onChange={(event) => setCampusId(event.target.value)}
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            >
              {campuses.map((campus) => (
                <option key={campus.id} value={campus.id}>
                  {campus.name}
                </option>
              ))}
              <option value="online">Online</option>
            </select>
            <label className="text-sm text-night-700">
              <span className="font-semibold">Role tier</span>
              <select
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className="mt-1 w-full rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button className="mt-4" onClick={saveProfile} disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </section>

        <section>
          <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Ministry assignments</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {person.groups.length === 0 ? (
              <p className="text-sm text-night-500">No groups yet.</p>
            ) : (
              person.groups.map((group) => (
                <span
                  key={`${person.id}-${group.id}-${group.status}`}
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    group.status === "pending"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-sand-100 text-night-700"
                  }`}
                >
                  {group.name}
                  {group.status === "pending" ? " (pending)" : ""}
                </span>
              ))
            )}
          </div>
          {hasPendingGroups && (
            <p className="mt-3 text-sm text-night-600">
              Approve pending ministries on{" "}
              <Link href="/admin/approvals" className="font-semibold text-night-900 underline">
                Admin approvals
              </Link>
              .
            </p>
          )}

          <div className="mt-4 rounded-xl border border-[#c9a66b]/50 bg-[#f8f4ea] px-4 py-3 dark:bg-[#102033]">
            <h3 className="text-sm font-semibold text-[#10264a] dark:text-[#f8f4ea]">Pastoral care</h3>
            <p className="mt-1 text-xs leading-snug text-night-600">
              Admin assigns one Senior Pastor and one Associate Pastor. Each role belongs to only
              one person and is separate from the general Pastors calendar group.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {pastoralRoleOptions.map((option) => {
                const isAssigned = person.pastoralRole === option.role;
                return (
                  <Button
                    key={option.role}
                    variant={isAssigned ? "secondary" : "primary"}
                    disabled={busy}
                    onClick={() =>
                      setPastoralRole(option.role, isAssigned ? null : person.id)
                    }
                  >
                    {isAssigned ? `Remove ${option.label}` : `Assign ${option.label}`}
                  </Button>
                );
              })}
            </div>
            {person.pastoralRole ? (
              <p className="mt-2 text-xs font-semibold text-violet-900">
                Current role: {PASTORAL_ROLE_LABELS[person.pastoralRole]}
              </p>
            ) : null}
          </div>

          <p className="mt-3 text-sm text-night-600 dark:text-sand-300">
            Joined {new Date(person.createdAt).toLocaleDateString()} · {campusName}
          </p>
        </section>
      </div>

      <section>
        <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Church involvement</h3>
        <p className="mt-1 text-sm text-night-700 dark:text-sand-200">
          {participationTypeLabel(person.participationType ?? "member")} at {campusName}. Account standing is {standing}.
          {person.pastoralRole ? ` Pastoral role: ${PASTORAL_ROLE_LABELS[person.pastoralRole]}.` : ""}
        </p>
      </section>

      {canViewGiving ? (
        <section>
          <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Giving history</h3>
          <p className="mt-1 text-sm text-night-700 dark:text-sand-200">
            Gift amounts stay in the Finance workspace.
          </p>
          <Link href={`/admin/giving?member=${encodeURIComponent(person.id)}`} className="mt-2 inline-flex min-h-11 items-center font-semibold text-[#10264a] underline dark:text-[#e7c98a]">
            Open giving records
          </Link>
        </section>
      ) : null}

      <section>
        <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Communication preferences</h3>
        <ul className="mt-2 space-y-1 text-sm text-night-700 dark:text-sand-200">
          <li>Push notifications: {person.notifications?.push ? "On" : "Off"}</li>
          <li>Messages: {person.notifications?.messages ? "On" : "Off"}</li>
          <li>Announcements: {person.notifications?.announcements ? "On" : "Off"}</li>
          <li>Worship: {person.notifications?.worship ? "On" : "Off"}</li>
          <li>Kids: {person.notifications?.kids ? "On" : "Off"}</li>
        </ul>
        <p className="mt-2 text-sm text-night-600 dark:text-sand-300">
          Consent records stay in{" "}
          <Link href="/admin/communications" className="font-semibold underline">Communications</Link>.
          These switches are the account settings already saved. This page does not send a message.
        </p>
      </section>

      <section className="border-t border-[#10264a]/10 pt-4 dark:border-white/10">
        <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Family and household</h3>
        <p className="mt-1 text-sm text-night-600">
          Household members used for kids check-in and family updates.
        </p>

        {person.family.length === 0 ? (
          <p className="mt-3 text-sm text-night-500">No family members on file.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {person.family.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between rounded-xl bg-sand-50 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-night-900">{member.name}</p>
                  <p className="text-night-500 capitalize">
                    {member.relationship}
                    {member.birthYear ? ` · born ${member.birthYear}` : ""}
                  </p>
                  {member.notes && (
                    <p className="mt-1 text-xs text-night-500">{member.notes}</p>
                  )}
                  {member.relationship === "child" && member.allergies && (
                    <p className="mt-1 text-amber-700">Allergy: {member.allergies}</p>
                  )}
                  {member.relationship === "child" && member.medicalNotes && (
                    <p className="mt-1 text-red-700">Medical: {member.medicalNotes}</p>
                  )}
                  {member.relationship === "child" &&
                    member.authorizedPickup &&
                    member.authorizedPickup.length > 0 && (
                      <p className="mt-1 text-xs text-night-500">
                        Pickup: {member.authorizedPickup.map((contact) => contact.name).join(", ")}
                      </p>
                    )}
                </div>
                <div className="flex gap-3">
                  {member.relationship === "child" && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMemberId(member.id);
                        setChildAllergies(member.allergies ?? "");
                        setChildMedicalNotes(member.medicalNotes ?? "");
                        setPickupName(member.authorizedPickup?.[0]?.name ?? "");
                        setPickupPhone(member.authorizedPickup?.[0]?.phone ?? "");
                      }}
                      className="text-night-700 hover:underline"
                      disabled={busy}
                    >
                      Edit safety
                    </button>
                  )}
                  <button
                  type="button"
                  onClick={() => removeFamilyMember(member.id)}
                  className="text-red-600 hover:underline"
                  disabled={busy}
                >
                  Remove
                </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {editingMemberId && (
          <div className="mt-4 rounded-xl border border-night-900/10 bg-sand-50 p-4">
            <p className="text-sm font-medium text-night-900">Update child safety info</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input
                value={childAllergies}
                onChange={(event) => setChildAllergies(event.target.value)}
                placeholder="Allergies"
                className="rounded-xl border border-night-900/10 bg-white px-3 py-2.5 text-sm"
              />
              <input
                value={childMedicalNotes}
                onChange={(event) => setChildMedicalNotes(event.target.value)}
                placeholder="Medical notes"
                className="rounded-xl border border-night-900/10 bg-white px-3 py-2.5 text-sm"
              />
              <input
                value={pickupName}
                onChange={(event) => setPickupName(event.target.value)}
                placeholder="Authorized pickup name"
                className="rounded-xl border border-night-900/10 bg-white px-3 py-2.5 text-sm"
              />
              <input
                value={pickupPhone}
                onChange={(event) => setPickupPhone(event.target.value)}
                placeholder="Authorized pickup phone"
                className="rounded-xl border border-night-900/10 bg-white px-3 py-2.5 text-sm"
              />
            </div>
            <div className="mt-3 flex gap-2">
              <Button onClick={() => saveFamilyMember(editingMemberId)} disabled={busy}>
                Save child info
              </Button>
              <Button variant="secondary" onClick={() => setEditingMemberId(null)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <input
            value={familyName}
            onChange={(event) => setFamilyName(event.target.value)}
            placeholder="Name"
            className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
          />
          <select
            value={relationship}
            onChange={(event) =>
              setRelationship(event.target.value as typeof relationship)
            }
            className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
          >
            {relationships.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <input
            value={birthYear}
            onChange={(event) => setBirthYear(event.target.value)}
            placeholder="Birth year"
            className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
          />
        </div>
        {relationship === "child" && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input
              value={childAllergies}
              onChange={(event) => setChildAllergies(event.target.value)}
              placeholder="Allergies (optional)"
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
            <input
              value={childMedicalNotes}
              onChange={(event) => setChildMedicalNotes(event.target.value)}
              placeholder="Medical notes (optional)"
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
            <input
              value={pickupName}
              onChange={(event) => setPickupName(event.target.value)}
              placeholder="Authorized pickup name"
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
            <input
              value={pickupPhone}
              onChange={(event) => setPickupPhone(event.target.value)}
              placeholder="Authorized pickup phone"
              className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm outline-none ring-night-900/5 focus:ring-2"
            />
          </div>
        )}
        <Button className="mt-3" variant="secondary" onClick={addFamilyMember} disabled={busy}>
          Add family member
        </Button>
      </section>

      <section>
        <h3 className="font-display text-lg font-semibold text-[#10264a] dark:text-[#f8f4ea]">Account management</h3>
        <p className="mt-1 text-sm text-night-600 dark:text-sand-300">Role and campus are saved with personal information. The account id is for server configuration.</p>
      </section>

      {message && (
        <p className="rounded-xl bg-[#f8f4ea] px-4 py-3 text-sm text-[#10264a] dark:bg-[#102033] dark:text-[#f8f4ea]" role="status">{message}</p>
      )}
    </div>
  );
}
