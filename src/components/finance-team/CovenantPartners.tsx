"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatCents } from "@/lib/finance-team/money";
import { denverIsoDate, formatFinanceDay } from "@/lib/finance-team/periods";
import { COMMITMENT_AMOUNT_ERROR, commitmentLabel, monthLabel, parseCovenantCommitmentCents, shiftPeriod } from "@/lib/covenant-partners/logic";
import { FinanceEmailSuggest, FinanceMemberSearch } from "@/components/finance-team/FinanceMemberSearch";
import type { FinanceMemberMatch } from "@/lib/finance-team/member-search";

const SCREENS = [
  ["overview", "Overview"],
  ["partners", "Partners"],
  ["enroll", "Enroll"],
  ["queue", "Contributions"],
  ["messages", "Communications"],
  ["reports", "Reports"],
  ["settings", "Settings"],
] as const;

const MESSAGE_TITLES: Record<string, string> = {
  month_open: "Monthly encouragement",
  appreciation: "Contribution appreciation",
  gentle: "Mid-month reminder",
  personalized: "Mid-month reminder",
  preferred: "Mid-month reminder",
  month_end: "Final monthly reminder",
  fulfilled: "Commitment fulfillment appreciation",
  partial: "Contribution appreciation",
  team_followup: "Private Finance Team summary",
  welcome: "Welcome",
  anniversary: "Anniversary appreciation",
  paused: "Partnership paused",
  resumed: "Partnership resumed",
  personal: "Personal note",
};

const CHANNEL_LABELS: Record<string, string> = {
  push: "Device push",
  inbox: "In-app notification",
  email: "Email",
  sms: "Text",
};

const PROGRAMS = [
  { key: "monthOpen", name: "Monthly encouragement", description: "Welcomes active partners into the new month.", schedule: "1st of the month, 8:00 AM Denver", count: "active" },
  { key: "appreciation", name: "Contribution appreciation", description: "Thanks a partner after a verified contribution.", schedule: "After a verified gift", count: "gift" },
  { key: "midReminder", name: "Mid-month reminder", description: "A gentle reminder for commitments still open.", schedule: "15th of the month, 8:00 AM Denver", count: "open" },
  { key: "finalReminder", name: "Final monthly reminder", description: "The last reminder before the month closes.", schedule: "25th of the month, 8:00 AM Denver", count: "open" },
  { key: "fulfillment", name: "Commitment fulfillment appreciation", description: "Thanks a partner when the month is fulfilled.", schedule: "When the commitment is fulfilled", count: "gift" },
  { key: "teamSummary", name: "Private Finance Team summary", description: "A private summary for the Senior Pastor and Finance Administrators.", schedule: "1st of the next month, 9:00 AM Denver", count: "team" },
] as const;

type PartnerRow = {
  id: string;
  name: string;
  status: string;
  commitmentCents: number;
  receivedCents: number;
  remainingCents: number;
  fulfillment: string;
  label?: string;
  followUp?: boolean;
  email?: string | null;
  phone?: string | null;
};

type PartnerDetail = {
  id: string;
  inviteName: string;
  status: string;
  startDate: string;
  preferredDay: number;
  notes: string | null;
  followUp: boolean;
  remindersPaused: boolean;
  reversalReview: boolean;
  anniversary: string;
  annualCents: number;
  month: { commitmentCents: number; receivedCents: number; remainingCents: number; fulfillment: string; label?: string };
  allocations: { id: string; amountCents: number; periodKey: string; status: string; source: string; givenOn?: string; method?: string; fund?: string; reference?: string }[];
  messages: { id: string; kind: string; status: string; periodKey: string | null; channel?: string; createdAt?: string; body?: string; error?: string | null }[];
};

type QueueIntent = { id: string; name: string; methodKey: string; amount: number; fund: string; partnershipId?: string };
type ReviewGift = { id: string; partnerName: string; givenOn: string; amountCents: number; method: string; fund: string; reason: string };
type EnrollPreview = { commitmentCents: number; eligibleCents: number; remainingCents: number; fulfilled: boolean; exceededCents: number; matched?: number; rows: { id: string; givenOn: string; amountCents: number; method: string; fund: string; reference: string; disposition: string; reason: string }[] };
type GiftMatch = { id: string; kind: "giving" | "contribution"; amountCents: number; method: string; givenOn: string; reference: string | null; fund: string; inServiceCount: boolean };
type ServiceCountChoice = { id: string; serviceDate: string; serviceKey: string; status: string };
type MessageRow = { id: string; name: string; kind: string; channel: string; status: string; periodKey: string | null; error: string | null; test?: boolean; createdAt?: string; sentAt?: string | null; body?: string };
type TemplateRow = { key: string; body: string; draftBody: string; approved: boolean };

function monthStart(iso = denverIsoDate()) {
  return `${iso.slice(0, 7)}-01`;
}

