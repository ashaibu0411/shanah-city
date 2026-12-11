"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAppShell } from "@/components/app/AppShellContext";
import { useApp } from "@/components/app/AppProvider";
import { CoupleAccountLinkPanel } from "@/components/profile/CoupleAccountLinkPanel";
import { DeleteAccountPanel } from "@/components/auth/DeleteAccountPanel";
import { MemberGivingHistory } from "@/components/give/MemberGivingHistory";
import { ProfileAvatarUpload } from "@/components/auth/ProfileAvatarUpload";
import { MemberEventRsvps } from "@/components/calendar/MemberEventRsvps";
import { MemberAttendanceHistory } from "@/components/attendance/MemberAttendanceHistory";
import { SaveChurchContact } from "@/components/communications/SaveChurchContact";
import { PushNotificationSettings } from "@/components/notifications/PushNotificationSettings";
import { LeaderTrainingPanel } from "@/components/profile/LeaderTrainingPanel";
import { ParticipationTypePicker } from "@/components/profile/ParticipationTypePicker";
import { SaveActionButton } from "@/components/ui/SaveActionButton";
import { Button, Card, PageHeader } from "@/components/ui";
import type { MemberParticipationType } from "@/lib/member-participation";
import {
  participationTypeDescription,
} from "@/lib/member-participation";
import { campuses, getCampus, site } from "@/lib/site";
import { BIRTHDAY_EXISTING_NOTICE, BIRTHDAY_FAMILY_NOTICE, BIRTHDAY_MONTHS, initialKeepPrivate } from "@/lib/birthday-center";
import { profileFieldsDirty, type ProfileDraft } from "@/lib/profile-save";
import { getPublicDisplayFirstName, getPublicDisplayName } from "@/lib/member-display-name";

const relationships = [
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "sibling", label: "Sibling" },
  { value: "other", label: "Other" },
] as const;

