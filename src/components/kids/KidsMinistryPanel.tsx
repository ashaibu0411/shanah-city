"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type {
  KidsIncident,
  KidsLesson,
  KidsRosterEntry,
  KidsRoomHeadcount,
} from "@/lib/kids-types";
import type { KidsAttendanceSummary } from "@/lib/kids-server";
import "@/components/kids/kids-workspace.css";
import { KidsCurriculumReview } from "@/components/kids/KidsCurriculumReview";
import { KidsArrivalQueue } from "@/components/kids/KidsArrivalQueue";
import { KidsParentAlerts } from "@/components/kids/KidsParentAlerts";
import { Button, Card } from "@/components/ui";
import { SMS_CONSENT_DISCLOSURE_TEXT } from "@/lib/sms-consent-copy";
import { useAuth } from "@/components/auth/AuthProvider";
import type { KidsChildSearchResult } from "@/lib/kids-workspace-types";
import type {
  KidsAnnouncement,
  KidsLeaderSnapshot,
  KidsLessonCompletion,
  KidsTeacherAssignment,
  KidsVolunteerProfile,
} from "@/lib/kids-workspace-types";
import {
  KidsLeaderTab,
  KidsLessonCompletionButton,
  KidsRegisteredChildPicker,
  KidsTeacherHomeTab,
  KidsTeamTab,
  KidsTrainingTab,
} from "@/components/kids/KidsMinistryWorkspaceTabs";

type MinistryData = {
  roster: KidsRosterEntry[];
  rosterForRoom?: KidsRosterEntry[];
  directory: { childName: string; parentName: string; ageGroup: string; parentUserId?: string; allergies?: string; medicalNotes?: string; authorizedPickup?: { name: string; phone?: string }[] }[];
  headcount: KidsRoomHeadcount[];
  lessons: KidsLesson[];
  incidents: KidsIncident[];
  weekStarting: string;
  serviceDate?: string;
  services: string[];
  ageGroups: string[];
  canManageKidsMinistry: boolean;
  todayAssignment?: KidsTeacherAssignment | null;
  myLesson?: KidsLesson | null;
  assignments?: KidsTeacherAssignment[];
  announcements?: KidsAnnouncement[];
  completions?: KidsLessonCompletion[];
  leaderSnapshot?: KidsLeaderSnapshot | null;
  safeguardingGuideUrl?: string;
  volunteers?: KidsVolunteerProfile[];
  myVolunteerProfile?: KidsVolunteerProfile | null;
  attendance?: KidsAttendanceSummary;
};

const ROOM_TINTS = ["#E9E2DA", "#DFE6DF", "#E5E1E7", "#ECE0E5"];