function nextMonthStart(iso = denverIsoDate()) {
  const [year, month] = iso.split("-").map(Number);
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

type Overview = {
  label: string;
  active: number;
  expectedCents: number;
  actualCents: number;
  remainingCents: number;
  fulfillmentPercent: number;
  fulfilled: number;
  partial: number;
  pending: number;
  paused: number;
  followUp: number;
  projectedAnnualCents: number;
  actualAnnualCents: number;
  incomeNote: string;
  recent: { id: string; name: string; amountCents: number; source: string }[];
  trend: { periodKey: string; actualCents: number }[];
};

const SAMPLE_OVERVIEW: Overview = {
  label: "December 2026",
  active: 4,
  expectedCents: 100000,
  actualCents: 65000,
  remainingCents: 35000,
  fulfillmentPercent: 65,
  fulfilled: 1,
  partial: 1,
  pending: 2,
  paused: 1,
  followUp: 1,
  projectedAnnualCents: 1200000,
  actualAnnualCents: 65000,
  incomeNote: "Sample preview. Partnership totals classify tithe. They are not additional income.",
  recent: [
    { id: "s1", name: "Ada Mensah", amountCents: 15000, source: "cash" },
    { id: "s2", name: "Ada Mensah", amountCents: 10000, source: "zelle" },
  ],
  trend: [
    { periodKey: "2026-07", actualCents: 40000 },
    { periodKey: "2026-08", actualCents: 50000 },
    { periodKey: "2026-09", actualCents: 45000 },
    { periodKey: "2026-10", actualCents: 55000 },
    { periodKey: "2026-11", actualCents: 50000 },
    { periodKey: "2026-12", actualCents: 65000 },
  ],
};

const SAMPLE_PENDING: FinanceMemberMatch[] = [{ id: "sample-pending", name: "Sample Group Member", firstName: "Sample", lastName: "Group Member", email: "pending@example.com", phone: null, avatarUrl: null }];

const SAMPLE_PARTNERS: PartnerRow[] = [
  { id: "ada", name: "Ada Mensah", status: "active", commitmentCents: 25000, receivedCents: 25000, remainingCents: 0, fulfillment: "fulfilled" },
];

export function CovenantPartners({ sample, initialTab = "overview", initialStep = 0, onNav, onOpenPdf }: { sample: boolean; initialTab?: string; initialStep?: number; onNav?: (nav: { label: string; onBack: () => void; title?: string; subtitle?: string } | null) => void; onOpenPdf?: (pdf: { title: string; url: string; filename: string }) => void }) {
  const [tab, setTab] = useState(initialTab);
  const [step, setStep] = useState(initialStep);
  const [overview, setOverview] = useState<Overview | null>(sample ? SAMPLE_OVERVIEW : null);
  const [partners, setPartners] = useState<PartnerRow[]>(sample ? SAMPLE_PARTNERS : []);
  const [pendingCommitments, setPendingCommitments] = useState<FinanceMemberMatch[]>(sample ? SAMPLE_PENDING : []);
  const [canEnrollGroupMember, setCanEnrollGroupMember] = useState(sample);
  const [directoryReady, setDirectoryReady] = useState(sample);
  const [queueNote, setQueueNote] = useState(sample ? "Ada Mensah reported a Zelle gift. It stays in review until Finance matches it." : "");
  const [message, setMessage] = useState<string | null>(sample ? "Sample preview. Nothing here is a real partnership." : null);
  const [tone, setTone] = useState<"ok" | "error">(sample ? "ok" : "error");
  const [selected, setSelected] = useState<FinanceMemberMatch | null>(sample ? { id: "sample-member", name: "Ada Mensah", firstName: "Ada", lastName: "Mensah", email: "ada@example.com", phone: "3035550100", avatarUrl: null } : null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [amount, setAmount] = useState(sample ? "250.00" : "");
  const [notes, setNotes] = useState("");
  const [startDate, setStartDate] = useState(() => (sample ? "2026-12-01" : monthStart()));
  const [preferredDay, setPreferredDay] = useState("5");
  const [kind, setKind] = useState("individual");
  const [channel, setChannel] = useState("push");
  const [sms, setSms] = useState(false);
  const [community, setCommunity] = useState(true);
  const [automation, setAutomation] = useState(false);
  const [ready, setReady] = useState(sample);
  const [period, setPeriod] = useState(sample ? "2026-12" : "");
  const [profile, setProfile] = useState<PartnerDetail | null>(null);
  const [enrolledName, setEnrolledName] = useState<string | null>(null);
  const enrollDirty = tab === "enroll" && !enrolledName && (step > 0 || Boolean(selected) || inviteEmail.trim() !== "" || notes.trim() !== "" || amount.trim() !== (sample ? "250.00" : ""));
  const [partnerQuery, setPartnerQuery] = useState("");
  const [fulfillFilter, setFulfillFilter] = useState("all");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [guide, setGuide] = useState<string | null>(null);
  const [testKind, setTestKind] = useState("gentle");
  const [testChannel, setTestChannel] = useState("inbox");
  const [testBusy, setTestBusy] = useState(false);
  const testLock = useRef(false);
  const go = useCallback((next: string) => {
    setProfile(null);
    if (next !== "partners") setGuide(null);
    setMessage((current) => (tone === "ok" ? null : current));
    setTab(next === "reminders" ? "messages" : next);
    const params = new URLSearchParams(window.location.search);
    if (next === "overview") params.delete("tab");
    else params.set("tab", next === "reminders" ? "messages" : next);
    params.delete("partner");
    if (period) params.set("period", period);
    const query = params.toString();
    window.history.pushState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, [period, tone]);
  useEffect(() => {
    if (!message || tone !== "ok") return;
    const timer = window.setTimeout(() => setMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [message, tone]);
  useLayoutEffect(() => {
    if (!onNav) return;
    const titles: Record<string, string> = {
      partners: "Partner directory",
      enroll: "Enroll",
      queue: "Contributions",
      messages: "Communications",
      reminders: "Communications",
      templates: "Message templates",
      history: "Communication history",
      channels: "Delivery channels",
      test: "Test messages",
      reports: "Partnership reports",
      settings: "Program settings",
    };
    if (profile) {
      onNav({ label: "Partners", title: profile.inviteName, subtitle: "Covenant Partner", onBack: () => go("partners") });
      return () => onNav(null);
    }
    if (tab === "enroll" && step > 0 && !enrolledName) {
      onNav({ label: "Previous step", title: "Enroll", subtitle: "Covenant Partners", onBack: () => setStep((value) => Math.max(0, value - 1)) });
      return () => onNav(null);
    }
    if (tab !== "overview") {
      const parent = ["templates", "history", "channels", "test"].includes(tab) ? "messages" : "overview";
      onNav({
        label: parent === "messages" ? "Communications" : "Covenant Partners",
        title: titles[tab] || "Covenant Partners",
        subtitle: "Covenant Partners",
        onBack: () => {
          if (tab === "enroll" && enrollDirty && !window.confirm("This enrollment has not been saved. Leave without saving?")) return;
          if (tab === "enroll") setStep(0);
          go(parent);
        },
      });
      return () => onNav(null);
    }
    onNav(null);
    return () => onNav(null);
  }, [onNav, profile, tab, step, enrollDirty, enrolledName, go]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [intents, setIntents] = useState<QueueIntent[]>([]);
  const [needsReview, setNeedsReview] = useState<ReviewGift[]>([]);
  const [enrollPreview, setEnrollPreview] = useState<EnrollPreview | null>(null);
  const [reconcileReport, setReconcileReport] = useState<EnrollPreview | null>(null);
  const [nextAmount, setNextAmount] = useState("");
  const [nextDate, setNextDate] = useState(() => (sample ? "2027-01-01" : nextMonthStart()));
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState("all");
  const [personalNote, setPersonalNote] = useState("");
  const [giftMode, setGiftMode] = useState<"" | "record" | "match">("");
  const [giftAmount, setGiftAmount] = useState("");
  const [giftMethod, setGiftMethod] = useState("zelle");
  const [giftDate, setGiftDate] = useState(() => denverIsoDate());
  const [giftMonth, setGiftMonth] = useState("");
  const [giftReference, setGiftReference] = useState("");
  const [giftStatus, setGiftStatus] = useState("verified");
  const [giftEvidence, setGiftEvidence] = useState("");
  const [giftNotes, setGiftNotes] = useState("");
  const [giftReason, setGiftReason] = useState("");
  const [giftCount, setGiftCount] = useState("");
  const [serviceCounts, setServiceCounts] = useState<ServiceCountChoice[]>([]);
  const [matches, setMatches] = useState<GiftMatch[]>([]);
  const [matchReference, setMatchReference] = useState("");
  const [matchAmount, setMatchAmount] = useState("");
  const [matchMethod, setMatchMethod] = useState("");
  const [matchDate, setMatchDate] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [quietStart, setQuietStart] = useState("21");
  const [quietEnd, setQuietEnd] = useState("8");
  const [cooldown, setCooldown] = useState("72");
  const [smsApproved, setSmsApproved] = useState(false);
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [templateKey, setTemplateKey] = useState("gentle");
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (sample || tab === "enroll") return;
    let active = true;
    if (tab === "partners") {
      setDirectoryReady(false);
      setPendingCommitments([]);
      setCanEnrollGroupMember(false);
    }
    const view = tab === "reports" ? "report" : tab === "reminders" || tab === "messages" || tab === "history" || tab === "test" ? "messages" : tab === "queue" ? "queue" : tab === "settings" || tab === "templates" || tab === "channels" ? "settings" : tab === "partners" ? "partners" : "overview";
    const periodQuery = period ? `&period=${encodeURIComponent(period)}` : "";
    void fetch(`/api/finance/covenant?view=${view}${periodQuery}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!active) return;
        if (!response.ok) throw new Error(body.error || "Unable to load Covenant Partners.");
        if (body.overview) setOverview(body.overview);
        if (body.report?.overview) setOverview(body.report.overview);
        if (!period && (body.overview?.periodKey || body.report?.overview?.periodKey)) setPeriod(body.overview?.periodKey || body.report.overview.periodKey);
        if (body.partners) setPartners(body.partners);
        if (view === "partners") {
          setPendingCommitments(body.pendingCommitments ?? []);
          setCanEnrollGroupMember(body.canEnroll === true);
          setDirectoryReady(true);
        }
        if (body.report?.partners) setPartners(body.report.partners);
        if (body.intents) {
          setIntents(body.intents);
          setNeedsReview(body.needsReview ?? []);
          setQueueNote(body.intents.length ? `${body.intents.length} reported payments are waiting for a match.` : "No reported Zelle or Cash App payments are waiting.");
        }
        if (body.messages) setMessages(body.messages);
        if (body.settings) {
          setAutomation(Boolean(body.settings.automation));
          setQuietStart(String(body.settings.quietStart));
          setQuietEnd(String(body.settings.quietEnd));
          setCooldown(String(body.settings.cooldownHours));
          setSmsApproved(Boolean(body.settings.smsApproved));
          setFlags({
            monthOpen: Boolean(body.settings.monthOpen),
            appreciation: Boolean(body.settings.appreciation),
            midReminder: Boolean(body.settings.midReminder),
            finalReminder: Boolean(body.settings.finalReminder),
            fulfillment: Boolean(body.settings.fulfillment),
            teamSummary: Boolean(body.settings.teamSummary),
            welcome: Boolean(body.settings.welcome),
            anniversary: Boolean(body.settings.anniversary),
            email: Boolean(body.settings.emailDelivery),
            inbox: Boolean(body.settings.inboxDelivery),
            push: Boolean(body.settings.pushDelivery),
          });
        }
        if (body.templates) {
          setTemplates(body.templates);
          const selectedTemplate = body.templates.find((item: TemplateRow) => item.key === "gentle") ?? body.templates[0];
          if (selectedTemplate) setDraft(selectedTemplate.draftBody || selectedTemplate.body);
        }
        setReady(true);
      })
      .catch((error: Error) => {
        if (!active) return;
        setTone("error");
        setMessage(error.message);
        setReady(true);
      });
    return () => { active = false; };
  }, [sample, tab, period, reloadKey]);

  useEffect(() => {
    if (sample || tab !== "enroll" || step !== 3 || !selected) {
      setEnrollPreview(null);
      return;
    }
    const commitmentCents = Math.round(Number(amount || 0) * 100);
    void fetch(`/api/finance/covenant?view=enroll-preview&userId=${encodeURIComponent(selected.id)}&start=${encodeURIComponent(startDate)}&commitmentCents=${commitmentCents}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((body) => setEnrollPreview(body.preview ?? null))
      .catch(() => setEnrollPreview(null));
  }, [sample, tab, step, selected, startDate, amount]);

  function enrollGroupMember(member: FinanceMemberMatch) {
    if (!canEnrollGroupMember) return;
    setSelected(member);
    setEnrolledName(null);
    setInviteEmail("");
    setAmount("");
    setNotes("");
    setStartDate(monthStart());
    setPreferredDay("5");
    setKind("individual");
    setChannel("none");
    setSms(false);
    setCommunity(false);
    setStep(0);
    go("enroll");
  }

  async function enroll(event: React.FormEvent) {
    event.preventDefault();
    const commitmentCents = parseCovenantCommitmentCents(amount);
    if (step >= 1 && commitmentCents === null) {
      setTone("error");
      setMessage(COMMITMENT_AMOUNT_ERROR);
      return;
    }
    if (sample) {
      setStep(Math.min(3, step + 1));
      return;
    }
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "enroll",
        userId: selected?.id ?? null,
        inviteName: selected?.name ?? inviteEmail,
        inviteEmail: selected?.email ?? inviteEmail,
        invitePhone: selected?.phone ?? null,
        amountCents: commitmentCents,
        startDate,
        preferredDay: Number(preferredDay),
        kind,
        preferredChannel: channel,
        smsConsent: sms,
        communityOptIn: community,
        notes,
        pushEnabled: channel !== "none",
        emailEnabled: true,
      }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? "Partnership active. No welcome was sent while automation is off." : body.error || "Could not enroll.");
    if (response.ok) {
      setEnrolledName(selected?.name || inviteEmail || "This partner");
      setSelected(null);
      setInviteEmail("");
      setNotes("");
      setAmount("");
      setStep(0);
    }
  }

  async function saveAutomation(event: React.FormEvent) {
    event.preventDefault();
    if (sample) return;
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "settings",
        values: {
          "covenant.automation": automation ? "on" : "off",
          "covenant.quietStart": quietStart,
          "covenant.quietEnd": quietEnd,
          "covenant.cooldownHours": cooldown,
          "covenant.smsApproved": smsApproved ? "on" : "off",
          "covenant.monthOpen": flags.monthOpen ? "on" : "off",
          "covenant.appreciation": flags.appreciation ? "on" : "off",
          "covenant.midReminder": flags.midReminder ? "on" : "off",
          "covenant.finalReminder": flags.finalReminder ? "on" : "off",
          "covenant.fulfillment": flags.fulfillment ? "on" : "off",
          "covenant.teamSummary": flags.teamSummary ? "on" : "off",
          "covenant.welcome": flags.welcome ? "on" : "off",
          "covenant.anniversary": flags.anniversary ? "on" : "off",
          "covenant.email": flags.email ? "on" : "off",
          "covenant.inbox": flags.inbox ? "on" : "off",
          "covenant.push": flags.push ? "on" : "off",
        },
      }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? (automation ? "Automatic reminders are on." : "Automatic reminders are off.") : body.error || "Could not save settings.");
  }

  async function openPartner(id: string) {
    if (sample) {
      setProfile({
        id,
        inviteName: "Ada Mensah",
        status: "active",
        startDate: "2026-01-01",
        preferredDay: 5,
        notes: null,
        followUp: false,
        remindersPaused: false,
        reversalReview: false,
        anniversary: "January 2026",
        annualCents: 25000,
        month: { commitmentCents: 25000, receivedCents: 25000, remainingCents: 0, fulfillment: "fulfilled" },
        allocations: [
          { id: "s1", amountCents: 10000, periodKey: "2026-12", status: "applied", source: "cash" },
          { id: "s2", amountCents: 15000, periodKey: "2026-12", status: "applied", source: "zelle" },
        ],
        messages: [],
      });
      return;
    }
    const response = await fetch(`/api/finance/covenant?view=partner&id=${encodeURIComponent(id)}${period ? `&period=${encodeURIComponent(period)}` : ""}`, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok) {
      setTone("error");
      setMessage(body.error || "Could not open this partnership.");
      return;
    }
    setProfile(body.partner);
  }

  const openPartnerRef = useRef(openPartner);
  openPartnerRef.current = openPartner;
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialPeriod = params.get("period");
    if (initialPeriod && /^\d{4}-\d{2}$/.test(initialPeriod)) setPeriod(initialPeriod);
    const partner = params.get("partner");
    if (partner) void openPartnerRef.current(partner);
    function onPop() {
      const nextParams = new URLSearchParams(window.location.search);
      setTab(nextParams.get("tab") || "overview");
      const nextPeriod = nextParams.get("period");
      if (nextPeriod && /^\d{4}-\d{2}$/.test(nextPeriod)) setPeriod(nextPeriod);
      const nextPartner = nextParams.get("partner");
      if (nextPartner) void openPartnerRef.current(nextPartner);
      else setProfile(null);
      setMessage(null);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function showPartner(id: string) {
    const params = new URLSearchParams(window.location.search);
    params.set("tab", "partners");
    params.set("partner", id);
    if (period) params.set("period", period);
    window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`);
    setGiftMode("");
    void openPartner(id);
  }

  function changePeriod(delta: number) {
    const base = period || denverIsoDate().slice(0, 7);
    const next = shiftPeriod(base, delta);
    setPeriod(next);
    const params = new URLSearchParams(window.location.search);
    params.set("period", next);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }

  async function partnerAction(action: string, extra: Record<string, unknown> = {}) {
    if (!profile) return;
    if (sample) {
      setTone("ok");
      setMessage("Sample preview. This does not change a real partnership.");
      return;
    }
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, partnershipId: profile.id, ...extra }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? "Partnership updated." : body.error || "Could not update this partnership.");
    if (response.ok) {
      setReloadKey((value) => value + 1);
      await openPartner(profile.id);
    }
  }

  const data = overview;

  function matchesHistory(row: MessageRow) {
    if (historyFilter === "test") return Boolean(row.test);
    if (historyFilter === "live") return !row.test;
    if (historyFilter === "scheduled") return row.status === "queued" || row.status === "held";
    if (historyFilter === "sent") return row.status === "sent";
    if (historyFilter === "failed") return row.status === "failed";
    if (historyFilter === "suppressed") return row.status === "skipped" || row.status === "cancelled";
    return true;
  }

  function demonstrationPreview(kind: string) {
    const template = templates.find((item) => item.key === kind);
    const source = template?.body || "Hello [First Name], this demonstration is for [Month]. Commitment [Commitment]. Contributed [Contributed]. Remaining [Remaining].";
    return source
      .replaceAll("[First Name]", "Jordan")
      .replaceAll("[Full Name]", "Jordan Example")
      .replaceAll("[Month]", data?.label || (period ? monthLabel(period) : "This month"))
      .replaceAll("[Commitment]", "$250.00")
      .replaceAll("[Contributed]", "$100.00")
      .replaceAll("[Remaining]", "$150.00")
      .replaceAll("[Contribution]", "$100.00")
      .replaceAll("[Link]", "https://shanahcity.org/covenant")
      .replaceAll("[Church]", "Shanah City")
      .replaceAll("[Signature]", "Apostle Zaq Nombre");
  }

  async function toggleSetting(key: string, on: boolean) {
    const previous = Boolean(flags[key]);
    setFlags((current) => ({ ...current, [key]: on }));
    if (sample) return;
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "settings", values: { [`covenant.${key}`]: on ? "on" : "off" } }),
    });
    const body = await response.json();
    if (!response.ok) {
      setFlags((current) => ({ ...current, [key]: previous }));
      setTone("error");
      setMessage(body.error || "Could not save this setting.");
      return;
    }
    setTone("ok");
    setMessage(on ? `${MESSAGE_TITLES[key] || "This setting"} is on.` : `${MESSAGE_TITLES[key] || "This setting"} is off.`);
  }

  async function sendTest() {
    if (sample || testLock.current) return;
    testLock.current = true;
    setTestBusy(true);
    try {
      const response = await fetch("/api/finance/covenant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", kind: testKind, channel: testChannel }),
      });
      const body = await response.json();
      setTone(response.ok ? "ok" : "error");
      setMessage(response.ok ? body.message || "Test recorded." : body.error || "Could not send the test.");
      if (response.ok) setReloadKey((value) => value + 1);
    } finally {
      window.setTimeout(() => {
        testLock.current = false;
        setTestBusy(false);
      }, 8000);
    }
  }

  async function saveTemplate(approve: boolean) {
    if (sample) return;
    const response = await fetch("/api/finance/covenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "template", key: templateKey, draftBody: draft, approve }),
    });
    const body = await response.json();
    setTone(response.ok ? "ok" : "error");
    setMessage(response.ok ? (approve ? "Template approved." : "Draft saved.") : body.error || "Could not save the template.");
  }

  const monthName = data?.label || (period ? monthLabel(period) : "This month");
  const screen = tab === "reminders" ? "messages" : tab;

  return (
    <div className="fin-page">
      {message ? (
        <p className={`fin-toast${tone === "ok" ? " ok" : ""}`} role="status">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage(null)}>Dismiss</button>
        </p>
      ) : null}
      <nav className="fin-covenant-subnav" aria-label="Covenant Partners">
        {SCREENS.map(([key, label]) => (
          <button key={key} type="button" className={screen === key ? "is-current" : ""} onClick={() => go(key)}>{label}</button>
        ))}
      </nav>

      {screen === "overview" ? (
        <>
          <div className="fin-month-step">
            <button type="button" aria-label="Previous month" onClick={() => changePeriod(-1)}>‹</button>
            <strong>{monthName}</strong>
            <button type="button" aria-label="Next month" onClick={() => changePeriod(1)}>›</button>
          </div>
          <section className="fin-hero fin-covenant-hero">
            <p className="fin-kicker">{monthName}</p>
            <p className="fin-meta">Total contributions received</p>
            <p className="fin-amount">{ready && data ? formatCents(data.actualCents) : "$0.00"}</p>
            <p className="fin-meta">Monthly commitment target {ready && data ? formatCents(data.expectedCents) : "$0.00"}</p>
            <p className="fin-meta">Remaining commitments {ready && data ? formatCents(data.remainingCents) : "$0.00"}</p>
            <div className="fin-progress" aria-hidden="true"><i style={{ width: `${Math.min(100, data?.fulfillmentPercent ?? 0)}%` }} /></div>
            <p className="fin-meta">Fulfillment {ready && data ? `${data.fulfillmentPercent}%` : "0%"}</p>
          </section>
          <div className="fin-scores">
            <Score label="Active partners" value={ready && data ? String(data.active) : "0"} />
            <Score label="Fulfilled commitments" value={ready && data ? String(data.fulfilled) : "0"} />
            <Score label="Partially fulfilled" value={ready && data ? String(data.partial) : "0"} />
            <Score label="Awaiting contributions" value={ready && data ? String(data.pending) : "0"} />
          </div>
          <div className="fin-actions-row">
            <button className="fin-primary" type="button" onClick={() => go("enroll")}>Enroll</button>
            <button className="fin-secondary" type="button" onClick={() => {
              if (ready && data && data.active === 0) {
                setGuide("Enrollment is required before a gift can be recorded.");
                return;
              }
              setGuide("Choose a partner to record a contribution.");
              go("partners");
            }}>Record gift</button>
            <button className="fin-secondary" type="button" onClick={() => {
              if (ready && data && data.active === 0) {
                setGuide("Enrollment is required before a gift can be matched.");
                return;
              }
              setGuide("Choose a partner to match an existing contribution.");
              go("partners");
            }}>Match gift</button>
            <button className="fin-secondary" type="button" onClick={() => go("messages")}>Messages</button>
          </div>
          {guide ? <p className="fin-meta">{guide}</p> : null}
          <div className="fin-covenant-rows">
            <button type="button" className="fin-manage-link" onClick={() => go("partners")}>Partner directory</button>
            <button type="button" className="fin-manage-link" onClick={() => go("queue")}>Contributions</button>
            <button type="button" className="fin-manage-link" onClick={() => go("messages")}>Communications</button>
            <button type="button" className="fin-manage-link" onClick={() => go("reports")}>Partnership reports</button>
            <button type="button" className="fin-manage-link" onClick={() => go("settings")}>Program settings</button>
          </div>
          <section className="fin-panel">
            <h2>Recent months</h2>
            {(data?.trend ?? []).map((item) => <p key={item.periodKey} className="fin-meta">{monthLabel(item.periodKey)} received {formatCents(item.actualCents)}</p>)}
            <h2>Recent partnership gifts</h2>
            {(data?.recent ?? []).map((row) => <p key={row.id} className="fin-meta">{row.name}, {row.source}, {formatCents(row.amountCents)}</p>)}
            {ready && !data?.recent.length ? <p className="fin-meta">No partnership gifts yet.</p> : null}
          </section>
        </>
      ) : null}

      {tab === "enroll" && enrolledName ? (
        <section className="fin-panel">
          <h2>Partnership active</h2>
          <p>{enrolledName} is enrolled. This does not authorize a recurring payment, and no welcome was sent while automation is off.</p>
          <button className="fin-primary" type="button" onClick={() => { setEnrolledName(null); go("partners"); }}>View partner directory</button>
        </section>
      ) : null}
      {tab === "enroll" && !enrolledName ? (
        <form className="fin-panel" onSubmit={enroll}>
          <p className="fin-meta">Step {step + 1} of 4</p>
          {step === 0 ? (
            <>
              <FinanceMemberSearch sample={sample} label="Find a member" selected={selected} onSelect={setSelected} onClear={() => setSelected(null)} />
              {selected ? (
                <div className="fin-member-card">
                  <strong>{selected.name}</strong>
                  <p className="fin-meta">{selected.email || "No email on file"}</p>
                  <p className="fin-meta">{selected.phone || "No phone on file"}</p>
                </div>
              ) : null}
              {selected ? null : (
                <>
                  <label>Email for someone not in the app yet
                    <input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} autoComplete="off" />
                  </label>
                  <FinanceEmailSuggest sample={sample} email={inviteEmail} onUseMember={setSelected} />
                </>
              )}
              <label>Private note for Finance
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
              </label>
            </>
          ) : null}
          {step === 1 ? (
            <>
              <label>Monthly commitment (minimum $250)
                <input inputMode="decimal" placeholder="250 or more" required value={amount} onChange={(event) => setAmount(event.target.value)} />
              </label>
              <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(Math.round(Number(amount || 0) * 100))}</p>
              <label>Start date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
              <label>Preferred day of the month
                <input inputMode="numeric" value={preferredDay} onChange={(event) => setPreferredDay(event.target.value)} />
              </label>
              <label>Partnership
                <select value={kind} onChange={(event) => setKind(event.target.value)}>
                  <option value="individual">Individual</option>
                  <option value="household">Household</option>
                </select>
              </label>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <label>Preferred channel
                <select value={channel} onChange={(event) => setChannel(event.target.value)}>
                  <option value="push">App notification</option>
                  <option value="email">Email</option>
                  <option value="sms">Text, only with consent</option>
                  <option value="none">No reminders</option>
                </select>
              </label>
              <label className="fin-check"><input type="checkbox" checked={sms} onChange={(event) => setSms(event.target.checked)} /> They agree to receive partnership texts</label>
              <label className="fin-check"><input type="checkbox" checked={community} onChange={(event) => setCommunity(event.target.checked)} /> Invite them to the private Covenant Partners family</label>
              <p className="fin-meta">Texts stay off until SMS is approved and they have consent. Monthly reminders stay off until automation is turned on.</p>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <h2>Review</h2>
              <p>{selected?.name || inviteEmail || "New invite"}</p>
              <p className="fin-meta">{formatCents(Math.round(Number(amount || 0) * 100))} each month from {formatFinanceDay(startDate)}. Preferred day {preferredDay}. {kind}. {channel}.</p>
              <p className="fin-meta">Enrollment creates the partnership and the private page. It does not authorize a recurring payment, and it does not send a welcome while automation is off.</p>
              {enrollPreview ? (
                <>
                  <p className="fin-meta">Monthly commitment {formatCents(enrollPreview.commitmentCents)}</p>
                  <p className="fin-meta">Existing verified tithe contributions {formatCents(enrollPreview.eligibleCents)}</p>
                  <p className="fin-meta">Remaining commitment {formatCents(enrollPreview.remainingCents)}</p>
                  <p className="fin-meta">Initial partnership status {commitmentLabel({ status: "active", received: enrollPreview.eligibleCents, commitment: enrollPreview.commitmentCents, started: true, monthClosed: false })}</p>
                  {enrollPreview.rows.map((row) => (
                    <p key={row.id} className="fin-meta">{formatFinanceDay(row.givenOn)} {formatCents(row.amountCents)} {row.method} {row.fund || "unclassified"}. {reasonLabel(row.reason)}</p>
                  ))}
                </>
              ) : selected ? <p className="fin-meta">Checking this month's contributions.</p> : null}
            </>
          ) : null}
          <button className="fin-primary" type="submit">{step < 3 ? "Continue" : "Activate partnership"}</button>
        </form>
      ) : null}

      {tab === "partners" ? (
        <section className="fin-panel">
          {profile ? (
            <>
              <div className="fin-partner">
                <span className="fin-avatar-fallback" aria-hidden="true">{initials(profile.inviteName)}</span>
                <span>
                  <strong>{profile.inviteName}</strong>
                  <br />
                  <span className="fin-meta">{profile.month.label || profile.status}</span>
                </span>
              </div>
              <p className="fin-meta">Selected commitment month {monthName}</p>
              <p className="fin-meta">Monthly commitment {formatCents(profile.month.commitmentCents)}</p>
              <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(profile.month.receivedCents)}</p>
              <p className="fin-meta">Amount received</p>
              <p className="fin-meta">Remaining commitment {formatCents(profile.month.remainingCents)}</p>
              {profile.month.receivedCents > profile.month.commitmentCents ? <p className="fin-meta">Additional contribution {formatCents(profile.month.receivedCents - profile.month.commitmentCents)}. This stays in {monthName} and is not carried forward.</p> : null}
              <div className="fin-progress" aria-hidden="true"><i style={{ width: `${profile.month.commitmentCents > 0 ? Math.min(100, Math.round((profile.month.receivedCents / profile.month.commitmentCents) * 100)) : 0}%`, background: "#1a2240" }} /></div>
              <p className="fin-meta">This year {formatCents(profile.annualCents)}</p>
              <div className="fin-actions-row">
                <button className="fin-primary" type="button" onClick={() => { setGiftMode("record"); setGiftMonth(period || giftMonth); if (!sample) void fetch("/api/finance/team?view=sheets", { cache: "no-store" }).then((response) => response.json()).then((body) => setServiceCounts(body.counts ?? [])).catch(() => setServiceCounts([])); }}>Record Covenant Contribution</button>
                <button className="fin-secondary" type="button" onClick={() => { setGiftMode("match"); setMatches([]); }}>Match Existing Contribution</button>
                <button className="fin-secondary" type="button" onClick={() => {
                  if (sample) { setMessage("Sample preview. This does not allocate a gift."); return; }
                  void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reconcile", partnershipId: profile.id, periodKey: period || undefined }) })
                    .then(async (response) => {
                      const body = await response.json();
                      setTone(response.ok ? "ok" : "error");
                      setMessage(response.ok ? `Reconciled. ${formatCents(body.eligibleCents)} is allocated. Remaining commitment ${formatCents(body.remainingCents)}.` : body.error || "Could not reconcile.");
                      if (response.ok) {
                        setReconcileReport(body);
                        setReloadKey((value) => value + 1);
                        await openPartner(profile.id);
                      }
                    });
                }}>Reconcile Existing Contributions</button>
              </div>
              {giftMode === "record" ? (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (sample) { setMessage("Sample preview. This does not record a gift."); return; }
                  void partnerAction("record-gift", {
                    amountCents: Math.round(Number(giftAmount) * 100),
                    method: giftMethod,
                    givenOn: giftDate,
                    periodKey: giftMonth || period,
                    reference: giftReference,
                    verificationStatus: giftStatus,
                    evidence: giftEvidence,
                    notes: giftNotes,
                    reason: giftReason,
                    serviceCountId: giftCount || null,
                    idempotencyKey: `covenant-${profile.id}-${giftDate}-${giftAmount}-${giftReference}`,
                  });
                }}>
                  <h2>Record new income</h2>
                  <p className="fin-meta">Partner {profile.inviteName}. Amount {giftAmount ? formatCents(Math.round(Number(giftAmount) * 100)) : "not entered"}. Method {giftMethod}. Payment date {giftDate ? formatFinanceDay(giftDate) : "not entered"}. Commitment month {monthLabel(giftMonth || period || denverIsoDate().slice(0, 7))}. Reference {giftReference || "none"}. Verification {giftStatus}. Service count {giftCount || "none"}.</p>
                  <p className="fin-meta">This creates one income record, then applies the tithe to this commitment. It is not a match of money already in the books.</p>
                  <label>Contribution amount<input inputMode="decimal" value={giftAmount} onChange={(event) => setGiftAmount(event.target.value)} /></label>
                  <label>Payment method
                    <select value={giftMethod} onChange={(event) => setGiftMethod(event.target.value)}>
                      <option value="cashapp">Cash App</option>
                      <option value="zelle">Zelle</option>
                      <option value="cash">Cash</option>
                      <option value="check">Check</option>
                      <option value="bank">Bank transfer</option>
                      <option value="other">Other approved method</option>
                    </select>
                  </label>
                  <label>Actual payment date<input type="date" value={giftDate} onChange={(event) => setGiftDate(event.target.value)} /></label>
                  <label>Commitment month<input type="month" value={giftMonth || period} onChange={(event) => setGiftMonth(event.target.value)} /></label>
                  <label>Payment reference<input value={giftReference} onChange={(event) => setGiftReference(event.target.value)} /></label>
                  <label>Verification status
                    <select value={giftStatus} onChange={(event) => setGiftStatus(event.target.value)}>
                      <option value="verified">Verified</option>
                      <option value="pending">Awaiting verification</option>
                    </select>
                  </label>
                  <label>Service count
                    <select value={giftCount} onChange={(event) => setGiftCount(event.target.value)}>
                      <option value="">Not part of a service count</option>
                      {serviceCounts.map((count) => <option key={count.id} value={count.id}>{formatFinanceDay(count.serviceDate)} · {count.serviceKey} · {count.status}</option>)}
                    </select>
                  </label>
                  <p className="fin-meta">Cash already included in an approved service count is classified here and does not increase that count. A separate payment is recorded once through the normal contribution workflow.</p>
                  <label>Supporting evidence<textarea value={giftEvidence} onChange={(event) => setGiftEvidence(event.target.value)} rows={2} /></label>
                  <label>Administrative notes<textarea value={giftNotes} onChange={(event) => setGiftNotes(event.target.value)} rows={2} /></label>
                  <label>Reason, required for a past month<textarea value={giftReason} onChange={(event) => setGiftReason(event.target.value)} rows={2} /></label>
                  <p className="fin-meta">After this gift, the remaining commitment would be {formatCents(Math.max(0, profile.month.remainingCents - Math.round(Number(giftAmount || 0) * 100)))}.</p>
                  <button className="fin-primary" type="submit">Save contribution</button>
                </form>
              ) : null}
              {giftMode === "match" ? (
                <form onSubmit={(event) => {
                  event.preventDefault();
                  if (sample) return;
                  const amountCents = matchAmount ? Math.round(Number(matchAmount) * 100) : "";
                  void fetch(`/api/finance/covenant?view=gifts&id=${encodeURIComponent(profile.id)}&reference=${encodeURIComponent(matchReference)}&method=${encodeURIComponent(matchMethod)}&givenOn=${encodeURIComponent(matchDate)}&amountCents=${amountCents}&fund=tithe`, { cache: "no-store" })
                    .then((response) => response.json())
                    .then((body) => setMatches(body.gifts ?? []));
                }}>
                  <h2>Match existing income</h2>
                  <p className="fin-meta">This classifies a verified tithe that is already in the books. It does not add church income.</p>
                  <label>Reference<input value={matchReference} onChange={(event) => setMatchReference(event.target.value)} /></label>
                  <label>Amount<input inputMode="decimal" value={matchAmount} onChange={(event) => setMatchAmount(event.target.value)} /></label>
                  <label>Payment method
                    <select value={matchMethod} onChange={(event) => setMatchMethod(event.target.value)}>
                      <option value="">Any</option>
                      <option value="cashapp">Cash App</option>
                      <option value="zelle">Zelle</option>
                      <option value="cash">Cash</option>
                      <option value="check">Check</option>
                      <option value="bank">Bank transfer</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label>Payment date<input type="date" value={matchDate} onChange={(event) => setMatchDate(event.target.value)} /></label>
                  <label>Commitment month<input type="month" value={giftMonth || period} onChange={(event) => setGiftMonth(event.target.value)} /></label>
                  <label>Reason, required for a past month<textarea value={giftReason} onChange={(event) => setGiftReason(event.target.value)} rows={2} /></label>
                  <button className="fin-secondary" type="submit">Search contributions</button>
                  {matches.map((row) => (
                    <button type="button" key={`${row.kind}-${row.id}`} className="fin-row" onClick={() => void partnerAction("match-gift", { givingRecordId: row.kind === "giving" ? row.id : null, contributionId: row.kind === "contribution" ? row.id : null, periodKey: giftMonth || period, reason: giftReason })}>
                      <span className="fin-row-copy"><strong>{formatCents(row.amountCents)}</strong><br /><span className="fin-meta">{row.method} · {formatFinanceDay(row.givenOn)} · {row.reference || "No reference"}{row.inServiceCount ? " · Already in a service count" : ""}</span></span>
                      <span className="fin-row-end">Match</span>
                    </button>
                  ))}
                </form>
              ) : null}
              {profile.reversalReview ? <p className="fin-meta">A refund reduced a gift. Review this partnership before another reminder goes out.</p> : null}
              {reconcileReport ? (
                <>
                  <h2>Reconciliation</h2>
                  <p className="fin-meta">Allocated this month {formatCents(reconcileReport.eligibleCents)}. Newly allocated {reconcileReport.matched ?? 0}. Remaining {formatCents(reconcileReport.remainingCents)}.</p>
                  {reconcileReport.rows.filter((row) => row.disposition !== "allocated").map((row) => (
                    <p key={row.id} className="fin-meta">{formatFinanceDay(row.givenOn)} {formatCents(row.amountCents)} {row.method}. {reasonLabel(row.reason)}</p>
                  ))}
                </>
              ) : null}
              <h2>Contribution history</h2>
              {profile.allocations.length ? profile.allocations.map((row) => (
                <div key={row.id}>
                  <p>{formatCents(row.amountCents)} {row.method || row.source}</p>
                  <p className="fin-meta">{row.givenOn ? formatFinanceDay(row.givenOn) : monthLabel(row.periodKey)}. {row.fund || "Tithe"}. Commitment month {monthLabel(row.periodKey)}. {row.status === "applied" ? "Allocated" : row.status}. {row.reference ? `Reference ending ${row.reference}` : "No processor reference"}.</p>
                  {row.givenOn ? <a className="fin-secondary" href={`/finance/activity?date=${encodeURIComponent(row.givenOn)}`}>Open in Activity</a> : null}
                  {row.status !== "void" ? <button className="fin-secondary" type="button" onClick={() => void partnerAction("correct-allocation", { allocationId: row.id, correction: "void", reason: correctionReason })}>Remove from partnership</button> : null}
                </div>
              )) : <p className="fin-meta">No gifts are linked yet.</p>}
              <label>Correction reason
                <input value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} placeholder="Required before a correction" />
              </label>
              <h2>Payment methods</h2>
              <p className="fin-meta">{profile.allocations.length ? [...new Set(profile.allocations.map((row) => row.source))].join(", ") : "No contribution method has been recorded yet."}</p>
              <h2>Communication history</h2>
              {profile.messages.length ? profile.messages.map((row) => (
                <p key={row.id} className="fin-meta">{MESSAGE_TITLES[row.kind] || "Partnership message"}. {CHANNEL_LABELS[row.channel || ""] || row.channel || "In-app"}. {statusLabel(row.status)}. {row.createdAt ? denverStamp(row.createdAt) : row.periodKey || ""}</p>
              )) : <p className="fin-meta">No messages for this partnership yet.</p>}
              {profile.notes ? <p className="fin-meta">{profile.notes}</p> : null}
              <details className="fin-menu">
                <summary>Manage partnership</summary>
                <label>New monthly commitment (minimum $250)
                  <input inputMode="decimal" placeholder="250 or more" value={nextAmount} onChange={(event) => setNextAmount(event.target.value)} />
                </label>
                <label>Effective date
                  <input type="date" value={nextDate} onChange={(event) => setNextDate(event.target.value)} />
                </label>
                <button className="fin-secondary" type="button" onClick={() => {
                  const commitmentCents = parseCovenantCommitmentCents(nextAmount);
                  if (commitmentCents === null) {
                    setTone("error");
                    setMessage(COMMITMENT_AMOUNT_ERROR);
                    return;
                  }
                  void partnerAction("commitment", { amountCents: commitmentCents, effectiveOn: nextDate });
                }}>Save future commitment</button>
                <button className="fin-secondary" type="button" onClick={() => void partnerAction("status", { status: profile.status === "active" ? "paused" : "active" })}>{profile.status === "active" ? "Pause partnership" : "Resume partnership"}</button>
                <button className="fin-secondary" type="button" onClick={() => void partnerAction("update", { followUp: !profile.followUp })}>{profile.followUp ? "Clear follow-up" : "Needs a call"}</button>
                <button className="fin-secondary" type="button" onClick={() => void partnerAction("update", { remindersPaused: !profile.remindersPaused })}>{profile.remindersPaused ? "Resume reminders" : "Pause reminders"}</button>
                <button className="fin-secondary" type="button" onClick={() => { if (sample || window.confirm("End this partnership? Past gifts stay in the books.")) void partnerAction("status", { status: "ended" }); }}>End partnership</button>
              </details>
              <label>Personal note
                <textarea value={personalNote} onChange={(event) => setPersonalNote(event.target.value)} rows={4} />
              </label>
              <button className="fin-secondary" type="button" onClick={() => void partnerAction("note", { note: personalNote })}>Send this note</button>
            </>
          ) : (
            <>
              <button className="fin-primary" type="button" onClick={() => go("enroll")}>Enroll</button>
              <label>Search partners
                <input type="search" value={partnerQuery} onChange={(event) => setPartnerQuery(event.target.value)} placeholder="Name, email, or phone" autoComplete="off" />
              </label>
              <label>Partnership status
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="ended">Ended</option>
                  <option value="pending_commitment">Pending commitment</option>
                  <option value="all">All partners</option>
                </select>
              </label>
              <label>Monthly fulfillment
                <select value={fulfillFilter} onChange={(event) => setFulfillFilter(event.target.value)}>
                  <option value="all">All months</option>
                  <option value="fulfilled">Fulfilled</option>
                  <option value="partial">Partially fulfilled</option>
                  <option value="pending">Awaiting contribution</option>
                </select>
              </label>
              {guide ? <p className="fin-meta">{guide}</p> : null}
              {(() => {
                const needle = partnerQuery.trim().toLowerCase();
                const digits = needle.replace(/\D/g, "");
                const visible = partners.filter((row) => {
                  if (statusFilter !== "all" && row.status !== statusFilter) return false;
                  if (fulfillFilter === "fulfilled" && row.fulfillment !== "fulfilled" && row.fulfillment !== "exceeded") return false;
                  if (fulfillFilter === "partial" && row.fulfillment !== "partial") return false;
                  if (fulfillFilter === "pending" && row.fulfillment !== "pending" && row.fulfillment !== "none") return false;
                  if (!needle) return true;
                  const hay = `${row.name} ${row.email ?? ""}`.toLowerCase();
                  const phone = (row.phone ?? "").replace(/\D/g, "");
                  return hay.includes(needle) || (digits.length > 0 && phone.includes(digits));
                });
                const pendingVisible = (statusFilter === "all" || statusFilter === "pending_commitment") && fulfillFilter === "all"
                  ? pendingCommitments.filter(member => !needle || `${member.name} ${member.email ?? ""}`.toLowerCase().includes(needle) || (digits.length > 0 && (member.phone ?? "").replace(/\D/g, "").includes(digits)))
                  : [];
                if (!directoryReady) return <p className="fin-meta">{tone === "error" && message ? "Partner directory unavailable. Please try again." : "Loading partners."}</p>;
                if (!partners.length && !pendingCommitments.length) {
                  return (
                    <>
                      <h2>Build your Covenant Partners family.</h2>
                      <p>Enroll your first Covenant Partner to begin tracking monthly commitments and celebrating their generosity.</p>
                      <button className="fin-primary" type="button" onClick={() => go("enroll")}>Enroll First Partner</button>
                    </>
                  );
                }
                return (
                  <>
                    <p className="fin-meta">{visible.length} enrolled {visible.length === 1 ? "partner" : "partners"} · {pendingVisible.length} pending commitment</p>
                    {visible.map((row) => {
                      const percent = row.commitmentCents > 0 ? Math.min(100, Math.round((row.receivedCents / row.commitmentCents) * 100)) : 0;
                      return (
                        <button type="button" key={row.id} className="fin-partner" onClick={() => showPartner(row.id)}>
                          <span className="fin-avatar-fallback" aria-hidden="true">{initials(row.name)}</span>
                          <span>
                            <strong>{row.name}</strong>
                            <br />
                            <span className="fin-meta">Monthly commitment {formatCents(row.commitmentCents)}</span>
                            <br />
                            <span className="fin-meta">Contributed {formatCents(row.receivedCents)} · Remaining {formatCents(row.remainingCents)}</span>
                            <span className="fin-progress" aria-hidden="true"><i style={{ width: `${percent}%`, background: "#1a2240" }} /></span>
                            <span className="fin-meta">{row.label || row.status}</span>
                          </span>
                        </button>
                      );
                    })}
                    {pendingVisible.length > 0 ? (
                      <div aria-label="Group members pending commitment">
                        <h2>Pending commitment</h2>
                        <p className="fin-meta">Members from the Covenant Partners group appear here automatically. They are not included in financial totals until their commitment is confirmed.</p>
                        {pendingVisible.map(member => (
                          <div key={member.id} className="fin-partner">
                            <span className="fin-avatar-fallback" aria-hidden="true">{initials(member.name)}</span>
                            <span className="min-w-0 break-words">
                              <strong>{member.name}</strong>
                              <br />
                              <span className="fin-meta">Group member · Pending commitment</span>
                              {canEnrollGroupMember ? <><br /><button className="fin-secondary" type="button" onClick={() => enrollGroupMember(member)}>Confirm commitment</button></> : null}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {visible.length === 0 && pendingVisible.length === 0 ? <p className="fin-meta">No partners match this search.</p> : null}
                  </>
                );
              })()}
            </>
          )}
        </section>
      ) : null}

      {tab === "queue" ? (
        <section className="fin-panel">
          <h2>Contributions</h2>
          <p className="fin-meta">Reported Cash App and Zelle payments stay awaiting verification until Finance matches them to money actually received. They do not count toward a commitment before that.</p>
          <p>{queueNote || (ready ? "No reported payments are waiting." : "Loading the review queue.")}</p>
          {needsReview.map((row) => (
            <p key={row.id} className="fin-meta">{row.partnerName} {formatFinanceDay(row.givenOn)} {formatCents(row.amountCents)} {row.method}. {reasonLabel(row.reason)} This gift is waiting for review.</p>
          ))}
          {intents.map((intent) => (
            <div key={intent.id}>
              <p className="fin-meta">{intent.name} reported {intent.methodKey} for {intent.fund}. {formatCents(Math.round(intent.amount * 100))} is awaiting verification.</p>
              {intent.partnershipId && ["tithe", "tithes", "covenant"].includes(intent.fund) ? (
                <button className="fin-secondary" type="button" onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "record-gift", partnershipId: intent.partnershipId, amountCents: Math.round(intent.amount * 100), method: intent.methodKey, givenOn: denverIsoDate(), periodKey: period || denverIsoDate().slice(0, 7), offPlatformIntentId: intent.id, verificationStatus: "verified", idempotencyKey: `covenant-intent-${intent.id}` }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? (body.counted ? "Verified and applied to the commitment." : "Recorded and awaiting verification.") : body.error || "Could not record this payment."); if (response.ok) setReloadKey((value) => value + 1); })}>Verify and record once</button>
              ) : <p className="fin-meta">This reported fund is not tithe, so it is not applied to the Covenant commitment.</p>}
            </div>
          ))}
        </section>
      ) : null}

      {screen === "messages" ? (
        <section className="fin-panel">
          <p className="fin-meta">{automation ? "The master switch is on." : "All automation is off until the Senior Pastor turns it on."}</p>
          {PROGRAMS.map((program) => {
            const enabled = Boolean(flags[program.key]);
            const count = !data ? "Loading" : program.count === "active" ? `${data.active} active partners` : program.count === "open" ? `${data.pending + data.partial} partners with an open commitment` : program.count === "team" ? "Senior Pastor and Finance Administrators" : "After a verified gift";
            return (
              <article key={program.key} className="fin-comm">
                <header>
                  <strong>{program.name}</strong>
                  <span className="fin-meta">{enabled && automation ? "On" : "Off"}</span>
                </header>
                <p>{program.description}</p>
                <p className="fin-meta">Schedule {program.schedule}</p>
                <p className="fin-meta">Next {enabled && automation ? program.schedule : "Not scheduled. This message is off."}</p>
                <p className="fin-meta">Eligible recipients {count}</p>
                <label className="fin-check">
                  <input type="checkbox" checked={enabled} onChange={(event) => void toggleSetting(program.key, event.target.checked)} />
                  {enabled ? "Activated" : "Not activated"}
                </label>
              </article>
            );
          })}
          <button type="button" className="fin-manage-link" onClick={() => go("templates")}>Message templates</button>
          <button type="button" className="fin-manage-link" onClick={() => { setHistoryFilter("scheduled"); go("history"); }}>Scheduled messages</button>
          <button type="button" className="fin-manage-link" onClick={() => go("channels")}>Delivery channels</button>
          <button type="button" className="fin-manage-link" onClick={() => { setHistoryFilter("all"); go("history"); }}>Communication history</button>
          <button type="button" className="fin-manage-link" onClick={() => go("test")}>Test messages</button>
        </section>
      ) : null}

      {tab === "history" ? (
        <section className="fin-panel">
          <label>Show
            <select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)}>
              <option value="all">All messages</option>
              <option value="test">Test messages</option>
              <option value="live">Live messages</option>
              <option value="scheduled">Scheduled</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="suppressed">Suppressed</option>
            </select>
          </label>
          {messages.filter(matchesHistory).length ? messages.filter(matchesHistory).map((row) => (
            <article key={row.id} className="fin-comm">
              <strong>{MESSAGE_TITLES[row.kind] || "Partnership message"}</strong>
              <p className="fin-meta">{row.name}</p>
              <p className="fin-meta">{row.test ? "Test" : "Live"} · {CHANNEL_LABELS[row.channel] || row.channel} · {statusLabel(row.status)}</p>
              <p className="fin-meta">{row.createdAt ? denverStamp(row.createdAt) : "Time unavailable"}</p>
              {row.body ? <p>{row.body}</p> : null}
              {row.error ? <p className="fin-meta">Failure {errorLabel(row.error)}</p> : null}
            </article>
          )) : <p className="fin-meta">{ready ? "No messages in this view." : "Loading messages."}</p>}
        </section>
      ) : null}

      {tab === "channels" ? (
        <section className="fin-panel">
          <p className="fin-meta">These switches show the stored delivery settings. Opening this page does not change them.</p>
          {([
            ["inbox", "In-app notification"],
            ["push", "Device push"],
            ["email", "Email"],
          ] as const).map(([key, label]) => (
            <label key={key} className="fin-check">
              <input type="checkbox" checked={Boolean(flags[key])} onChange={(event) => void toggleSetting(key, event.target.checked)} />
              {label} {flags[key] ? "on" : "off"}
            </label>
          ))}
          <p className="fin-meta">Partnership texts stay {smsApproved ? "allowed by the SMS setting" : "off"}. A partner still needs their own consent before a text can be sent.</p>
        </section>
      ) : null}

      {tab === "test" ? (
        <section className="fin-panel">
          <h2>Send a test to yourself</h2>
          <p className="fin-meta">The test goes only to the signed-in administrator. It does not create a partnership and it does not message Covenant Partners.</p>
          <label>Message template
            <select value={testKind} onChange={(event) => setTestKind(event.target.value)}>
              {["month_open", "gentle", "month_end", "partial", "fulfilled", "welcome"].map((key) => <option key={key} value={key}>{MESSAGE_TITLES[key] || key}</option>)}
            </select>
          </label>
          <label>Delivery channel
            <select value={testChannel} onChange={(event) => setTestChannel(event.target.value)}>
              <option value="inbox">In-app notification</option>
              <option value="push">Device push</option>
              <option value="email">Email</option>
            </select>
          </label>
          <h2>Demonstration preview</h2>
          <p className="fin-meta">Jordan Example is a demonstration name. This is not a Covenant Partner.</p>
          <p>{demonstrationPreview(testKind)}</p>
          <button className="fin-primary" type="button" disabled={sample || testBusy} onClick={() => void sendTest()}>{testBusy ? "Sending" : "Send test to me"}</button>
        </section>
      ) : null}

      {tab === "templates" ? (
        <section className="fin-panel">
          <h2>Message templates</h2>
          <label>Template
            <select value={templateKey} onChange={(event) => {
              const key = event.target.value;
              setTemplateKey(key);
              const row = templates.find((item) => item.key === key);
              setDraft(row?.draftBody || row?.body || "");
            }}>
              {["welcome", "month_open", "gentle", "month_end", "partial", "fulfilled", "anniversary", "paused", "resumed"].map((key) => <option key={key} value={key}>{MESSAGE_TITLES[key] || key}</option>)}
            </select>
          </label>
          <label>Message
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={8} />
          </label>
          <p className="fin-meta">Use [First Name], [Month], [Commitment], [Contributed], [Remaining], [Link], and [Signature]. A draft is not sent. Approving a template is what a live message uses. Push text does not include dollar amounts.</p>
          <button className="fin-secondary" type="button" disabled={sample} onClick={() => void saveTemplate(false)}>Save draft</button>
          <button className="fin-secondary" type="button" disabled={sample} onClick={() => void saveTemplate(true)}>Approve template</button>
        </section>
      ) : null}

      {tab === "reports" ? (
        <section className="fin-panel">
          <h2>{data?.label ?? "This month"}</h2>
          <p className="fin-meta">Received is verified tithe already in the books. The year pace is not money already given.</p>
          <p>Received {data ? formatCents(data.actualCents) : "$0.00"}</p>
          <p className="fin-meta">Monthly commitment target {data ? formatCents(data.expectedCents) : "$0.00"}</p>
          <p className="fin-meta">Remaining {data ? formatCents(data.remainingCents) : "$0.00"}</p>
          <p className="fin-meta">Year pace {data ? formatCents(data.projectedAnnualCents) : "$0.00"}</p>
          <p className="fin-meta">Year received {data ? formatCents(data.actualAnnualCents) : "$0.00"}</p>
          <div className="fin-actions-row">
            <a className="fin-secondary" href={`/api/finance/covenant?format=csv${period ? `&period=${encodeURIComponent(period)}` : ""}`}>Download CSV</a>
            {sample || !onOpenPdf ? null : (
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({
                title: "Covenant Partners report",
                url: `/api/finance/covenant?format=pdf${period ? `&period=${encodeURIComponent(period)}` : ""}`,
                filename: `covenant-${period || "report"}.pdf`,
              })}>View PDF</button>
            )}
          </div>
        </section>
      ) : null}

      {tab === "settings" ? (
        <form className="fin-panel" onSubmit={saveAutomation}>
          <h2>Program settings</h2>
          <p className="fin-meta">The minimum monthly commitment is $250. Partners can choose a higher commitment, and contributions can be made in installments. Automatic reminders stay off until you turn them on. Texts stay off until SMS is approved and the partner has consented.</p>
          <label>Quiet hours begin
            <input inputMode="numeric" value={quietStart} onChange={(event) => setQuietStart(event.target.value)} />
          </label>
          <label>Quiet hours end
            <input inputMode="numeric" value={quietEnd} onChange={(event) => setQuietEnd(event.target.value)} />
          </label>
          <label>Hours between reminders
            <input inputMode="numeric" value={cooldown} onChange={(event) => setCooldown(event.target.value)} />
          </label>
          <label className="fin-check"><input type="checkbox" checked={smsApproved} onChange={(event) => setSmsApproved(event.target.checked)} /> Allow partnership texts</label>
          <label className="fin-check"><input type="checkbox" checked={automation} onChange={(event) => setAutomation(event.target.checked)} /> Master switch for partner messages</label>
          {([
            ["monthOpen", "New month encouragement"],
            ["appreciation", "Contribution appreciation"],
            ["midReminder", "Mid-month reminder"],
            ["finalReminder", "Final monthly reminder"],
            ["fulfillment", "Monthly fulfillment appreciation"],
            ["teamSummary", "Monthly Finance Team summary"],
            ["welcome", "Welcome and pause or resume notes"],
            ["anniversary", "Anniversary appreciation"],
            ["email", "Email delivery"],
            ["inbox", "In-app delivery"],
            ["push", "Device push delivery"],
          ] as const).map(([key, label]) => (
            <label key={key} className="fin-check"><input type="checkbox" checked={Boolean(flags[key])} onChange={(event) => setFlags((current) => ({ ...current, [key]: event.target.checked }))} /> {label}</label>
          ))}
          <button className="fin-primary" type="submit" disabled={sample || !ready}>Save settings</button>
          <button className="fin-secondary" type="button" onClick={() => go("templates")}>Message templates</button>
          <button className="fin-secondary" type="button" disabled={sample} onClick={() => void fetch("/api/finance/covenant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "family" }) }).then(async (response) => { const body = await response.json(); setTone(response.ok ? "ok" : "error"); setMessage(response.ok ? "The private Covenant Partners family is ready." : body.error || "Could not prepare the family."); })}>Prepare the family group</button>
        </form>
      ) : null}

      <p className="fin-meta"><Link href="/covenant">Partner view</Link> · <Link href="/groups/group-covenant-partners">Covenant Partners family</Link></p>
    </div>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  return <article className="fin-panel fin-score"><span className="fin-meta">{label}</span><strong>{value}</strong></article>;
}

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase() || "CP";
}

function statusLabel(status: string) {
  if (status === "sent") return "Sent";
  if (status === "queued" || status === "held") return "Scheduled";
  if (status === "failed") return "Failed";
  if (status === "skipped" || status === "cancelled") return "Suppressed";
  return status;
}

function errorLabel(error: string) {
  const labels: Record<string, string> = {
    no_device: "No device was registered, so no push was submitted.",
    push_failed: "The push service rejected the notification.",
    email_not_accepted: "The email provider did not accept the message.",
    no_email: "This account has no email address.",
    preview_writes_blocked: "Sending is blocked in this preview.",
    channel_disabled: "This delivery channel is off.",
    stale: "The reminder was no longer current.",
    unresolved_placeholder: "The template still has a blank field.",
    sms_not_allowed: "Text messages are not approved.",
  };
  return labels[error] || error;
}

function reasonLabel(reason: string) {
  const labels: Record<string, string> = {
    matched: "Eligible verified tithe",
    already_allocated: "Already allocated",
    earlier_month: "Earlier month. Not applied automatically",
    other_month: "Outside the selected month",
    other_member: "Belongs to another member",
    not_tithe: "Not tithe",
    not_linked: "Member identity is not established",
    identity: "Needs a confirmed member match",
    unverified: "Payment is not verified",
    reversed: "Refunded or reversed",
    excluded_test: "Excluded test transaction",
    no_credit: "No tithe amount remains",
    inactive: "Partnership is not active",
  };
  return labels[reason] || reason;
}

function denverStamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", year: "numeric" }).format(date);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" }).format(date);
  return `${day} at ${time}`;
}