export function MemberProfile() {
  const router = useRouter();
  const { isMobileApp } = useAppShell();
  const { user, activity, loading, signOut, setUser, refresh, permissions } = useAuth();
  const { setCampusId } = useApp();

  const blankDraft: ProfileDraft = {
    name: "",
    displayName: "",
    phone: "",
    birthMonth: "1",
    birthDay: "",
    keepPrivate: true,
    notifyBirthday: false,
    minor: false,
  };
  const [draft, setDraft] = useState<ProfileDraft>(blankDraft);
  const [savedDraft, setSavedDraft] = useState<ProfileDraft>(blankDraft);
  const [profileReady, setProfileReady] = useState(false);
  const [profileConfirmed, setProfileConfirmed] = useState(false);
  const [preservedNotice, setPreservedNotice] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [participationType, setParticipationType] = useState<MemberParticipationType>("member");
  const [savedParticipation, setSavedParticipation] = useState<MemberParticipationType>("member");
  const [participationConfirmed, setParticipationConfirmed] = useState(false);
  const [participationMessage, setParticipationMessage] = useState<string | null>(null);
  const [participationSaving, setParticipationSaving] = useState(false);
  const [inAnyGroup, setInAnyGroup] = useState(false);

  const [memberName, setMemberName] = useState("");
  const [relationship, setRelationship] =
    useState<(typeof relationships)[number]["value"]>("child");
  const [birthYear, setBirthYear] = useState("");
  const [childAllergies, setChildAllergies] = useState("");
  const [childMedicalNotes, setChildMedicalNotes] = useState("");
  const [pickupName, setPickupName] = useState("");
  const [pickupPhone, setPickupPhone] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [familyFeedback, setFamilyFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [addingFamily, setAddingFamily] = useState(false);
  const [familySaving, setFamilySaving] = useState(false);
  const profileLock = useRef(false);
  const connectionLock = useRef(false);
  const familyLock = useRef(false);
  const [familyConfirmed, setFamilyConfirmed] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/sign-in");
    }
    if (user) setCampusId(user.campusId);
  }, [user, loading, router, setCampusId]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const participation = user.participationType ?? "member";
    setParticipationType(participation);
    setSavedParticipation(participation);
    const personal: ProfileDraft = {
      name: user.name,
      displayName: user.displayName ?? "",
      phone: user.phone ?? "",
      birthMonth: "1",
      birthDay: "",
      keepPrivate: true,
      notifyBirthday: false,
      minor: false,
    };
    setDraft(personal);
    setSavedDraft(personal);
    setProfileReady(true);
    void fetch("/api/birthday", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (cancelled) return;
        const birthday = response.ok ? payload?.birthday : null;
        const persisted: ProfileDraft = {
          ...personal,
          birthMonth: birthday?.month ? String(birthday.month) : "1",
          birthDay: birthday?.day ? String(birthday.day) : "",
          keepPrivate: initialKeepPrivate({
            hasSavedChoice: Boolean(birthday?.month),
            shareInCommunity: Boolean(birthday?.shareInCommunity),
            newEligibleAdult: false,
          }),
          notifyBirthday: Boolean(birthday?.notifyInApp),
          minor: Boolean(birthday?.isMinor),
        };
        setSavedDraft(persisted);
        setDraft((current) => ({
          ...persisted,
          name: current.name,
          displayName: current.displayName,
          phone: current.phone,
          birthMonth: current.birthMonth !== personal.birthMonth ? current.birthMonth : persisted.birthMonth,
          birthDay: current.birthDay !== personal.birthDay ? current.birthDay : persisted.birthDay,
          keepPrivate: current.keepPrivate !== personal.keepPrivate ? current.keepPrivate : persisted.keepPrivate,
          notifyBirthday: current.notifyBirthday !== personal.notifyBirthday ? current.notifyBirthday : persisted.notifyBirthday,
          minor: current.minor !== personal.minor ? current.minor : persisted.minor,
        }));
        setPreservedNotice(birthday?.celebrationPolicy === "preserved");
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/groups?mine=1")
      .then((response) => response.json())
      .then((data) => {
        const groups = Array.isArray(data.groups) ? data.groups : [];
        setInAnyGroup(groups.some((group: { isMember?: boolean }) => group.isMember));
      })
      .catch(() => setInAnyGroup(false));
  }, [user?.id]);

  if (loading || !user) {
    return <p className="text-night-600">Loading your profile...</p>;
  }

  const campus = getCampus(user.campusId);
  const profileDirty = profileReady && profileFieldsDirty(draft, savedDraft);
  const connectionDirty = participationType !== savedParticipation;

  function editDraft(partial: Partial<ProfileDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
    setProfileConfirmed(false);
  }

  async function saveParticipationType() {
    if (connectionLock.current || !connectionDirty) return;
    connectionLock.current = true;
    setParticipationSaving(true);
    setParticipationConfirmed(false);
    setParticipationMessage(null);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participationType }),
      });
      const data = await response.json();
      if (response.ok && data.user) {
        const next = data.user.participationType ?? participationType;
        setSavedParticipation(next);
        setParticipationType(next);
        setParticipationConfirmed(true);
        setUser(data.user);
      } else {
        setParticipationMessage(data.error ?? "Could not update connection type.");
      }
    } catch {
      setParticipationMessage("Could not update connection type.");
    } finally {
      connectionLock.current = false;
      setParticipationSaving(false);
    }
  }

  async function saveProfile() {
    if (profileLock.current || !profileDirty) return;
    profileLock.current = true;
    setProfileSaving(true);
    setProfileConfirmed(false);
    setProfileError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          displayName: draft.displayName,
          phone: draft.phone,
          campusId: user!.campusId,
          birthMonth: Number(draft.birthMonth),
          birthDay: Number(draft.birthDay),
          keepPrivate: draft.keepPrivate,
          notifyInApp: draft.notifyBirthday,
          isMinor: draft.minor,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setProfileError(data.error ?? "Could not save your profile.");
        return;
      }
      const birthday = data.birthday;
      const next: ProfileDraft = {
        name: data.user?.name ?? draft.name,
        displayName: data.user?.displayName ?? "",
        phone: data.user?.phone ?? "",
        birthMonth: birthday?.month ? String(birthday.month) : draft.birthMonth,
        birthDay: birthday?.day ? String(birthday.day) : draft.birthDay,
        keepPrivate: birthday ? !Boolean(birthday.shareInCommunity) : draft.keepPrivate,
        notifyBirthday: birthday ? Boolean(birthday.notifyInApp) : draft.notifyBirthday,
        minor: birthday ? Boolean(birthday.isMinor) : draft.minor,
      };
      setDraft(next);
      setSavedDraft(next);
      setProfileConfirmed(true);
      setPreservedNotice(false);
      if (data.user) setUser(data.user);
    } catch {
      setProfileError("Could not save your profile.");
    } finally {
      profileLock.current = false;
      setProfileSaving(false);
    }
  }

  async function addFamilyMember() {
    if (familyLock.current) return;
    familyLock.current = true;
    if (!memberName.trim()) {
      setFamilyFeedback({ ok: false, text: "Enter a name before adding." });
      return;
    }
    setAddingFamily(true);
    setFamilyFeedback(null);
    const addedName = memberName.trim();
    const payload: Record<string, unknown> = {
      action: "add_family",
      name: addedName,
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
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setFamilyFeedback({
          ok: false,
          text: data.error ?? "Could not add family member. Try again.",
        });
        return;
      }
      if (data.user) {
        setUser(data.user);
      } else {
        await refresh();
      }
      setMemberName("");
      setBirthYear("");
      setChildAllergies("");
      setChildMedicalNotes("");
      setPickupName("");
      setPickupPhone("");
      setFamilyFeedback({ ok: true, text: `${addedName} added to your family.` });
    } catch {
      setFamilyFeedback({ ok: false, text: "Could not add family member. Check your connection." });
    } finally {
      familyLock.current = false;
      setAddingFamily(false);
    }
  }

  async function saveFamilyMember(memberId: string) {
    const member = user!.family.find((entry) => entry.id === memberId);
    if (!member || familyLock.current) return;
    familyLock.current = true;
    setFamilyConfirmed(false);
    setFamilySaving(true);
    setFamilyFeedback(null);
    try {
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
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
          : member.authorizedPickup,
      }),
    });
    const data = await response.json();
    if (response.ok) {
      setUser(data.user);
      setEditingMemberId(null);
      setChildAllergies("");
      setChildMedicalNotes("");
      setPickupName("");
      setPickupPhone("");
      setFamilyConfirmed(true);
      setFamilyFeedback({ ok: true, text: "Child info saved." });
    } else {
      setFamilyFeedback({ ok: false, text: data.error ?? "Could not save child info." });
    }
    } catch {
      setFamilyFeedback({ ok: false, text: "Could not save child info." });
    } finally {
      familyLock.current = false;
      setFamilySaving(false);
    }
  }

  async function removeMember(memberId: string) {
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove_family", memberId }),
    });
    const data = await response.json();
    if (response.ok) {
      setUser(data.user);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="My account"
        title={`Welcome, ${getPublicDisplayFirstName(user)}`}
        description="Your Shanah City member profile, family tree, and activity."
      />

      <div className={`${isMobileApp ? "mb-3 gap-2" : "mb-6 gap-3"} flex flex-wrap`}>
        <Button href="/messages" className={isMobileApp ? "!px-3 !py-2 text-xs" : ""}>
          Messages
        </Button>
        <Button href="/comms/request" variant="secondary" className={isMobileApp ? "!px-3 !py-2 text-xs" : ""}>
          Comms request
        </Button>
        {(permissions.canManageAdmin ||
          permissions.canReviewMinistryReports ||
          permissions.canAccessFinance) && (
          <Button href="/admin" variant="secondary">
            Admin portal
          </Button>
        )}
        {permissions.canAccessWorshipPlanner && (
          <Button href="/worship" variant="secondary">
            Worship planner
          </Button>
        )}
        {permissions.canAccessKidsMinistry && (
          <Button href="/kids-ministry" variant="secondary">
            Kids ministry
          </Button>
        )}
        {permissions.canWriteDevotions && (
          <Button href="/admin/devotions" variant="secondary">
            Write devotions
          </Button>
        )}
        {permissions.canAccessMarriageCounselorAssignments && (
          <Button href="/marriage/admin/counselor-assignments" variant="secondary">
            Counselor assignments
          </Button>
        )}
      </div>

      <div className={`grid ${isMobileApp ? "gap-3" : "gap-6 lg:grid-cols-3"}`}>
        <div className={`${isMobileApp ? "space-y-3" : "space-y-6 lg:col-span-2"}`}>
          <Card>
            <ProfileAvatarUpload user={user} onUpdated={setUser} />
          </Card>
          <Card className={isMobileApp ? "!p-3.5" : ""}>
            <h2 className={`font-display font-semibold text-night-900 ${isMobileApp ? "text-base" : "text-xl"}`}>
              Profile
            </h2>
            <div className={`mt-3 grid gap-2.5 ${isMobileApp ? "grid-cols-1" : "sm:grid-cols-2"}`}>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-night-600">Full name</span>
                <input
                  value={draft.name}
                  onChange={(event) => editDraft({ name: event.target.value })}
                  className="w-full rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-night-600">Display name</span>
                <input
                  value={draft.displayName}
                  onChange={(event) => editDraft({ displayName: event.target.value })}
                  placeholder={draft.name || "How others see you"}
                  maxLength={50}
                  className="w-full rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
                />
              </label>
              <p className={`text-xs text-night-500 ${isMobileApp ? "" : "sm:col-span-2"}`}>
                Others see{" "}
                <span className="font-semibold text-night-800">
                  {getPublicDisplayName({ name: draft.name, displayName: draft.displayName })}
                </span>{" "}
                in chat, community, and groups.
              </p>
              <input
                value={user.email}
                disabled
                className="rounded-xl border border-night-900/10 bg-sand-100 px-3 py-2 text-sm text-night-500"
              />
              <input
                value={draft.phone}
                onChange={(event) => editDraft({ phone: event.target.value })}
                placeholder="Phone"
                className="rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
              />
              <input
                value={campus.name}
                disabled
                className="rounded-xl border border-night-900/10 bg-sand-100 px-3 py-2 text-sm text-night-500"
              />
              <label id="birthday" className="block space-y-1">
                <span className="text-xs font-medium text-night-600">Birth month</span>
                <select
                  className="w-full min-h-11 rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-transparent"
                  value={draft.birthMonth}
                  onChange={(event) => editDraft({ birthMonth: event.target.value })}
                  required
                >
                  {BIRTHDAY_MONTHS.map((label, index) => (
                    <option key={label} value={index + 1}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-night-600">Birth day</span>
                <input
                  inputMode="numeric"
                  min={1}
                  max={31}
                  required
                  value={draft.birthDay}
                  onChange={(event) => editDraft({ birthDay: event.target.value })}
                  placeholder="Day"
                  className="w-full min-h-11 rounded-xl border border-night-900/10 bg-white px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2 dark:border-white/15 dark:bg-transparent"
                />
              </label>
              <div className={`space-y-2 text-sm leading-relaxed text-night-700 dark:text-sand-200 ${isMobileApp ? "" : "sm:col-span-2"}`}>
                <p>{BIRTHDAY_FAMILY_NOTICE}</p>
                {preservedNotice ? <p>{BIRTHDAY_EXISTING_NOTICE}</p> : null}
                <p className="text-xs text-night-500">Month and day are required. The year is not collected. Celebrations stay off until January 1, 2027.</p>
              </div>
              <label className={`flex min-h-11 items-center gap-2 text-sm ${isMobileApp ? "" : "sm:col-span-2"}`}>
                <input type="checkbox" checked={draft.keepPrivate} onChange={(event) => editDraft({ keepPrivate: event.target.checked })} />
                Keep my birthday private.
              </label>
              <label className={`flex min-h-11 items-center gap-2 text-sm ${isMobileApp ? "" : "sm:col-span-2"}`}>
                <input type="checkbox" checked={draft.notifyBirthday} onChange={(event) => editDraft({ notifyBirthday: event.target.checked })} />
                Optional in-app reminder on my birthday. No text or email.
              </label>
              <label className={`flex min-h-11 items-center gap-2 text-sm ${isMobileApp ? "" : "sm:col-span-2"}`}>
                <input type="checkbox" checked={draft.minor} onChange={(event) => editDraft({ minor: event.target.checked, keepPrivate: event.target.checked ? true : draft.keepPrivate })} />
                I am under 18. A guardian must approve a celebration.
              </label>
            </div>
            {profileError ? <p className="mt-2.5 text-sm text-rose-700" role="alert">{profileError}</p> : null}
            {message && <p className="mt-2.5 text-sm text-emerald-700">{message}</p>}
            <SaveActionButton
              className="mt-3"
              dirty={profileDirty}
              saving={profileSaving}
              persisted={profileConfirmed}
              onClick={() => void saveProfile()}
              saveLabel="Save profile"
              savedLabel="Profile saved."
            />
          </Card>

          <Card className={isMobileApp ? "!p-3.5" : ""}>
            <h2
              className={`font-display font-semibold text-night-900 ${isMobileApp ? "text-base" : "text-xl"}`}
            >
              Church connection
            </h2>
            <p className="mt-1 text-sm text-night-600">
              {participationTypeDescription(participationType, inAnyGroup)}
            </p>
            <div className="mt-4">
              <ParticipationTypePicker
                value={participationType}
                onChange={(value) => {
                  setParticipationType(value);
                  setParticipationConfirmed(false);
                }}
                emphasizeNoGroups={!inAnyGroup}
                name="profile-participationType"
              />
            </div>
            {participationMessage && participationMessage !== "Connection type updated." ? (
              <p className="mt-2 text-sm text-rose-700" role="alert">{participationMessage}</p>
            ) : null}
            <SaveActionButton
              className="mt-3"
              dirty={connectionDirty}
              saving={participationSaving}
              persisted={participationConfirmed}
              onClick={() => void saveParticipationType()}
              saveLabel="Save connection type"
              savedLabel="Connection saved."
            />
            {!inAnyGroup ? (
              <p className="mt-3 text-sm text-night-600">
                Browse{" "}
                <a href="/groups" className="font-semibold text-clay-600 underline">
                  Groups
                </a>{" "}
                when you&apos;re ready to join a ministry team.
              </p>
            ) : null}
          </Card>

          <MemberGivingHistory />
          {permissions.canManageBirthdays ? (
            <Button href="/admin/birthdays" variant="secondary">Birthday Celebration Center</Button>
          ) : null}
          <PushNotificationSettings />
          <SaveChurchContact variant="app" />

          <Card className={isMobileApp ? "!p-3.5" : ""}>
            <h2 className={`font-display font-semibold text-night-900 ${isMobileApp ? "text-base" : "text-xl"}`}>
              Family tree
            </h2>
            <p className="mt-1 text-sm text-night-600">
              Add household members for faster kids check-in and family updates.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <input
                value={memberName}
                onChange={(event) => setMemberName(event.target.value)}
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
                placeholder="Birth year (optional)"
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
            <Button
              className="mt-3"
              variant="secondary"
              onClick={addFamilyMember}
              disabled={addingFamily || !memberName.trim()}
            >
              {addingFamily ? "Saving…" : "Add family member"}
            </Button>
            {familyFeedback ? (
              <p
                className={`mt-2 text-sm ${familyFeedback.ok ? "text-emerald-700" : "text-red-700"}`}
                role="status"
              >
                {familyFeedback.text}
              </p>
            ) : null}

            {user.family.length === 0 ? (
              <p className="mt-4 text-sm text-night-500">No family members added yet.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {user.family.map((member) => (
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
                      {member.relationship === "child" && member.allergies && (
                        <p className="text-amber-700">Allergy: {member.allergies}</p>
                      )}
                      {member.relationship === "child" && member.medicalNotes && (
                        <p className="text-red-700">Medical: {member.medicalNotes}</p>
                      )}
                    </div>
                    <div className="flex gap-3">
                      {member.relationship === "child" && (
                        <button
                          type="button"
                          onClick={() => {
                            setFamilyConfirmed(false);
                            setEditingMemberId(member.id);
                            setChildAllergies(member.allergies ?? "");
                            setChildMedicalNotes(member.medicalNotes ?? "");
                            setPickupName(member.authorizedPickup?.[0]?.name ?? "");
                            setPickupPhone(member.authorizedPickup?.[0]?.phone ?? "");
                          }}
                          className="text-night-700 hover:underline"
                        >
                          Edit
                        </button>
                      )}
                      <button
                      type="button"
                      onClick={() => removeMember(member.id)}
                      className="text-red-600 hover:underline"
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
                  <SaveActionButton
                    dirty={(() => {
                      const member = user.family.find((entry) => entry.id === editingMemberId);
                      if (!member) return false;
                      return (
                        childAllergies !== (member.allergies ?? "") ||
                        childMedicalNotes !== (member.medicalNotes ?? "") ||
                        pickupName !== (member.authorizedPickup?.[0]?.name ?? "") ||
                        pickupPhone !== (member.authorizedPickup?.[0]?.phone ?? "")
                      );
                    })()}
                    saving={familySaving}
                    persisted={familyConfirmed}
                    onClick={() => void saveFamilyMember(editingMemberId)}
                    saveLabel="Save child info"
                    savedLabel="Child info saved."
                  />
                  <Button variant="secondary" onClick={() => setEditingMemberId(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className={isMobileApp ? "!p-3.5" : ""}>
            <CoupleAccountLinkPanel />
          </Card>

          <LeaderTrainingPanel />
          <DeleteAccountPanel />
        </div>

        <div className={isMobileApp ? "space-y-3" : "space-y-6"}>
          <Card className={isMobileApp ? "!p-3.5" : ""}>
            <h2 className={`font-display font-semibold text-night-900 ${isMobileApp ? "text-base" : "text-lg"}`}>
              Quick links
            </h2>
            <ul className={`mt-2.5 text-sm ${isMobileApp ? "divide-y divide-night-900/5" : "space-y-2"}`}>
              <li className={isMobileApp ? "py-2" : ""}>
                <a href="/check-in" className="font-medium text-night-800 hover:underline">
                  Kids check-in →
                </a>
              </li>
              {permissions.canAccessKidsMinistry && (
                <li className={isMobileApp ? "py-2" : ""}>
                  <a href="/kids-ministry" className="font-medium text-night-800 hover:underline">
                    Kids ministry dashboard →
                  </a>
                </li>
              )}
              <li className={isMobileApp ? "py-2" : ""}>
                <a href="/give" className="font-medium text-night-800 hover:underline">
                  Give →
                </a>
              </li>
              <li className={isMobileApp ? "py-2" : ""}>
                <a href="/community" className="font-medium text-night-800 hover:underline">
                  Community →
                </a>
              </li>
              <li className={isMobileApp ? "py-2" : ""}>
                <a href="/calendar" className="font-medium text-night-800 hover:underline">
                  Calendars →
                </a>
              </li>
            </ul>
          </Card>

          <Card className={isMobileApp ? "!p-3.5" : ""}>
            <h2 className={`font-display font-semibold text-night-900 ${isMobileApp ? "text-base" : "text-lg"}`}>
              Recent activity
            </h2>
            {activity.length === 0 ? (
              <p className={`text-sm text-night-500 ${isMobileApp ? "mt-2" : "mt-3"}`}>No activity yet.</p>
            ) : (
              <ul className={`text-sm text-night-600 ${isMobileApp ? "mt-2 divide-y divide-night-900/5" : "mt-3 space-y-2"}`}>
                {activity.map((item) => (
                  <li key={item.id} className="rounded-lg bg-sand-50 px-3 py-2">
                    {item.label}
                    <span className="block text-xs text-night-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <MemberEventRsvps />
          <MemberAttendanceHistory />

          <Card
            className={
              isMobileApp
                ? "mobile-premium-surface border border-night-900/8 bg-gradient-to-br from-clay-50/80 via-white to-sand-50/90 text-night-900"
                : "bg-night-900 text-sand-50"
            }
          >
            <h2 className="font-display text-lg font-semibold">Member tools</h2>
            <ul
              className={`mt-3 space-y-2 text-sm ${
                isMobileApp ? "text-night-700" : "text-sand-200/90"
              }`}
            >
              <li>• Giving history on your profile</li>
              <li>• Sermon watch history</li>
              <li>• Volunteer hours</li>
            </ul>
            {permissions.canManageAdmin && (
              <p className={`mt-3 text-sm ${isMobileApp ? "text-night-600" : "text-sand-200"}`}>
                Admins can record gifts under{" "}
                <a href="/admin/giving" className="font-semibold underline">
                  Giving records
                </a>
                .
              </p>
            )}
            <p className={`mt-3 text-xs ${isMobileApp ? "text-night-500" : "text-sand-400"}`}>
              Member since {new Date(user.createdAt).toLocaleDateString()}
            </p>
            <Button
              variant="secondary"
              className="mt-4"
              onClick={async () => {
                await signOut();
                router.push("/");
              }}
            >
              Sign out
            </Button>
          </Card>
        </div>
      </div>

      <p className="mt-6 text-sm text-night-500">
        Questions? Contact {site.email}
      </p>
    </>
  );
}