const tabs = [
  { id: "home", label: "Overview" },
  { id: "checkin", label: "Check in" },
  { id: "roster", label: "Roster" },
  { id: "pickup", label: "Pickup" },
  { id: "curriculum", label: "Curriculum" },
  { id: "lessons", label: "Weekly lessons" },
  { id: "classrooms", label: "Classrooms" },
  { id: "team", label: "Team" },
  { id: "leader", label: "Leader" },
  { id: "training", label: "Training" },
  { id: "incidents", label: "Incidents" },
  { id: "settings", label: "Settings" },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function KidsMinistryPanel({
  initialWeek,
  initialService,
  initialTab,
  initialCurriculumRoom,
  initialCurriculumWeek,
  initialCurriculumSection,
  performanceLink,
}: {
  initialWeek?: string;
  initialService?: string;
  initialTab?: string;
  initialCurriculumRoom?: string;
  initialCurriculumWeek?: string;
  initialCurriculumSection?: string;
  performanceLink?: ReactNode;
}) {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabId>(initialTab === "curriculum" ? "curriculum" : initialTab === "lessons" ? "lessons" : "home");
  useEffect(() => {
    if (initialTab === "curriculum" || initialTab === "lessons") setTab(initialTab);
  }, [initialTab, initialCurriculumRoom]);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); }, [tab]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [contactEntry, setContactEntry] = useState<KidsRosterEntry | null>(null);
  const [detailEntry, setDetailEntry] = useState<KidsRosterEntry | null>(null);
  const [rosterQuery, setRosterQuery] = useState("");
  const [rosterRoom, setRosterRoom] = useState("all");
  const [rosterStatus, setRosterStatus] = useState("all");
  const [service, setService] = useState(initialService ?? "Sunday Morning");
  const [weekStarting, setWeekStarting] = useState(initialWeek ?? "");
  const [data, setData] = useState<MinistryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadSequence = useRef(0);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [childSearch, setChildSearch] = useState("");
  const [linkedParentUserId, setLinkedParentUserId] = useState("");
  const [familyMemberId, setFamilyMemberId] = useState("");
  const [registeredChildren, setRegisteredChildren] = useState<KidsChildSearchResult[]>([]);
  const [alertingId, setAlertingId] = useState("");
  const [childName, setChildName] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [room, setRoom] = useState<string>("Preschool (3-5)");
  const [pickupName, setPickupName] = useState("");
  const [pickupPhone, setPickupPhone] = useState("");
  const [smsConsent, setSmsConsent] = useState(false);
  const [checkinNotes, setCheckinNotes] = useState("");
  const [allergies, setAllergies] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [lastCheckin, setLastCheckin] = useState<{ childName: string; securityCode: string; pickupAccessUrl?: string | null } | null>(null);
  const [pickupId, setPickupId] = useState("");
  const [securityCode, setSecurityCode] = useState("");
  const [pickupAdultName, setPickupAdultName] = useState("");
  const [photoIdVerified, setPhotoIdVerified] = useState(false);
  const [pickupBusy, setPickupBusy] = useState(false);
  const pickupInFlight = useRef(false);

  const [lessonAgeGroup, setLessonAgeGroup] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [lessonMemoryVerse, setLessonMemoryVerse] = useState("");
  const [lessonBibleStory, setLessonBibleStory] = useState("");
  const [lessonObjectives, setLessonObjectives] = useState("");
  const [lessonActivities, setLessonActivities] = useState("");
  const [lessonMaterialsUrl, setLessonMaterialsUrl] = useState("");

  const [incidentChild, setIncidentChild] = useState("");
  const [incidentAgeGroup, setIncidentAgeGroup] = useState("");
  const [incidentSummary, setIncidentSummary] = useState("");
  const [incidentDetails, setIncidentDetails] = useState("");
  const [incidentSeverity, setIncidentSeverity] =
    useState<KidsIncident["severity"]>("minor");
  const [incidentCheckInId, setIncidentCheckInId] = useState("");
  const [incidentParentUserId, setIncidentParentUserId] = useState("");

  const load = useCallback(async (options?: { silent?: boolean }) => {
    const sequence = ++loadSequence.current;
    if (!options?.silent) setLoading(true);
    const params = new URLSearchParams({ service });
    if (weekStarting) params.set("week", weekStarting);

    try {
      const response = await fetch(`/api/kids/ministry?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json();
      if (sequence !== loadSequence.current) return;
      if (!response.ok) {
        setLoadError(payload.error ?? "Could not load kids ministry data.");
        return;
      }
      setData(payload);
      setLoadError(null);
      if (!weekStarting) setWeekStarting(payload.weekStarting);
      if (!lessonAgeGroup && payload.ageGroups?.[0]) setLessonAgeGroup(payload.ageGroups[0]);
      if (!incidentAgeGroup && payload.ageGroups?.[0]) setIncidentAgeGroup(payload.ageGroups[0]);
    } catch {
      if (sequence === loadSequence.current) setLoadError("Connection lost. Could not refresh kids ministry data.");
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [service, weekStarting]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    document.body.setAttribute("data-kids-workspace", "true");
    return () => document.body.removeAttribute("data-kids-workspace");
  }, []);

  useEffect(() => {
    const query = childSearch.trim();
    if (query.length < 1) {
      setRegisteredChildren([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({
        childSearch: query,
        service,
      });
      if (data?.serviceDate) params.set("date", data.serviceDate);
      const response = await fetch(`/api/kids/ministry?${params.toString()}`);
      const payload = await response.json();
      if (response.ok) setRegisteredChildren(payload.children ?? []);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [childSearch, service, data?.serviceDate]);

  useEffect(() => {
    const intervalMs = 15_000;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load({ silent: true });
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [load]);

  async function messageParent(entry: KidsRosterEntry, kind: "check_in" | "request" | "pickup" | "urgent" | "checkout") {
    setAlertingId(entry.id);
    setError(null);
    try {
      const response = await fetch("/api/kids/ministry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "message-parent", id: entry.id, kind, message: "Parent notice" }) });
      const result = await response.json();
      if (!response.ok) setError(result.error ?? "Unable to send notification.");
      else setMessage(result.deliveryNote || (result.notice?.status ?? "Parent notice recorded."));
    } catch { setError("Notification failed. Call the guardian directly."); }
    finally { setAlertingId(""); setContactEntry(null); }
  }

  async function escalateToLead(entry: KidsRosterEntry) {
    setAlertingId(entry.id);
    setError(null);
    try {
      const response = await fetch("/api/kids/ministry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "escalate-to-lead", id: entry.id }) });
      const result = await response.json();
      if (!response.ok) setError(result.error ?? "Could not reach the ministry lead.");
      else setMessage(result.delivery?.sent ? "Private alert sent to Kids Ministry leadership. Call directly if immediate help is needed." : "Leader notification not confirmed. Contact leadership directly.");
    } catch { setError("Could not notify leadership. Call directly."); }
    finally { setAlertingId(""); setContactEntry(null); }
  }

  async function teacherCheckIn() {
    if (checkinBusy) return;
    setCheckinBusy(true);
    setError(null);
    setMessage(null);
    setLastCheckin(null);
    try {
      const response = await fetch("/api/kids/ministry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "teacher-checkin",
          childName,
          parentName: guardianName,
          ageGroup: room,
          service,
          pickupName,
          pickupPhone,
          smsConsent,
          notes: checkinNotes,
          allergies,
          medicalNotes,
          parentUserId: linkedParentUserId || undefined,
          familyMemberId: familyMemberId || undefined,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not check in child.");
        return;
      }
      setLastCheckin({ childName: payload.checkin.childName, securityCode: payload.checkin.securityCode, pickupAccessUrl: payload.pickupAccessUrl ?? null });
      setMessage(`${payload.checkin.childName} checked into ${room}. Give the guardian the pickup code privately.`);
      setChildName("");
      setGuardianName("");
      setPickupName("");
      setPickupPhone("");
      setSmsConsent(false);
      setCheckinNotes("");
      setAllergies("");
      setMedicalNotes("");
      setChildSearch("");
      setLinkedParentUserId("");
      setFamilyMemberId("");
      await load({ silent: true });
    } catch {
      setError("Check-in could not be completed. Please try again.");
    } finally {
      setCheckinBusy(false);
    }
  }

  async function verifyPickup() {
    if (pickupInFlight.current) return;
    pickupInFlight.current = true;
    setPickupBusy(true);
    try {
    setMessage(null);
    setError(null);
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "verify-checkout",
        id: pickupId,
        securityCode,
        pickupAdultName,
        photoIdVerified,
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Pickup verification failed.");
      return;
    }
    setMessage(`${payload.checkin.childName} checked out with verified pickup code.`);
    setPickupId("");
    setSecurityCode("");
    setPickupAdultName("");
    setPhotoIdVerified(false);
    await load({ silent: true });
    } catch {
      setError("Pickup could not be confirmed. Do not release the child until checkout is verified. Refresh the roster before retrying.");
    } finally {
      pickupInFlight.current = false;
      setPickupBusy(false);
    }
  }

  async function saveLesson(publish: boolean) {
    if (!data) return;
    setMessage(null);
    setError(null);
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: publish ? "publish-lesson" : "save-lesson",
        weekStarting: data.weekStarting,
        ageGroup: lessonAgeGroup,
        title: lessonTitle,
        content: lessonContent,
        memoryVerse: lessonMemoryVerse,
        materialsUrl: lessonMaterialsUrl,
        curriculum: {
          bibleStory: lessonBibleStory,
          teachingObjectives: lessonObjectives,
          activities: lessonActivities,
          preparationChecklist: lessonContent
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 12),
        },
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Could not save lesson.");
      return;
    }
    setMessage(publish ? "Lesson published for the team." : "Lesson draft saved.");
    setLessonTitle("");
    setLessonContent("");
    load();
  }

  async function ministryAction(payload: Record<string, unknown>) {
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Request failed.");
    return result;
  }

  async function confirmAssignment(id: string) {
    try {
      await ministryAction({ action: "confirm-assignment", id });
      setMessage("Assignment confirmed.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm assignment.");
    }
  }

  async function requestReplacement(id: string) {
    try {
      await ministryAction({ action: "request-replacement", id });
      setMessage("Leaders notified that you need a substitute.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update assignment.");
    }
  }

  async function assignTeacher(payload: { userId: string; ageGroup: string; role: string; serviceDate?: string }) {
    if (!data) return;
    try {
      await ministryAction({
        action: "assign-teacher",
        userId: payload.userId,
        ageGroup: payload.ageGroup,
        role: payload.role,
        service,
        serviceDate: payload.serviceDate || data.serviceDate,
      });
      setMessage("Teacher assigned.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not assign teacher.");
    }
  }

  async function completeLesson(lesson: KidsLesson, ageGroup: string) {
    if (!data) return;
    try {
      await ministryAction({
        action: "complete-lesson",
        lessonId: lesson.id,
        weekStarting: data.weekStarting,
        ageGroup,
        service,
        serviceDate: data.serviceDate,
      });
      setMessage("Lesson marked complete for today.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save completion.");
    }
  }

  async function attestSafeguarding() {
    try {
      await ministryAction({ action: "attest-safeguarding-training" });
      setMessage("Safeguarding self-attestation saved. A leader must verify before lead teaching.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update training record.");
    }
  }

  async function verifyVolunteerSafeguarding(userId: string) {
    try {
      await ministryAction({ action: "verify-volunteer-safeguarding", userId });
      setMessage("Volunteer safeguarding verified.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify safeguarding.");
    }
  }

  async function publishAnnouncement(title: string, body: string) {
    try {
      await ministryAction({ action: "publish-announcement", title, body });
      setMessage("Announcement published.");
      await load({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish announcement.");
    }
  }

  async function reportIncident() {
    setMessage(null);
    setError(null);
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "report-incident",
        childName: incidentChild,
        ageGroup: incidentAgeGroup,
        service,
        summary: incidentSummary,
        details: incidentDetails,
        severity: incidentSeverity,
        checkInId: incidentCheckInId || undefined,
        parentUserId: incidentParentUserId || undefined,
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Could not log incident.");
      return;
    }
    setMessage("Incident logged.");
    setIncidentChild("");
    setIncidentSummary("");
    setIncidentDetails("");
    setIncidentCheckInId("");
    setIncidentParentUserId("");
    load();
  }

  async function notifyParent(incidentId: string) {
    setMessage(null);
    setError(null);
    const response = await fetch("/api/kids/ministry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "notify-parent", incidentId }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error ?? "Could not notify parent.");
      return;
    }
    setMessage("Parent notified.");
    load();
  }

  function prefillIncident(entry: KidsRosterEntry) {
    setIncidentChild(entry.childName);
    setIncidentAgeGroup(entry.ageGroup);
    setIncidentCheckInId(entry.id);
    setIncidentParentUserId(entry.parentUserId ?? "");
    setTab("incidents");
  }

  function prefillPickup(entry: KidsRosterEntry) {
    setPickupId(entry.id);
    setTab("pickup");
  }

  const moreTabs = tabs.filter((item) =>
    ["curriculum", "lessons", "classrooms", "team", "leader", "training", "incidents", "settings"].includes(item.id)
    && (item.id !== "leader" || data?.canManageKidsMinistry),
  );
  const dockTab = ["home", "checkin", "roster", "pickup"].includes(tab) ? tab : "more";

  function openRoster(ageGroup = "all") {
    setRosterRoom(ageGroup);
    setRosterQuery("");
    setRosterStatus("all");
    openTab("roster");
  }

  function openTab(next: TabId) {
    scrollRef.current?.scrollTo({ top: 0 });
    setTab(next);
    setMoreOpen(false);
    setContactEntry(null);
  }

  return (
    <div className="kids-shell">
      <header className="kids-hero">
        <div className="kids-hero-top">
          <Link className="kids-return" href="/">
            <span aria-hidden="true">←</span>
            Church App
          </Link>
        </div>
        <div className="kids-hero-main">
        <h1>Shanah Kids</h1>
        {tab !== "curriculum" && <label className="kids-service">
          <span className="sr-only">Service</span>
          <select value={service} disabled={pickupBusy || checkinBusy || Boolean(alertingId)} onChange={(event) => {
            ++loadSequence.current;
            setLoading(true);
            setData(null);
            setLoadError(null);
            setPickupId(""); setSecurityCode(""); setPickupAdultName(""); setPhotoIdVerified(false);
            setContactEntry(null); setDetailEntry(null);
            setRosterRoom("all"); setRosterQuery(""); setRosterStatus("all");
            setService(event.target.value);
          }}>
            {(data?.services ?? ["Friday Evening", "Sunday Morning"]).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>}
        </div>
      </header>
      <div className="kids-scroll" ref={scrollRef}>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}
      {message && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p>
      )}

      {loadError && (
        <div className="kids-load-warning" role="alert">
          {loadError} {data ? "Displayed counts may be out of date. Refresh before checking in or releasing a child." : ""}
          <button type="button" onClick={() => void load()} disabled={loading}>Retry loading</button>
        </div>
      )}
      {loading || !data ? (
        loading ? <Card><p role="status" className="text-sm text-night-600">Loading kids ministry dashboard...</p></Card> : null
      ) : (
        <>
          {tab === "home" && (
            <KidsTeacherHomeTab
              service={service}
              attendance={data.attendance ?? {
                checkedIn: 0,
                checkedInLabel: "Service-wide",
                awaitingPickup: 0,
                checkedOut: 0,
                guestArrivals: 0,
                assignmentLabel: data.canManageKidsMinistry ? "Service oversight" : "None",
                assignmentValid: false,
                serviceCheckedIn: 0,
                scopeNote: data.canManageKidsMinistry
                  ? "These counts are service-wide. You are not assigned to one classroom."
                  : "No classroom assignment. The checked-in count is service-wide and those children are not assigned to you.",
              }}
              rooms={data.headcount}
              myLesson={data.myLesson ?? null}
              canManage={data.canManageKidsMinistry}
              onOpenCheckIn={() => openTab("checkin")}
              onOpenRoster={() => openRoster()}
              onOpenRoom={openRoster}
              onOpenPickup={() => openTab("pickup")}
              onOpenTeam={() => openTab("team")}
              onOpenCurriculum={() => openTab("curriculum")}
              onOpenLessons={() => openTab("lessons")}
              onOpenContact={() => {
                if (data.roster.length === 1) setContactEntry(data.roster[0]);
                else openRoster();
              }}
            />
          )}
          {tab === "team" && user && (
            <KidsTeamTab
              assignments={data.assignments ?? []}
              myUserId={user.id}
              canManage={data.canManageKidsMinistry}
              ageGroups={data.ageGroups}
              service={service}
              serviceDate={data.serviceDate ?? data.weekStarting}
              onConfirm={confirmAssignment}
              onRequestReplacement={requestReplacement}
              onAssign={assignTeacher}
              volunteers={data.volunteers ?? []}
              onReload={() => load({ silent: true })}
            />
          )}
          {tab === "leader" && data.canManageKidsMinistry && (
            <KidsLeaderTab snapshot={data.leaderSnapshot ?? null} />
          )}
          {tab === "training" && (
            <KidsTrainingTab
              announcements={data.announcements ?? []}
              safeguardingGuideUrl={data.safeguardingGuideUrl ?? "/training/kids-ministry-leader.html"}
              onAttestSafeguarding={() => void attestSafeguarding()}
              safeguardingSelfAttested={Boolean(data.myVolunteerProfile?.safeguardingSelfAttestedAt)}
              safeguardingLeaderVerified={Boolean(data.myVolunteerProfile?.safeguardingLeaderVerifiedAt)}
              canManage={data.canManageKidsMinistry}
              volunteers={data.volunteers ?? []}
              onVerifyVolunteerSafeguarding={(userId) => void verifyVolunteerSafeguarding(userId)}
              onPublishAnnouncement={(title, body) => void publishAnnouncement(title, body)}
            />
          )}
          {tab === "checkin" && (
            <div className="space-y-4">
              <KidsArrivalQueue service={service} onCheckedIn={()=>void load({silent:true})} />
              <Card>
                <h2 className="text-lg font-bold text-night-900 dark:text-white">Rooms for this service</h2>
                <p className="mt-2 text-sm leading-6 text-night-700 dark:text-slate-200">{data.attendance?.scopeNote}</p>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {data.headcount.map((item, index) => <div key={item.ageGroup} className="kids-room" style={{ background: ROOM_TINTS[index % ROOM_TINTS.length] }}><span>{item.ageGroup}</span><strong>{item.count}</strong></div>)}
                </div>
              </Card>
              <Card>
                <h3 className="text-lg font-bold text-night-900 dark:text-white">1. Find a child</h3>
                <label className="mt-3 block text-sm font-semibold text-night-700 dark:text-slate-200">Search returning children</label>
                <input value={childSearch} onChange={(event) => setChildSearch(event.target.value)} placeholder="Type first letter of child's name" className="mt-1 w-full rounded-xl border border-night-900/20 bg-white px-4 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                <KidsRegisteredChildPicker
                  letter={childSearch}
                  results={registeredChildren.filter((entry) =>
                    entry.childName.toLowerCase().startsWith(childSearch.trim().toLowerCase()),
                  )}
                  onSelect={(entry) => {
                    setChildName(entry.childName);
                    setGuardianName(entry.parentName);
                    if (entry.suggestedAgeGroup) setRoom(entry.suggestedAgeGroup);
                    setLinkedParentUserId(entry.parentUserId);
                    setFamilyMemberId(entry.familyMemberId);
                    setPickupName("");
                    setPickupPhone("");
                    setAllergies("");
                    setMedicalNotes("");
                    setChildSearch("");
                  }}
                />
                {linkedParentUserId && familyMemberId && (
                  <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900" role="status">
                    Verified family profile selected: {childName} · Guardian: {guardianName}
                  </p>
                )}
                <h3 className="mt-5 text-lg font-bold text-night-900 dark:text-white">2. Confirm check-in details</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Child's full name<input value={childName} onChange={(e) => { setChildName(e.target.value); setLinkedParentUserId(""); setFamilyMemberId(""); }} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Parent / guardian name<input value={guardianName} onChange={(e) => { setGuardianName(e.target.value); setLinkedParentUserId(""); setFamilyMemberId(""); }} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Assign room<select value={room} onChange={(e) => setRoom(e.target.value)} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white">{data.ageGroups.map((group) => <option key={group} value={group}>{group}</option>)}</select></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Authorized pickup adult<input value={pickupName} onChange={(e) => setPickupName(e.target.value)} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Pickup contact phone<input type="tel" value={pickupPhone} onChange={(e) => setPickupPhone(e.target.value)} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Allergies (ask guardian)<input value={allergies} onChange={(e) => setAllergies(e.target.value)} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200">Medical alerts (ask guardian)<input value={medicalNotes} onChange={(e) => setMedicalNotes(e.target.value)} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                  <label className="text-sm font-semibold text-night-700 dark:text-slate-200 sm:col-span-2">Additional notes<textarea value={checkinNotes} onChange={(e) => setCheckinNotes(e.target.value)} rows={3} className="mt-1 block w-full rounded-xl border border-night-900/20 bg-white px-3 py-3 text-base text-night-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                </div>
                {linkedParentUserId && familyMemberId ? (
                  <p className="mt-3 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    Registered child linked to guardian records. Pickup contacts load from the family profile on check-in.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm leading-6 text-night-600 dark:text-slate-200">
                      Guest check-in: confirm guardian and authorized pickup contact before completing check-in.
                    </p>
                    <label className="flex items-start gap-2 text-sm leading-6 text-night-700 dark:text-slate-200">
                      <input type="checkbox" className="mt-1" checked={smsConsent} onChange={(event) => setSmsConsent(event.target.checked)} />
                      <span>Optional and unchecked. Check-in does not require this. {SMS_CONSENT_DISCLOSURE_TEXT}</span>
                    </label>
                  </div>
                )}
                <p className="mt-2 text-sm leading-6 text-night-600 dark:text-slate-200">At pickup, verify the adult&apos;s identity and matching security code before releasing the child.</p>
                <Button
                  className="mt-4 min-h-12 w-full"
                  onClick={teacherCheckIn}
                  disabled={
                    checkinBusy || Boolean(loadError) ||
                    (linkedParentUserId && familyMemberId
                      ? false
                      : !childName.trim() ||
                        !guardianName.trim() ||
                        !pickupName.trim() ||
                        !pickupPhone.trim())
                  }
                >
                  {checkinBusy ? "Checking in…" : "Check in child"}
                </Button>
                {lastCheckin && <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"><p className="font-bold">Check-in complete: {lastCheckin.childName}</p><p className="mt-1 text-sm">Pickup code: <strong>{lastCheckin.securityCode}</strong></p><p className="mt-1 text-xs">Share this code privately with the authorized guardian. Do not display it on a public screen.</p>{lastCheckin.pickupAccessUrl ? <p className="mt-2 break-all text-xs">Guardian link, not sent automatically: {lastCheckin.pickupAccessUrl}</p> : null}</div>}
              </Card>
              <Card><h3 className="text-lg font-bold text-night-900 dark:text-white">3. Manage today's rooms</h3><p className="mt-2 text-sm text-night-600 dark:text-slate-200">{data.roster.length} children currently checked in for {service}.</p><Button className="mt-3" variant="secondary" onClick={() => setTab("roster")}>Open live room roster</Button></Card>
            </div>
          )}
          {tab === "roster" && (
            <RosterView
              roster={data.roster}
              rooms={data.ageGroups}
              canManage={data.canManageKidsMinistry}
              assignmentValid={Boolean(data.attendance?.assignmentValid)}
              query={rosterQuery}
              room={rosterRoom}
              status={rosterStatus}
              onQuery={setRosterQuery}
              onRoom={setRosterRoom}
              onStatus={setRosterStatus}
              onContact={setContactEntry}
              onDetails={setDetailEntry}
            />
          )}

          {tab === "pickup" && (
            <Card>
              <h2 className="font-display text-xl font-semibold text-night-900">
                Pickup verification
              </h2>
              <p className="mt-2 text-sm text-night-600">
                Enter the security code from the parent label before releasing a child. Match the adult to the parent
                name and authorized pickup list on the roster — code alone is not enough if you do not recognize them.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <select
                  value={pickupId}
                  onChange={(event) => setPickupId(event.target.value)}
                  className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                >
                  <option value="">Select checked-in child</option>
                  {data.roster.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.childName}
                    </option>
                  ))}
                </select>
                <input
                  value={securityCode}
                  onChange={(event) => setSecurityCode(event.target.value)}
                  placeholder="Security code"
                  className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                />
              </div>
              <label className="mt-3 block text-sm font-semibold">Full name on photo ID<input value={pickupAdultName} onChange={e=>setPickupAdultName(e.target.value)} placeholder="Approved pickup adult name" className="mt-1 w-full rounded-xl border p-3"/></label>
              <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={photoIdVerified} onChange={e=>setPhotoIdVerified(e.target.checked)}/><span>I personally checked the adult’s photo ID against the approved pickup list. The adult is authorized and there is no known safety restriction.</span></label>
              <p className="mt-2 text-sm text-red-700">If the adult is not approved, do not release the child. Contact the verified guardian and Kids Ministry leader.</p>
              <Button className="mt-4" onClick={verifyPickup} disabled={pickupBusy || Boolean(loadError) || !pickupId || !securityCode.trim() || !pickupAdultName.trim() || !photoIdVerified}>
                {pickupBusy ? "Verifying…" : "Verify & check out"}
              </Button>
            </Card>
          )}

          {tab === "classrooms" && (
            <Card>
              <h2 className="font-display text-xl font-semibold text-night-900">
                {data.attendance?.assignmentValid ? "Your classroom" : "Service-wide attendance"}
              </h2>
              <p className="mt-2 text-sm text-night-600">{data.attendance?.scopeNote}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.headcount.map((room, index) => (
                  <div key={room.ageGroup} className="kids-room" style={{ background: ROOM_TINTS[index % ROOM_TINTS.length] }}>
                    <span>{room.ageGroup}</span>
                    <strong>{room.count}</strong>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {tab === "settings" && (
            <Card>
              <h2 className="font-display text-xl font-semibold text-night-900">Settings</h2>
              <p className="mt-2 text-sm text-night-700">Classroom: {data.attendance?.assignmentLabel ?? "None"}.</p>
              <p className="mt-2 text-sm text-night-700">The roster refreshes every 15 seconds while this page is open.</p>
              <p className="mt-2 text-sm text-night-700">Text messages to parents stay off until the church separately authorizes them. App notifications and telephone contact still follow each family's available channel.</p>
              <Button className="mt-4" variant="secondary" onClick={() => load()} disabled={loading}>Refresh</Button>
            </Card>
          )}

          {tab === "curriculum" && (
            <div className="kids-curriculum-wrap">
              <KidsCurriculumReview
                key={JSON.stringify([initialCurriculumRoom, initialCurriculumWeek, initialCurriculumSection])}
                initialRoomSlug={initialCurriculumRoom}
                initialWeekSlug={initialCurriculumWeek}
                initialSection={initialCurriculumSection}
                initialRoom={data.attendance?.assignmentValid ? data.todayAssignment?.ageGroup : undefined}
                canManage={data.canManageKidsMinistry}
              />
              <button className="kids-secondary-link" type="button" onClick={() => openTab("lessons")}>Open weekly lessons</button>
            </div>
          )}
          {tab === "lessons" && (
            <div className="kids-curriculum-wrap space-y-4">
              <button type="button" className="kids-secondary-link" onClick={() => openTab("curriculum")}>Browse 2027 curriculum</button>
              <h2 className="text-xl font-semibold text-[var(--color-ink)]">Weekly lessons</h2>
              <label className="block text-sm font-semibold text-night-700">
                Lesson week
                <input
                  type="date"
                  value={weekStarting}
                  onChange={(event) => setWeekStarting(event.target.value)}
                  className="mt-1 block rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                />
              </label>


              <Card>
                <h3 className="font-semibold text-night-900">This week&apos;s lessons</h3>
                {data.lessons.length === 0 ? (
                  <p className="mt-3 text-sm text-night-500">No service lessons have been published or saved for this week. The 2027 curriculum is available separately above.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {data.lessons.map((lesson) => (
                      <li key={lesson.id} className="rounded-xl bg-sand-50 px-4 py-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-night-900">
                            {lesson.ageGroup}: {lesson.title}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              lesson.status === "published"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-sand-200 text-night-700"
                            }`}
                          >
                            {lesson.status}
                          </span>
                        </div>
                        {lesson.memoryVerse && (
                          <p className="mt-2 text-night-700">Memory verse: {lesson.memoryVerse}</p>
                        )}
                        {lesson.curriculum?.bibleStory && (
                          <p className="mt-2 text-night-700">{lesson.curriculum.bibleStory}</p>
                        )}
                        {lesson.content && (
                          <p className="mt-2 whitespace-pre-wrap text-night-700">{lesson.content}</p>
                        )}
                        {lesson.materialsUrl && (
                          <a
                            href={lesson.materialsUrl}
                            className="mt-2 inline-block text-sm font-semibold text-blue-700 underline"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Download teaching materials
                          </a>
                        )}
                        <KidsLessonCompletionButton
                          lesson={lesson}
                          service={service}
                          serviceDate={data.serviceDate ?? data.weekStarting}
                          weekStarting={data.weekStarting}
                          ageGroup={lesson.ageGroup}
                          completions={data.completions ?? []}
                          onComplete={() => void completeLesson(lesson, lesson.ageGroup)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              {data.canManageKidsMinistry && (
                <details className="kids-lesson-editor">
                  <summary>Create or update a weekly lesson</summary>
                  <div className="kids-lesson-editor-body">
                  <p className="mt-2 text-sm text-night-600">
                    Week of {data.weekStarting}. One lesson per age group.
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <select
                      value={lessonAgeGroup}
                      onChange={(event) => setLessonAgeGroup(event.target.value)}
                      className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                    >
                      {data.ageGroups.map((group) => (
                        <option key={group} value={group}>
                          {group}
                        </option>
                      ))}
                    </select>
                    <input
                      value={lessonTitle}
                      onChange={(event) => setLessonTitle(event.target.value)}
                      placeholder="Lesson title"
                      className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <input
                    value={lessonMemoryVerse}
                    onChange={(event) => setLessonMemoryVerse(event.target.value)}
                    placeholder="Memory verse"
                    className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  />
                  <input
                    value={lessonBibleStory}
                    onChange={(event) => setLessonBibleStory(event.target.value)}
                    placeholder="Bible story / passage"
                    className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  />
                  <textarea
                    value={lessonObjectives}
                    onChange={(event) => setLessonObjectives(event.target.value)}
                    placeholder="Teaching objectives"
                    rows={3}
                    className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 p-3 text-sm"
                  />
                  <textarea
                    value={lessonContent}
                    onChange={(event) => setLessonContent(event.target.value)}
                    placeholder="Preparation checklist (one item per line)"
                    rows={5}
                    className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 p-3 text-sm"
                  />
                  <textarea
                    value={lessonActivities}
                    onChange={(event) => setLessonActivities(event.target.value)}
                    placeholder="Games, crafts, and activities"
                    rows={4}
                    className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 p-3 text-sm"
                  />
                  <input
                    value={lessonMaterialsUrl}
                    onChange={(event) => setLessonMaterialsUrl(event.target.value)}
                    placeholder="Downloadable materials link (optional)"
                    className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  />
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button variant="secondary" onClick={() => saveLesson(false)} disabled={!lessonTitle.trim()}>
                      Save draft
                    </Button>
                    <Button onClick={() => saveLesson(true)} disabled={!lessonTitle.trim()}>
                      Publish lesson
                    </Button>
                  </div>
                  </div>
                </details>
              )}
            </div>
          )}

          {tab === "incidents" && (
            <div className="space-y-6">
              <Card>
                <h2 className="font-display text-xl font-semibold text-night-900">
                  Log incident
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input
                    value={incidentChild}
                    onChange={(event) => setIncidentChild(event.target.value)}
                    placeholder="Child name"
                    className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  />
                  <select
                    value={incidentAgeGroup}
                    onChange={(event) => setIncidentAgeGroup(event.target.value)}
                    className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  >
                    {data.ageGroups.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                  <select
                    value={incidentSeverity}
                    onChange={(event) =>
                      setIncidentSeverity(event.target.value as KidsIncident["severity"])
                    }
                    className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  >
                    <option value="minor">Minor</option>
                    <option value="moderate">Moderate</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <input
                    value={incidentSummary}
                    onChange={(event) => setIncidentSummary(event.target.value)}
                    placeholder="Short summary"
                    className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2.5 text-sm"
                  />
                </div>
                <textarea
                  value={incidentDetails}
                  onChange={(event) => setIncidentDetails(event.target.value)}
                  placeholder="Details and action taken"
                  rows={4}
                  className="mt-3 w-full rounded-xl border border-night-900/10 bg-sand-50 p-3 text-sm"
                />
                <Button
                  className="mt-4"
                  onClick={reportIncident}
                  disabled={!incidentChild.trim() || !incidentSummary.trim()}
                >
                  Save incident
                </Button>
              </Card>

              <Card>
                <h3 className="font-semibold text-night-900">Recent incidents</h3>
                {data.incidents.length === 0 ? (
                  <p className="mt-3 text-sm text-night-500">No incidents logged yet.</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {data.incidents.map((incident) => (
                      <li key={incident.id} className="rounded-xl bg-sand-50 px-4 py-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-night-900">
                              {incident.childName} · {incident.severity}
                            </p>
                            <p className="text-night-700">{incident.summary}</p>
                            <p className="mt-1 text-xs text-night-500">
                              {incident.service} · {new Date(incident.createdAt).toLocaleString()}
                            </p>
                          </div>
                          {!incident.parentNotified && incident.parentUserId && (
                            <Button variant="secondary" onClick={() => notifyParent(incident.id)}>
                              Notify parent
                            </Button>
                          )}
                          {incident.parentNotified && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                              Parent notified
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </>
      )}
      {tab === "home" && performanceLink}
      </div>
      {moreOpen ? (
        <>
          <button type="button" className="kids-backdrop" aria-label="Close menu" onClick={() => setMoreOpen(false)} />
          <div className="kids-sheet" id="kids-more">
            {moreTabs.map((item) => (
              <button key={item.id} type="button" className="kids-sheet-link" aria-current={tab === item.id ? "page" : undefined} onClick={() => openTab(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {contactEntry ? (
        <ContactParentSheet
          entry={contactEntry}
          busy={alertingId === contactEntry.id}
          onClose={() => setContactEntry(null)}
          onNotice={(kind) => void messageParent(contactEntry, kind)}
          onLead={() => void escalateToLead(contactEntry)}
          onPickup={() => prefillPickup(contactEntry)}
          onIncident={() => prefillIncident(contactEntry)}
        />
      ) : null}
      {detailEntry ? (
        <ChildDetailSheet entry={detailEntry} onClose={() => setDetailEntry(null)} onContact={() => { setContactEntry(detailEntry); setDetailEntry(null); }} />
      ) : null}
      <nav className="kids-dock" aria-label="Shanah Kids">
        {([
          ["home", "Overview"],
          ["checkin", "Check in"],
          ["roster", "Roster"],
          ["pickup", "Pickup"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className="kids-dock-tab" aria-current={dockTab === id ? "page" : undefined} onClick={() => openTab(id)}>
            <DockIcon name={id} />
            {label}
          </button>
        ))}
        <button type="button" className="kids-dock-tab" aria-expanded={moreOpen} aria-current={dockTab === "more" ? "page" : undefined} aria-controls="kids-more" onClick={() => setMoreOpen((open) => !open)}>
          <DockIcon name="more" />
          More
        </button>
      </nav>
    </div>
  );
}

function RosterView({
  roster,
  rooms,
  canManage,
  assignmentValid,
  query,
  room,
  status,
  onQuery,
  onRoom,
  onStatus,
  onContact,
  onDetails,
}: {
  roster: KidsRosterEntry[];
  rooms: string[];
  canManage: boolean;
  assignmentValid: boolean;
  query: string;
  room: string;
  status: string;
  onQuery: (value: string) => void;
  onRoom: (value: string) => void;
  onStatus: (value: string) => void;
  onContact: (entry: KidsRosterEntry) => void;
  onDetails: (entry: KidsRosterEntry) => void;
}) {
  const alerts = roster.filter((entry) => entry.hasAllergyAlert || entry.hasMedicalAlert);
  const needle = query.trim().toLowerCase();
  const visible = roster
    .filter((entry) => {
      if (room !== "all" && entry.ageGroup !== room) return false;
      if (status === "pickup" && entry.parentNoticeKind !== "pickup") return false;
      if (status === "checked-in" && entry.parentNoticeKind === "pickup") return false;
      if (!needle) return true;
      const names = [entry.childName, entry.parentName, ...(entry.authorizedPickup ?? []).map((person) => person.name)];
      return names.join(" ").toLowerCase().includes(needle);
    })
    .sort((a, b) => Number(b.hasMedicalAlert || b.hasAllergyAlert) - Number(a.hasMedicalAlert || a.hasAllergyAlert));

  return (
    <div>
      <KidsParentAlerts showRosterActions={false} roster={roster.map((entry) => ({ id: entry.id, childName: entry.childName, parentPhone: entry.parentPhone, parentNotice: entry.parentNotice }))} />
      <div className="kids-filters">
        <label>
          <span className="sr-only">Search children or parents</span>
          <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search child or parent" />
        </label>
        <div className="kids-filter-row">
          <label>
            <span className="sr-only">Classroom</span>
            <select aria-label="Classroom" value={room} onChange={(event) => onRoom(event.target.value)}>
              <option value="all">All classrooms</option>
              {rooms.map((group) => <option key={group} value={group}>{group}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Status</span>
            <select aria-label="Status" value={status} onChange={(event) => onStatus(event.target.value)}>
              <option value="all">All checked in</option>
              <option value="checked-in">Still in class</option>
              <option value="pickup">Ready for pickup</option>
            </select>
          </label>
        </div>
      </div>
      {alerts.length > 0 ? (
        <details className="kids-safety">
          <summary>Safety notes ({alerts.length})</summary>
          <ul>
            {alerts.map((entry) => (
              <li key={entry.id}>
                <strong>{entry.childName}</strong>
                {entry.hasAllergyAlert ? <span> Allergy: {entry.allergies || "See details"}</span> : null}
                {entry.hasMedicalAlert ? <span> Medical: {entry.medicalNotes || "See details"}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <ul className="kids-roster">
        {visible.length === 0 ? (
          <li className="kids-empty">
            {needle || room !== "all" || status !== "all"
              ? "No children match this search."
              : assignmentValid || canManage
                ? "No children checked in for this service."
                : "No classroom assignment. Checked-in children are not listed as your roster."}
          </li>
        ) : visible.map((entry) => (
          <li key={entry.id} className={`kids-card${entry.hasMedicalAlert ? " is-medical" : entry.hasAllergyAlert ? " is-allergy" : ""}`}>
            <span className="kids-avatar" aria-hidden="true">{childInitials(entry.childName)}</span>
            <span className="kids-row-main">
              <span className="kids-row-name">{entry.childName}</span>
              <span className="kids-row-meta">{entry.ageGroup}, checked in {formatKidsTime(entry.checkedInAt)}</span>
              {(entry.hasAllergyAlert || entry.hasMedicalAlert) ? (
                <span className="kids-row-meta">
                  {entry.hasAllergyAlert ? <span className="kids-flag kids-flag-allergy">Allergy</span> : null}
                  {entry.hasMedicalAlert ? <span className="kids-flag kids-flag-medical">Medical</span> : null}
                </span>
              ) : null}
            </span>
            <span className="kids-card-actions">
              <button type="button" className="kids-contact" onClick={() => onContact(entry)}>Contact Parent</button>
              <button type="button" className="kids-detail" onClick={() => onDetails(entry)}>Child Details</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChildDetailSheet({
  entry,
  onClose,
  onContact,
}: {
  entry: KidsRosterEntry;
  onClose: () => void;
  onContact: () => void;
}) {
  return (
    <>
      <button type="button" className="kids-backdrop" aria-label="Close child details" onClick={onClose} />
      <section className="kids-sheet" role="dialog" aria-labelledby="kids-detail-title">
        <h2 id="kids-detail-title">{entry.childName}</h2>
        <p className="kids-sheet-note">{entry.ageGroup} · Checked in {formatKidsTime(entry.checkedInAt)}</p>
        <p className="kids-sheet-note">Guardian: {entry.parentName}</p>
        <p className="kids-sheet-note">Allergy: {entry.allergies?.trim() || "None recorded"}</p>
        <p className="kids-sheet-note">Medical: {entry.medicalNotes?.trim() || "None recorded"}</p>
        <p className="kids-sheet-note">
          Authorized pickup: {(entry.authorizedPickup ?? []).map((person) => person.name).filter(Boolean).join(", ") || "See the guardian record"}
        </p>
        <p className="kids-sheet-note">Latest notice: {entry.parentNotice ?? "none recorded"}</p>
        <button type="button" className="kids-act kids-act-peach" onClick={onContact}>Contact Parent</button>
      </section>
    </>
  );
}

function childInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase();
}

function DockIcon({ name }: { name: "home" | "checkin" | "roster" | "pickup" | "more" }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true as const };
  if (name === "home") return <svg {...common}><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" /></svg>;
  if (name === "checkin") return <svg {...common}><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M5 21h14" /></svg>;
  if (name === "roster") return <svg {...common}><circle cx="9" cy="8" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9" r="2.2" /><path d="M16 19a4.2 4.2 0 0 1 4.5-4" /></svg>;
  if (name === "pickup") return <svg {...common}><rect x="4" y="7" width="16" height="12" rx="2" /><path d="M8 7V5h8v2" /></svg>;
  return <svg {...common}><circle cx="6" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="18" cy="12" r="1.4" /></svg>;
}

function formatKidsTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" }).format(date);
}

function ContactParentSheet({
  entry,
  busy,
  onClose,
  onNotice,
  onLead,
  onPickup,
  onIncident,
}: {
  entry: KidsRosterEntry;
  busy: boolean;
  onClose: () => void;
  onNotice: (kind: "check_in" | "request" | "pickup" | "urgent" | "checkout") => void;
  onLead: () => void;
  onPickup: () => void;
  onIncident: () => void;
}) {
  const contact = entry.contact;
  return (
    <>
      <button type="button" className="kids-backdrop" aria-label="Close parent contact" onClick={onClose} />
      <section className="kids-sheet" role="dialog" aria-labelledby="kids-contact-title">
        <h2 id="kids-contact-title">Contact {entry.parentName}</h2>
        <p className="kids-sheet-note">{entry.childName} · {entry.ageGroup}</p>
        <ul className="kids-channel">
          <li>Authorized guardian: {entry.parentName}</li>
          <li>Selected channel: {contact?.appAvailable ? "App notification" : contact?.callAvailable ? "Telephone" : "No channel on file"}</li>
          <li>Text messages: {contact?.smsTransmission === "ready" ? "ready" : "off until the church authorizes them"}</li>
          <li>Text consent: {contact?.smsConsent === "documented" ? "documented" : contact?.smsConsent === "required" ? "required" : "no phone on file"}</li>
          <li>WhatsApp: {contact?.whatsApp === "ready" ? "ready" : contact?.whatsApp === "consent_required" ? "consent required" : contact?.whatsApp === "none" ? "no phone on file" : "off until the sender and templates are approved"}</li>
          <li>Delivery: {entry.parentNotice ?? "none recorded"}{entry.parentNoticeChannel ? ` · ${entry.parentNoticeChannel}` : ""}</li>
        </ul>
        <button type="button" className="kids-act kids-act-sky" disabled={busy} onClick={() => onNotice("check_in")}>Check-in confirmation</button>
        <button type="button" className="kids-act kids-act-peach" disabled={busy} onClick={() => onNotice("request")}>Request Parent</button>
        <button type="button" className="kids-act kids-act-mint" disabled={busy} onClick={() => onNotice("pickup")}>Ready for pickup</button>
        <button type="button" className="kids-act kids-act-urgent" disabled={busy} onClick={() => onNotice("urgent")}>Urgent attention</button>
        <button type="button" className="kids-act kids-act-lavender" disabled={busy} onClick={() => onNotice("checkout")}>Checkout confirmation</button>
        <p className="kids-sheet-note">Checkout confirmation notifies the guardian. It does not release the child.</p>
        {entry.parentPhone ? (
          <a className="kids-act kids-act-call" href={`tel:${entry.parentPhone}`}>Call parent</a>
        ) : (
          <p className="kids-sheet-note">No parent telephone number is on file.</p>
        )}
        <button type="button" className="kids-act" disabled={busy} onClick={onLead}>Alert ministry lead</button>
        <button type="button" className="kids-act" onClick={onPickup}>Verify pickup</button>
        <button type="button" className="kids-act" onClick={onIncident}>Log incident</button>
      </section>
    </>
  );
}
