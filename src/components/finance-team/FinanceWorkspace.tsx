"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { countableFunds, findCatalogFund, fundKeyFromLabel, fundLabel, reorderCustomKeys, SYSTEM_FUNDS, type FinanceFundDefinition } from "@/lib/finance-team/funds";
import { CASH_DENOMINATIONS, cashDenominationCheck, denominationTotal } from "@/lib/finance-team/reconciliation";
import { allocationError } from "@/lib/finance-team/entry";
import { centsFromInput, formatCents, presentRecordedTotal, sumCents } from "@/lib/finance-team/money";
import { buildDonorDirectory, donorDirectoryKey, filterDonorDirectory, type DonorDirectoryEntry } from "@/lib/finance-team/donor-directory";
import { recentDonorLabel, uniqueRecentDonors } from "@/lib/finance-team/recent-donors";
import { denverIsoDate, formatFinanceDay, formatFinanceRange, formatFinanceTimestamp, lastMonthAnchor, lastWeekAnchor, periodRange } from "@/lib/finance-team/periods";
import { statementRange, type StatementPeriodKind } from "@/lib/finance-team/statements";
import { FINANCE_THANK_YOU } from "@/lib/finance-team/acknowledgments";
import { anedotReviewLabel } from "@/lib/anedot-intent-reconcile";
import { CovenantPartners } from "@/components/finance-team/CovenantPartners";
import { FinanceEmailSuggest, FinanceGuestFields, FinanceMemberSearch } from "@/components/finance-team/FinanceMemberSearch";
import { FinanceTeamAccess, type FinanceAccessMember } from "@/components/finance-team/FinanceTeamAccess";
import { FinanceNavHeader, useFinanceNavOffset } from "@/components/finance-team/FinanceNavHeader";
import { FinancePdfViewer } from "@/components/finance-team/FinancePdfViewer";
import { ProcessorReconciliation } from "@/components/finance-team/ProcessorReconciliation";
import { PayoutBankPanel } from "@/components/finance-team/PayoutBankPanel";
import { GivingEmailReconciliation, type GivingEmailAvailability } from "@/components/finance-team/GivingEmailReconciliation";
import { FinancePaymentMethods } from "@/components/finance-team/FinancePaymentMethods";
import type { FinanceMemberMatch } from "@/lib/finance-team/member-search";
import { financeHref, financeParent, safeFinanceFrom } from "@/lib/finance-team/navigation";
import { financeLoadIsCurrent, serviceCountStatusLabel, serviceCountView } from "@/lib/finance-team/service-counts";
import "./finance-workspace.css";

const PRIMARY = [
  ["record", "Record"],
  ["count", "Count"],
  ["pending", "Pending"],
  ["reports", "Reports"],
] as const;

const FULL_SECTIONS = new Set(["record", "pending", "activity", "reports", "reconcile", "reconciliation", "payouts", "service-counts/reconciliation", "donors", "thanks", "statements", "settings", "categories", "covenant"]);

const MORE = [
  ["sheets", "Weekly sheets"],
  ["donors", "Donors"],
  ["thanks", "Thank-you"],
  ["statements", "Statements"],
  ["settings", "Settings"],
  ["categories", "Offering categories"],
  ["covenant", "Covenant Partners"],
] as const;

const METHODS = ["cash", "cashapp", "zelle", "venmo", "check", "other"] as const;
const COUNT_METHODS = ["cash", "cashapp", "zelle", "venmo", "check"] as const;
const METHOD_LABELS: Record<string, string> = { cash: "Cash", cashapp: "Cash App", zelle: "Zelle", venmo: "Venmo", check: "Check", bank: "Bank transfer", other: "Other", stripe: "Stripe · Card", anedot: "Anedot · Card" };
const RECONCILIATION_LABELS: Record<string, string> = { approved: "Service count approved", open: "Service count still open", none: "No service count for this period" };

function providerLabel(method: string, paymentSource?: string | null) {
  if (method === "stripe") return "Stripe · Card";
  if (method === "anedot") return paymentSource === "bank_account" ? "Anedot · Bank" : "Anedot · Card";
  return METHOD_LABELS[method] ?? method;
}

function shortReference(value: string) {
  return value.length <= 18 ? value : `${value.slice(0, 8)}…${value.slice(-4)}`;
}
const SERVICE_LABELS: Record<string, string> = { sunday_celebration: "Sunday Celebration", friday_glory: "Friday Glory Encounter", other: "Other service" };
const COLORS = ["blue", "teal", "amber", "violet", "rose"] as const;

function hrefFor(section: string, sample: boolean, query: Record<string, string> = {}) {
  return financeHref(section, sample, query);
}

type NavOverride = { label: string; onBack: () => void; title?: string; subtitle?: string } | null;
type PdfRequest = { title: string; url: string; filename: string; backLabel?: string };

export function FinanceWorkspace({ section = "", sample = false, canViewReconciliation = false, canPreviewReconciliation = false, canApproveReconciliation = false, canExportReconciliation = false, canHistoryReconciliation = false, approverName = "", approverRole = "", initialStep = 0, initialIntent = "", initialTab = "overview", initialMemberId = "", initialFrom = "", initialMore = false, initialDate = "" }: { section?: string; sample?: boolean; canViewReconciliation?: boolean; canPreviewReconciliation?: boolean; canApproveReconciliation?: boolean; canExportReconciliation?: boolean; canHistoryReconciliation?: boolean; approverName?: string; approverRole?: string; initialStep?: number; initialIntent?: string; initialTab?: string; initialMemberId?: string; initialFrom?: string; initialMore?: boolean; initialDate?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(sample ? "Sample records only. Nothing here is a real gift." : null);
  const [noticeTone, setNoticeTone] = useState<"ok" | "error">(sample ? "ok" : "error");
  const [ready, setReady] = useState(sample);
  const [sectionLoading, setSectionLoading] = useState(!sample);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, unknown>>(sample ? sampleData(section) : {});
  const loadRequest = useRef(0);
  const [more, setMore] = useState(initialMore);
  const [compactHead, setCompactHead] = useState(false);
  const headRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [knownScope, setKnownScope] = useState(sample ? "full" : "");
  const [knownAccess, setKnownAccess] = useState(sample);
  const [pdfDoc, setPdfDoc] = useState<PdfRequest | null>(null);
  const [step, setStep] = useState(initialStep);
  const [amount, setAmount] = useState(sample ? "150.00" : "");
  const [allocations, setAllocations] = useState<{ fundKey: string; amount: string }[]>([{ fundKey: "tithe", amount: sample ? "150.00" : "" }]);
  const [method, setMethod] = useState("cash");
  const [givenOn, setGivenOn] = useState(() => (sample ? "2026-12-06" : denverIsoDate()));
  const [reference, setReference] = useState("");
  const [verification, setVerification] = useState("pending");
  const [ack, setAck] = useState("auto");
  const [notes, setNotes] = useState("");
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [donorKind, setDonorKind] = useState("member");
  const [selectedPerson, setSelectedPerson] = useState<FinanceMemberMatch | null>(sample ? { id: "sample-member", name: "Ada Mensah", firstName: "Ada", lastName: "Mensah", email: "ada@example.com", phone: "3035550100", avatarUrl: null } : null);
  const [covenantPreview, setCovenantPreview] = useState<{ name: string; commitmentCents: number; receivedCents: number; remainingCents: number; periodKey: string; label?: string } | null>(sample ? { name: "Ada Mensah", commitmentCents: 25000, receivedCents: 10000, remainingCents: 15000, periodKey: "2026-12", label: "Partially fulfilled" } : null);
  const [applyCovenant, setApplyCovenant] = useState(false);
  const [covenantMonth, setCovenantMonth] = useState(sample ? "2026-12" : "");
  const [covenantReason, setCovenantReason] = useState("");
  useEffect(() => {
    if (sample || !selectedPerson?.id) {
      if (!sample) setCovenantPreview(null);
      return;
    }
    void fetch(`/api/finance/covenant?view=member&userId=${encodeURIComponent(selectedPerson.id)}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((body) => {
        setCovenantPreview(body.partnership ?? null);
        if (body.partnership?.periodKey) setCovenantMonth(body.partnership.periodKey);
      })
      .catch(() => setCovenantPreview(null));
  }, [sample, selectedPerson?.id]);
  const [donorName, setDonorName] = useState(sample ? "Ada Mensah" : "");
  const [donorEmail, setDonorEmail] = useState(sample ? "ada@example.com" : "");
  const [donorPhone, setDonorPhone] = useState("");
  const [denoms, setDenoms] = useState<Record<string, number>>(sample ? { "10000": 2, "2000": 2 } : {});
  const [showBills, setShowBills] = useState(sample);
  const [fundIndex, setFundIndex] = useState(0);
  const [cells, setCells] = useState<Record<string, string>>(sample ? { "offering:cash": "800.00" } : {});
  const [entryKey, setEntryKey] = useState(() => (sample ? "sample-key" : `entry-${Date.now()}`));
  const [serviceCountId, setServiceCountId] = useState(sample ? "count-1" : "");
  const [intentId, setIntentId] = useState("");
  const [savedGift, setSavedGift] = useState<SavedGift | null>(null);
  const [showGiftDetails, setShowGiftDetails] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const appliedIntent = useRef("");
  const [serviceDate, setServiceDate] = useState(() => initialDate || (sample ? "2026-12-06" : denverIsoDate()));
  const [donorFocus, setDonorFocus] = useState(initialMemberId);
  const [navOverride, setNavOverride] = useState<NavOverride>(null);
  const [serviceKey, setServiceKey] = useState("sunday_celebration");
  const [varianceNote, setVarianceNote] = useState("");
  const [addedFunds, setAddedFunds] = useState<FinanceFundDefinition[]>([]);
  const [newCategory, setNewCategory] = useState("");

  useEffect(() => {
    if (sample) {
      setData(sampleData(section));
      setReady(true);
      setSectionLoading(false);
      setSectionError(null);
      return;
    }
    if (section === "covenant") return;
    const requestId = ++loadRequest.current;
    const controller = new AbortController();
    setSectionLoading(true);
    setSectionError(null);
    const path = section === "reports" || section === "statements" || section === "service-counts/reconciliation"
      ? "report"
      : section === "payouts"
        ? "payouts"
      : section === "" || section === "reconciliation" || section === "reconcile"
        ? "dashboard"
      : section === "count" || section === "record" ? "sheets"
      : section === "settings" || section === "categories" ? "funds"
      : section === "access" ? "team"
      : section;
    const requests = [fetch(section === "giving-reconciliation" ? "/api/finance/giving-reconciliation" : `/api/finance/team?view=${path}`, { cache: "no-store", signal: controller.signal })];
    if (section === "record") requests.push(fetch("/api/finance/team?view=pending", { cache: "no-store", signal: controller.signal }));
    if (section === "record" || section === "count" || section === "reports" || section === "activity") {
      requests.push(fetch("/api/finance/team?view=funds", { cache: "no-store", signal: controller.signal }));
    }
    if (section === "access") requests.push(fetch("/api/finance/team?view=access-history", { cache: "no-store", signal: controller.signal }));
    if (section === "settings") requests.push(fetch("/api/finance/team?view=church-legal", { cache: "no-store", signal: controller.signal }));
    void Promise.all(requests)
      .then(async (responses) => {
        const bodies = await Promise.all(responses.map((response) => response.json()));
        if (!financeLoadIsCurrent(requestId, loadRequest.current)) return;
        if (responses.some((response) => response.status === 401 || response.status === 403)) {
          window.location.assign("/");
          return;
        }
        if (responses.some((response) => !response.ok)) throw new Error(bodies.find((body) => body.error)?.error || "Unable to load finance.");
        setData(Object.assign({}, ...bodies));
        setReady(true);
        setSectionLoading(false);
      })
      .catch((error: Error) => {
        if (!financeLoadIsCurrent(requestId, loadRequest.current) || error.name === "AbortError") return;
        setNoticeTone("error");
        setSectionError(error.message || "Unable to load finance.");
        setReady(true);
        setSectionLoading(false);
      });
    return () => controller.abort();
  }, [sample, section, reloadTick]);

  const lines = useMemo(() => Object.entries(cells).map(([key, value]) => {
    const [fundKey, method] = key.split(":");
    return { fundKey, method, amountCents: centsFromInput(value) ?? 0 };
  }).filter((line) => line.amountCents > 0), [cells]);
  const countTotal = sumCents(lines.map((line) => line.amountCents));
  const cashCheck = cashDenominationCheck({ lines, denominations: denoms, varianceApproved: Boolean(varianceNote.trim()) });
  const catalog = useMemo(
    () => countableFunds([...(Array.isArray(data.custom) ? data.custom as FinanceFundDefinition[] : []), ...addedFunds]),
    [data, addedFunds],
  );
  const fund = catalog[fundIndex] ?? catalog.find((item) => item.key === "building") ?? catalog[0];
  const paymentCents = centsFromInput(amount);
  const allocationLines = allocations.map((row) => ({
    fundKey: row.fundKey,
    amountCents: allocations.length === 1 ? (paymentCents ?? -1) : (centsFromInput(row.amount) ?? -1),
  }));
  const allocatedCents = sumCents(allocationLines.map((line) => (line.amountCents > 0 ? line.amountCents : 0)));
  const remainingCents = (paymentCents ?? 0) - allocatedCents;
  const allocationMessage = paymentCents == null ? "Enter the total payment received." : allocationError(paymentCents, allocationLines);
  const allocationReady = allocationMessage == null;
  const counts = (data.counts as CountChoice[]) ?? [];
  const intents = (data.intents as IntentChoice[]) ?? [];
  const hydratedCount = useRef("");

  useEffect(() => {
    if (section !== "count") return;
    setServiceDate(initialDate || (sample ? "2026-12-06" : denverIsoDate()));
  }, [section, initialDate, sample]);

  useEffect(() => {
    if (sample || section !== "count" || !ready) return;
    const key = `${serviceDate}:${serviceKey}`;
    if (hydratedCount.current === key) return;
    hydratedCount.current = key;
    const match = counts.find((count) => count.serviceDate === serviceDate && count.serviceKey === serviceKey && count.status !== "approved");
    if (!match || !Array.isArray(match.lines)) return;
    const next: Record<string, string> = {};
    for (const line of match.lines) next[`${line.fundKey}:${line.method}`] = (line.amountCents / 100).toFixed(2);
    setCells(next);
    if (match.discrepancyNotes) setVarianceNote(match.discrepancyNotes);
  }, [sample, section, ready, serviceDate, serviceKey, counts]);
  const report = (data.report as ReportShape | undefined) ?? (section === "" ? undefined : undefined);

  const giftDirty = section === "record" && !savedGift && (
    step > 0
    || amount.trim() !== (sample ? "150.00" : "")
    || (sample ? selectedPerson?.id !== "sample-member" : selectedPerson !== null)
    || donorName.trim() !== (sample ? "Ada Mensah" : "")
    || donorEmail.trim() !== (sample ? "ada@example.com" : "")
    || donorPhone.trim() !== ""
    || reference.trim() !== ""
    || notes.trim() !== ""
    || allocations.length > 1
    || intentId !== ""
  );

  useEffect(() => {
    if (!giftDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const intercept = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      const next = new URL(href, window.location.href);
      if (next.pathname === window.location.pathname && next.search === window.location.search) return;
      if (!window.confirm("This gift has not been saved. Leave without saving?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", intercept, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", intercept, true);
    };
  }, [giftDirty]);

  const rememberNav = useCallback((nav: NavOverride) => setNavOverride(nav), []);
  const sectionSeen = useRef(section);
  useEffect(() => {
    if (sectionSeen.current === section) return;
    sectionSeen.current = section;
    if (noticeTone === "ok") setMessage(null);
  }, [section, noticeTone]);
  useEffect(() => {
    if (!message || noticeTone !== "ok" || sample) return;
    const timer = window.setTimeout(() => setMessage(null), 4500);
    return () => window.clearTimeout(timer);
  }, [message, noticeTone, sample]);

  useLayoutEffect(() => {
    if (section !== "covenant") setNavOverride(null);
  }, [section]);

  useEffect(() => {
    const key = `shanah-finance-scroll:${section}`;
    const saved = Number(sessionStorage.getItem(key) || 0);
    if (saved > 0) requestAnimationFrame(() => window.scrollTo(0, saved));
    const save = () => sessionStorage.setItem(key, String(window.scrollY));
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      save();
      window.removeEventListener("scroll", save);
    };
  }, [section]);

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.closest(".finance-shell")) return;
      if (!["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      window.setTimeout(() => target.scrollIntoView({ block: "center" }), 280);
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);

  function startAnotherGift() {
    setSavedGift(null);
    setShowGiftDetails(false);
    setEntryKey(`entry-${Date.now()}`);
    setAmount("");
    setAllocations([{ fundKey: "tithe", amount: "" }]);
    setReference("");
    setNotes("");
    setConfirmDuplicate(false);
    setIntentId("");
    setSelectedPerson(null);
    setDonorName("");
    setDonorEmail("");
    setDonorPhone("");
    setDonorKind("member");
    setMethod("cash");
    setVerification("pending");
    setAck("auto");
    setStep(0);
    setMessage(null);
    setReloadTick((value) => value + 1);
    router.refresh();
  }

  function rememberGift(contribution: SavedGift) {
    setSavedGift(contribution);
    setShowGiftDetails(false);
    setNoticeTone("ok");
    setMessage(sample ? "Sample mode does not save this gift." : "Gift recorded.");
    setReloadTick((value) => value + 1);
    router.refresh();
  }

  async function post(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
    if (sample) {
      if (body.action === "record") {
        rememberGift({
          id: "sample-gift",
          donorName: donorKind === "anonymous" ? "Anonymous" : donorKind === "member" ? selectedPerson?.name || "Name unavailable" : donorName,
          donorEmail: donorKind === "member" ? selectedPerson?.email ?? null : donorKind === "anonymous" ? null : donorEmail || null,
          donorPhone: donorKind === "member" ? selectedPerson?.phone ?? null : donorKind === "anonymous" ? null : donorPhone || null,
          userId: donorKind === "member" ? selectedPerson?.id ?? null : null,
          amountCents: centsFromInput(amount) ?? 0,
          method,
          givenOn,
          status: verification,
          fundKey: allocations[0]?.fundKey || "tithe",
          allocations: allocationLines.filter((line) => line.amountCents > 0),
        });
        return null;
      }
      setNoticeTone("ok");
      setMessage("Sample mode does not save.");
      return null;
    }
    const response = await fetch("/api/finance/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const payload = await response.json();
    if (response.status === 401 || response.status === 403) {
      window.location.assign("/");
      return null;
    }
    if (!response.ok) {
      setNoticeTone("error");
      setMessage(payload.error || "Request failed.");
      return null;
    }
    setNoticeTone("ok");
    if (body.action === "record") {
      const contribution = payload.contribution as SavedGift & { allocations?: { fundKey: string; amountCents: number }[] };
      rememberGift({
        id: contribution.id,
        donorName: contribution.donorName,
        donorEmail: contribution.donorEmail,
        donorPhone: contribution.donorPhone,
        userId: contribution.userId,
        amountCents: contribution.amountCents,
        method: contribution.method,
        givenOn: contribution.givenOn,
        status: contribution.status,
        fundKey: contribution.allocations?.[0]?.fundKey || allocations[0]?.fundKey || "tithe",
        allocations: contribution.allocations ?? [],
      });
      return payload;
    }
    if (body.action === "save-count") {
      hydratedCount.current = "";
      setMessage("Draft saved on this service.");
      setReloadTick((value) => value + 1);
      router.refresh();
      return payload;
    }
    setMessage("Saved.");
    setReloadTick((value) => value + 1);
    router.refresh();
    return payload;
  }

  function applyIntent(id: string) {
    setIntentId(id);
    const intent = intents.find((item) => item.id === id);
    if (!intent) return;
    const dollars = Number(intent.amount).toFixed(2);
    setAmount(dollars);
    const methodKey = intent.methodKey.toLowerCase().replace(/[\s_-]/g, "");
    setMethod(methodKey);
    setAllocations([{ fundKey: intent.fund || "tithe", amount: dollars }]);
    setDonorKind("member");
    const name = intent.member?.displayName || intent.member?.name || "";
    const [firstName, ...rest] = name.split(" ");
    setSelectedPerson({
      id: intent.userId,
      name,
      firstName: firstName || null,
      lastName: rest.join(" ") || null,
      email: intent.member?.email || null,
      phone: intent.member?.phone || null,
      avatarUrl: null,
    });
    setDonorName("");
    setDonorEmail("");
    setDonorPhone("");
  }

  async function addCountCategory() {
    const name = newCategory.trim();
    if (!name) return;
    const existing = findCatalogFund(name, catalog);
    if (existing) {
      setFundIndex(Math.max(0, catalog.findIndex((item) => item.key === existing.key)));
      setNewCategory("");
      setNoticeTone("ok");
      setMessage(`${existing.label} is already on this count.`);
      return;
    }
    if (sample) {
      const key = fundKeyFromLabel(name);
      if (!key) {
        setNoticeTone("error");
        setMessage("Use a category name with letters.");
        return;
      }
      const created: FinanceFundDefinition = { key, label: name, restricted: false, aliases: [key], system: false, active: true };
      const next = countableFunds([...catalog, created]);
      setAddedFunds((current) => [...current, created]);
      setFundIndex(Math.max(0, next.findIndex((item) => item.key === key)));
      setNewCategory("");
      setNoticeTone("ok");
      setMessage("Sample mode does not save.");
      return;
    }
    const payload = await post({ action: "add-count-fund", label: name });
    const created = payload?.fund as FinanceFundDefinition | undefined;
    if (!created?.key) return;
    const next = countableFunds([...catalog, created]);
    setAddedFunds((current) => current.some((item) => item.key === created.key) ? current : [...current, created]);
    setFundIndex(Math.max(0, next.findIndex((item) => item.key === created.key)));
    setNewCategory("");
    setReloadTick((value) => value + 1);
  }

  function chooseDonorKind(next: string) {
    setDonorKind(next);
    setSelectedPerson(null);
    setDonorName("");
    setDonorEmail("");
    setDonorPhone("");
  }

  useFinanceNavOffset();

  useEffect(() => {
    document.body.setAttribute("data-finance-workspace", "true");
    return () => document.body.removeAttribute("data-finance-workspace");
  }, []);

  useEffect(() => {
    if (typeof data.scope === "string" && data.scope) {
      setKnownScope(data.scope);
      setKnownAccess(data.canManageAccess === true);
    }
  }, [data]);

  useEffect(() => {
    setMore(initialMore);
  }, [section, initialMore]);

  useLayoutEffect(() => {
    const head = headRef.current;
    const scroll = scrollRef.current;
    if (!head || !scroll) return;
    const fix = () => {
      const overlap = Math.ceil(head.getBoundingClientRect().bottom - scroll.getBoundingClientRect().top);
      scroll.style.paddingTop = overlap > 0 ? `${overlap}px` : "";
    };
    fix();
    const observer = new ResizeObserver(fix);
    observer.observe(head);
    window.addEventListener("resize", fix);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fix);
    };
  }, [section, compactHead]);

  useEffect(() => {
    if (section !== "" || window.location.hash !== "#activity") return;
    document.getElementById("fin-activity")?.scrollIntoView({ block: "start" });
  }, [section, ready]);

  useEffect(() => {
    if (!initialIntent || appliedIntent.current === initialIntent) return;
    if (!intents.some((intent) => intent.id === initialIntent)) return;
    appliedIntent.current = initialIntent;
    applyIntent(initialIntent);
  }, [initialIntent, intents]);

  function submitCount(submit: boolean) {
    void post({
      action: submit ? "submit-count" : "save-count",
      serviceDate,
      serviceKey,
      discrepancyNotes: varianceNote,
      denominations: denoms,
      lines: lines.map((line) => ({ ...line, amount: (line.amountCents / 100).toFixed(2) })),
    });
  }

  const scope = sample ? "full" : knownScope || (FULL_SECTIONS.has(section) ? "full" : "");
  const canManageAccess = sample || knownAccess;
  const viewReconciliation = sample || (ready ? data.canReconcileView === true : canViewReconciliation);
  const previewReconciliation = sample || (ready ? data.canReconcilePreview === true : canPreviewReconciliation);
  const approveReconciliation = sample || (ready ? data.canReconcileApprove === true : canApproveReconciliation);
  const exportReconciliation = sample || (ready ? data.canReconcileExport === true : canExportReconciliation);
  const historyReconciliation = sample || (ready ? data.canReconcileHistory === true : canHistoryReconciliation);
  const signedApprover = sample ? "Sample reviewer" : String(data.approverName || approverName);
  const signedRole = sample ? "Senior Pastor" : String(data.approverRole || approverRole);

  return (
    <div className={`finance-shell${compactHead ? " is-compact" : ""}`}>
      <FinanceSide section={section} sample={sample} scope={scope} canManageAccess={canManageAccess} canViewReconciliation={viewReconciliation} />
      <div className="fin-column">
      <FinanceDock section={section} sample={sample} scope={scope} canManageAccess={canManageAccess} canViewReconciliation={viewReconciliation} more={more} onMore={() => setMore((open) => !open)} />
      {pdfDoc ? <FinancePdfViewer title={pdfDoc.title} url={pdfDoc.url} filename={pdfDoc.filename} backLabel={pdfDoc.backLabel} onClose={() => setPdfDoc(null)} /> : null}
      {message ? (
        <p className={`fin-toast${noticeTone === "ok" ? " ok" : ""}`} role="status">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage(null)}>Dismiss</button>
        </p>
      ) : null}
      {section === "" ? null : (
        <div className="fin-record-head" ref={headRef}>
          {section === "record" && !savedGift && step > 0 ? (
            <FinanceNavHeader label="Previous step" onBack={() => setStep(step - 1)} />
          ) : navOverride ? (
            <FinanceNavHeader label={navOverride.label} onBack={navOverride.onBack} />
          ) : section === "donors" && donorFocus ? (
            <FinanceNavHeader label="Donors" onBack={() => setDonorFocus("")} />
          ) : (
            <FinanceNavHeader {...financeParent(section, { sample, from: safeFinanceFrom(initialFrom), memberId: section === "donors" ? donorFocus : "" })} />
          )}
          <header className="fin-page-title">
            <h1>{navOverride?.title || titleFor(section)}</h1>
            <p>{navOverride?.subtitle || subtitleFor(section)}</p>
          </header>
        </div>
      )}
      <div className="fin-scroll" ref={scrollRef} onScroll={(event) => setCompactHead(event.currentTarget.scrollTop > 12)}>
      {section === "" ? (
        <Home
          sample={sample}
          more={more}
          onMore={() => setMore((open) => !open)}
          pending={sample ? Number(data.pending ?? 0) : ready ? Number(data.pending ?? 0) : 0}
          recent={sample ? ((data.recent as GiftRow[] | undefined) ?? []) : ready ? ((data.recent as GiftRow[] | undefined) ?? []) : []}
          grossCents={sample ? Number((data.report as ReportShape | undefined)?.grossCents ?? 0) : ready ? Number(data.weekGrossCents ?? 0) : 0}
          weekLabel={sample ? "Nov 30–Dec 6, 2026" : ready ? String(data.weekLabel ?? "") : "Loading this week"}
          ready={sample || ready}
          scope={scope}
          canManageAccess={canManageAccess}
          canViewReconciliation={viewReconciliation}
          reviews={Array.isArray(data.anedotReviews) ? (data.anedotReviews as AnedotReviewRow[]) : []}
          canClassify={!sample && data.canReconcileApprove === true}
          onClassify={(donationId, fund) => void post({ action: "classify-anedot-review", donationId, fund })}
        />
      ) : null}

      {section === "record" && savedGift ? (
        <div className="fin-page">
          <section className="fin-panel">
            <h2>Gift recorded</h2>
            <p>{savedGift.donorName} · {formatCents(savedGift.amountCents)}</p>
            <p className="fin-meta">{providerLabel(savedGift.method)} · {formatFinanceDay(savedGift.givenOn)}</p>
            <div className="fin-alloc-list">
              {(savedGift.allocations?.length ? savedGift.allocations : [{ fundKey: savedGift.fundKey, amountCents: savedGift.amountCents }]).map((line) => (
                <p key={`${line.fundKey}-${line.amountCents}`}>{fundLabel(line.fundKey, catalog)} <strong>{formatCents(line.amountCents)}</strong></p>
              ))}
            </div>
            <div className="fin-success-actions">
              <button className="fin-primary" type="button" onClick={startAnotherGift}>Record another gift</button>
              <Link className="fin-secondary" href={hrefFor("", sample)}>Return to Finance Dashboard</Link>
              <button className="fin-secondary" type="button" onClick={() => setShowGiftDetails((open) => !open)}>{showGiftDetails ? "Hide contribution details" : "View contribution details"}</button>
            </div>
            {showGiftDetails ? (
              <div>
                <p className="fin-meta">Donor: {savedGift.donorName}</p>
                <p className="fin-meta">Email: {savedGift.donorEmail || "Email unavailable"}</p>
                <p className="fin-meta">Phone: {savedGift.donorPhone || "Phone unavailable"}</p>
                <p className="fin-meta">Member ID: {savedGift.userId || "Not a member gift"}</p>
                <p className="fin-meta">Status: {savedGift.status}</p>
                <p className="fin-meta">Record: {savedGift.id}</p>
                {(savedGift.acknowledgments ?? []).map((row) => (
                  <p className="fin-meta" key={row.id}>Acknowledgment: {row.channel} · {row.status}</p>
                ))}
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {section === "record" && !savedGift ? (
        <form className="fin-page" onSubmit={(event) => {
          event.preventDefault();
          if (step < 2) {
            setStep(step + 1);
            return;
          }
          void post({
            action: "record",
            idempotencyKey: entryKey,
            donorKind,
            userId: donorKind === "member" ? selectedPerson?.id ?? "" : null,
            donorName: donorKind === "member" ? selectedPerson?.name ?? "" : donorName,
            donorEmail: donorKind === "anonymous" ? "" : donorKind === "member" ? selectedPerson?.email ?? "" : donorEmail,
            donorPhone: donorKind === "anonymous" ? "" : donorKind === "member" ? selectedPerson?.phone ?? "" : donorPhone,
            amount,
            method,
            reference,
            givenOn,
            verificationStatus: verification,
            acknowledgmentPreference: ack,
            notes,
            confirmSplit: allocationLines.length > 1,
            confirmDuplicate,
            serviceCountId: serviceCountId || null,
            offPlatformIntentId: intentId || null,
            applyToCovenant: Boolean(applyCovenant && covenantPreview),
            covenantPeriodKey: covenantMonth,
            covenantReason,
            allocations: allocationLines.map((line) => ({ fundKey: line.fundKey, amount: (Math.max(line.amountCents, 0) / 100).toFixed(2) })),
          });
        }}>
          <p className="fin-meta">Step {step + 1} of 3</p>
          {step === 0 ? (
            <>
              <label>Who gave
                <select value={donorKind} onChange={(event) => chooseDonorKind(event.target.value)}>
                  <option value="member">Existing church member</option>
                  <option value="non_app">Guest or external donor</option>
                  <option value="anonymous">Anonymous donor</option>
                </select>
              </label>
              {donorKind === "member" ? (
                <FinanceMemberSearch sample={sample} selected={selectedPerson} onSelect={setSelectedPerson} onClear={() => setSelectedPerson(null)} />
              ) : null}
              {donorKind === "non_app" ? (
                <FinanceGuestFields
                  sample={sample}
                  name={donorName}
                  email={donorEmail}
                  phone={donorPhone}
                  onName={setDonorName}
                  onEmail={setDonorEmail}
                  onPhone={setDonorPhone}
                  onUseMember={(member) => { chooseDonorKind("member"); setSelectedPerson(member); }}
                />
              ) : null}
              {donorKind === "anonymous" ? <p className="fin-meta">No name, email, or phone is stored for an anonymous gift.</p> : null}
            </>
          ) : null}
          {step === 1 ? (
            <>
              <label>Total Payment Received
                <input inputMode="decimal" value={amount} onChange={(event) => {
                  const value = event.target.value;
                  setAmount(value);
                  setAllocations((current) => (current.length === 1 ? [{ ...current[0], amount: value }] : current));
                }} aria-label="Total Payment Received" />
              </label>
              <p className="fin-amount" style={{ color: "var(--fin-ink)", marginTop: 18 }}>{formatCents(paymentCents ?? 0)}</p>
              {allocations.map((row, index) => (
                <div className="fin-alloc" key={`${row.fundKey}-${index}`}>
                  <label>Fund
                    <select value={row.fundKey} onChange={(event) => {
                      const fundKey = event.target.value;
                      setAllocations((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, fundKey } : item)));
                    }}>
                      {catalog.map((item) => (
                        <option key={item.key} value={item.key} disabled={allocations.some((other, otherIndex) => otherIndex !== index && other.fundKey === item.key)}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  {allocations.length === 1 ? <p className="fin-meta">The full payment goes to this fund.</p> : (
                    <label>Amount for this fund
                      <input inputMode="decimal" value={row.amount} aria-label={`Amount for ${fundLabel(row.fundKey, catalog)}`} onChange={(event) => {
                        const value = event.target.value;
                        setAllocations((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, amount: value } : item)));
                      }} />
                    </label>
                  )}
                  {allocations.length > 1 ? (
                    <button type="button" className="fin-alloc-remove" onClick={() => {
                      setAllocations((current) => {
                        const next = current.filter((_, itemIndex) => itemIndex !== index);
                        return next.length === 1 ? [{ ...next[0], amount }] : next;
                      });
                    }}>Remove {fundLabel(row.fundKey, catalog)}</button>
                  ) : null}
                </div>
              ))}
              <button type="button" className="fin-secondary fin-add-fund" disabled={paymentCents == null || catalog.every((item) => allocations.some((row) => row.fundKey === item.key))} onClick={() => {
                const used = new Set(allocations.map((row) => row.fundKey));
                const nextFund = catalog.find((item) => !used.has(item.key));
                if (!nextFund || paymentCents == null) return;
                const remaining = paymentCents - allocatedCents;
                setAllocations((current) => [...current, { fundKey: nextFund.key, amount: (Math.max(remaining, 0) / 100).toFixed(2) }]);
              }}>+ Add Another Fund</button>
              <div className="fin-alloc-summary">
                <p>Total received <strong>{formatCents(paymentCents ?? 0)}</strong></p>
                <p>Total allocated <strong>{formatCents(allocatedCents)}</strong></p>
                <p>Remaining <strong>{formatCents(remainingCents)}</strong></p>
              </div>
              {allocationMessage ? <p className="fin-status" role="status">{allocationMessage}</p> : null}
            </>
          ) : null}
          {step === 2 ? (
            <>
              <section className="fin-panel">
                <h2>This payment</h2>
                <p>{formatCents(paymentCents ?? 0)} · {METHOD_LABELS[method] ?? method}</p>
                {allocationLines.map((line) => (
                  <p key={line.fundKey} className="fin-meta">{fundLabel(line.fundKey, catalog)} · {formatCents(line.amountCents)}</p>
                ))}
              </section>
              <label>Date received<input type="date" value={givenOn} onChange={(event) => setGivenOn(event.target.value)} /></label>
              <label>Payment method
                <select value={method} onChange={(event) => setMethod(event.target.value)}>{METHODS.map((item) => <option key={item} value={item}>{METHOD_LABELS[item]}</option>)}</select>
              </label>
              <label>Reference<input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Check number or Zelle name" /></label>
              <label>Verification
                <select value={verification} onChange={(event) => setVerification(event.target.value)}><option value="pending">Pending review</option><option value="verified">Verified</option></select>
              </label>
              <label>Thank-you
                <select value={ack} onChange={(event) => setAck(event.target.value)}><option value="auto">One suitable channel</option><option value="in_app">In the app</option><option value="email">Email</option><option value="sms">Text, if allowed</option><option value="none">None</option></select>
              </label>
              <label>Count this gift with
                <select value={serviceCountId} onChange={(event) => setServiceCountId(event.target.value)}>
                  <option value="">Not part of a service count</option>
                  {counts.map((count) => <option key={count.id} value={count.id}>{formatFinanceDay(count.serviceDate)} · {SERVICE_LABELS[count.serviceKey] ?? count.serviceKey} · {count.status}</option>)}
                </select>
              </label>
              <label>Reported Zelle or Cash App
                <select value={intentId} onChange={(event) => applyIntent(event.target.value)}>
                  <option value="">None</option>
                  {intents.map((intent) => <option key={intent.id} value={intent.id}>{intent.member?.name || "Member"} · {METHOD_LABELS[intent.methodKey] ?? intent.methodKey} · ${Number(intent.amount).toFixed(2)}</option>)}
                </select>
              </label>
              {covenantPreview ? (
                <>
                  <label className="fin-check"><input type="checkbox" checked={applyCovenant} onChange={(event) => setApplyCovenant(event.target.checked)} /> Apply this tithe or Covenant Seed gift toward Covenant Partnership</label>
                  {applyCovenant ? (
                    <>
                      <p className="fin-meta">{covenantPreview.name}. Monthly commitment {formatCents(covenantPreview.commitmentCents)}. Contributed {formatCents(covenantPreview.receivedCents)}. Remaining {formatCents(covenantPreview.remainingCents)}. {covenantPreview.label || "Awaiting contribution"}.</p>
                      <p className="fin-meta">Only the tithe or existing Covenant Seed portion of a split gift counts. Offerings and Building Fund stay in their own funds. The stored fund is not rewritten.</p>
                      <label>Commitment month<input type="month" value={covenantMonth} onChange={(event) => setCovenantMonth(event.target.value)} /></label>
                      <label>Reason, required for a past month<textarea value={covenantReason} onChange={(event) => setCovenantReason(event.target.value)} rows={2} /></label>
                    </>
                  ) : null}
                </>
              ) : null}
              <label className="fin-check"><input type="checkbox" checked={confirmDuplicate} onChange={(event) => setConfirmDuplicate(event.target.checked)} /> This reference is a separate gift</label>
              <label>Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} /></label>
            </>
          ) : null}
          <button className="fin-primary" type="submit" disabled={step > 0 && !allocationReady}>{step < 2 ? "Continue" : "Save gift"}</button>
        </form>
      ) : null}

      {section === "count" ? (
        <div className="fin-page">
          <label>Service date<input type="date" value={serviceDate} onChange={(event) => setServiceDate(event.target.value)} /></label>
          <label>Service
            <select value={serviceKey} onChange={(event) => setServiceKey(event.target.value)}>
              {Object.entries(SERVICE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <p className="fin-meta">Building Fund is included on every count.</p>
          <label>Offering category
            <select value={fund.key} onChange={(event) => setFundIndex(Math.max(0, catalog.findIndex((item) => item.key === event.target.value)))}>
              {catalog.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </label>
          <div className="fin-panel">
            <div className="fin-panel-head">
              <button type="button" className="fin-link" onClick={() => setFundIndex((index) => (index + catalog.length - 1) % catalog.length)}>Previous</button>
              <h2>{fund.label}</h2>
              <button type="button" className="fin-link" onClick={() => setFundIndex((index) => (index + 1) % catalog.length)}>Next</button>
            </div>
            {COUNT_METHODS.map((method) => (
              <label key={method}>{METHOD_LABELS[method]}
                <input inputMode="decimal" value={cells[`${fund.key}:${method}`] ?? ""} onChange={(event) => setCells((current) => ({ ...current, [`${fund.key}:${method}`]: event.target.value }))} />
              </label>
            ))}
            <div className="fin-sticky"><span>{fund.label}</span><strong>{formatCents(sumCents(COUNT_METHODS.map((item) => centsFromInput(cells[`${fund.key}:${item}`] ?? "") ?? 0)))}</strong></div>
          </div>
          <label>Add a category for this service
            <input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="Youth outreach" />
          </label>
          <button type="button" className="fin-secondary" onClick={() => void addCountCategory()}>Add category</button>
          <div className="fin-sticky"><span>Count total</span><strong>{formatCents(countTotal)}</strong></div>
          <button type="button" className="fin-secondary" onClick={() => setShowBills((open) => !open)}>{showBills ? "Hide bills and coins" : "Count bills and coins"}</button>
          {showBills ? (
            <div className="fin-panel">
              {CASH_DENOMINATIONS.map((cents) => (
                <label key={cents}>{formatCents(cents)}
                  <input inputMode="numeric" value={denoms[String(cents)] ?? ""} onChange={(event) => setDenoms((current) => ({ ...current, [String(cents)]: Number(event.target.value || 0) }))} />
                </label>
              ))}
              <p className="fin-meta">Bills and coins {formatCents(denominationTotal(denoms))}</p>
            </div>
          ) : null}
          {cashCheck.used && !cashCheck.ok ? (
            <p className="fin-status">Cash lines are {formatCents(cashCheck.cashCents)}. Bills and coins total {formatCents(cashCheck.denominationCents)}. Add a variance note before submit.</p>
          ) : null}
          <label>Variance note<textarea value={varianceNote} onChange={(event) => setVarianceNote(event.target.value)} rows={2} /></label>
          <div className="fin-actions-row">
            <button type="button" className="fin-secondary" onClick={() => submitCount(false)}>Save draft</button>
            <button type="button" className="fin-primary" onClick={() => submitCount(true)} disabled={cashCheck.used && !cashCheck.ok}>Submit count</button>
          </div>
        </div>
      ) : null}

      {sectionError && section !== "" && section !== "sheets" ? (
        <div className="fin-page">
          <p className="fin-status" role="alert">{sectionError}</p>
          <button className="fin-secondary" type="button" onClick={() => setReloadTick((value) => value + 1)}>Try again</button>
        </div>
      ) : null}
      {section === "sheets" ? <SheetList sample={sample} data={data} loading={sectionLoading} error={sectionError} canApprove={sample || data.canApprove === true} onRetry={() => setReloadTick((value) => value + 1)} onApprove={(countId) => void post({ action: "approve-count", countId })} onReopen={(countId) => void post({ action: "reopen-count", countId, reason: "Correction after review" })} onOpenPdf={setPdfDoc} /> : null}
      {section === "pending" ? <PendingList data={data} sample={sample} loading={sectionLoading} onNav={rememberNav} onVerify={(contributionId) => void post({ action: "verify", contributionId })} /> : null}
      {section === "activity" ? <ActivityList sample={sample} data={data} loading={sectionLoading} onOpenPdf={setPdfDoc} /> : null}
      {section === "giving-reconciliation" && viewReconciliation ? <GivingEmailReconciliation sample={sample} availability={data.givingEmailAvailability as GivingEmailAvailability | undefined} statusError={sectionError} /> : null}
      {section === "payouts" ? (
        sample || canViewReconciliation ? (
          <PayoutBankPanel sample={sample} canPreview={sample || canPreviewReconciliation} canApprove={sample || canApproveReconciliation} canExport={sample || canExportReconciliation} />
        ) : (
          <p className="fin-page fin-meta">Payout and bank reconciliation is not available for this account.</p>
        )
      ) : null}
      {section === "reconciliation" || section === "reconcile" ? (
        viewReconciliation ? (
          <ProcessorReconciliation
            sample={sample}
            canPreview={previewReconciliation}
            canApprove={approveReconciliation}
            canExport={exportReconciliation}
            canHistory={historyReconciliation}
            approverName={signedApprover}
            approverRole={signedRole}
            notices={(data.reconciliationNotices as { id: string; summary: string; href?: string }[] | undefined) ?? []}
            history={(data.approvalHistory as { id: string; actorName: string; summary: string; createdAt: string; after?: Record<string, unknown> }[] | undefined) ?? []}
            status={data.processorStatus as { onlineGifts: number; stripeGifts: number; anedotGifts: number; verifiedSettlements: number; outstanding: number } | undefined}
            queue={data.automaticQueue as { counts: Record<string, number>; recent: { id: string; givingRecordId?: string; source: string; status: string; label: string; reason: string | null; updatedAt: string }[]; health?: { enabled: boolean; lastSuccessfulRun: string | null; nextScheduledRun: string; pendingJobs: number; failedJobs: number; reviewJobs: number; automaticallyReconciled: number; manuallyReconciled: number } } | undefined}
            testTransactions={(data.testTransactions as { givingRecordId: string; donorName: string; givenOn: string; amountCents: number; fund: string; reason: string; status: "identified" | "excluded"; approverName: string | null; approvedAt: string | null }[] | undefined) ?? []}
            weeklySummary={(data.reconciliationSummary as { latest?: { start: string; end: string; onlineContributions: number; automaticallyReconciled: number; manuallyReconciled: number; pending: number; exceptions: number; grossContributions: string; actualProcessorFees: string; donorFeeCoverage: string; churchAbsorbedFees: string; excessDonorFeeCoverage: string; refunds: string; netProcessorProceeds: string; matchedPayouts: string; bankDeposits: string; sentAt: string } | null; label?: string } | undefined)?.latest ?? null}
            summaryLabel={(data.reconciliationSummary as { label?: string } | undefined)?.label}
          />
        ) : ready ? (
          <p className="fin-page fin-meta">Processor reconciliation is not available for this account.</p>
        ) : (
          <p className="fin-page fin-meta">Loading processor reconciliation</p>
        )
      ) : null}
      {section === "service-counts/reconciliation" ? <Reconcile data={data} sample={sample} loading={sectionLoading} onOpenPdf={setPdfDoc} /> : null}
      {section === "donors" ? <DonorList sample={sample} data={data} loading={sectionLoading} initialMemberId={donorFocus} onFocus={setDonorFocus} /> : null}
      {section === "thanks" ? <Thanks data={data} loading={sectionLoading} onResend={(contributionId) => void post({ action: "resend", contributionId })} /> : null}
      {section === "reports" ? <ReportView data={data} sample={sample} canViewReconciliation={viewReconciliation} report={report} onOpenPdf={setPdfDoc} /> : null}
      {section === "statements" ? <StatementForm sample={sample} onNav={rememberNav} onDraft={post} onOpenPdf={setPdfDoc} /> : null}
      {section === "categories" ? <CategoryList sample={sample} data={data} onSave={post} /> : null}
      {section === "covenant" ? <CovenantPartners sample={sample} initialTab={initialTab} initialStep={initialStep} onNav={rememberNav} onOpenPdf={setPdfDoc} /> : null}

      {section === "settings" ? <Settings sample={sample} canManageAccess={sample || data.canManageAccess === true} canManageFunds={sample || data.canManageFunds === true} churchLegal={data.churchLegal as { ein?: string; canEdit?: boolean; letterhead?: string } | undefined} schedule={data.reconciliationSummary as { weekday?: number; hour?: number; label?: string } | undefined} onSave={post} /> : null}
      {section === "access" ? (
        <FinanceTeamAccess
          sample={sample}
          members={(data.members as FinanceAccessMember[] | undefined) ?? []}
          events={(data.events as { id: string; actorName: string; summary: string; createdAt: string }[] | undefined) ?? []}
          canAppointAccessAdmin={sample || data.canAppointAccessAdmin === true}
          onSave={post}
        />
      ) : null}
      </div>
      </div>
    </div>
  );
}

function managementItems(scope: string, canManageAccess: boolean, canViewReconciliation: boolean) {
  const limited = scope === "counts" || scope === "access" || scope === "reconcile";
  const shared = MORE.filter(([key]) => key !== "sheets");
  return [
    ...(canManageAccess ? [["access", "Finance Team Access"] as const] : []),
    ...(canViewReconciliation ? [["giving-reconciliation", "Giving Reconciliation"] as const] : []),
    ...(limited ? [] : [
      ["sheets", "Weekly sheets"] as const,
      ...(canViewReconciliation ? [["reconciliation", "Processor Reconciliation"] as const, ["payouts", "Payouts and bank"] as const] : []),
      ["service-counts/reconciliation", "Service Count Reconciliation"] as const,
      ...shared,
    ]),
    ...(limited && canViewReconciliation ? [["reconciliation", "Processor Reconciliation"] as const, ["payouts", "Payouts and bank"] as const] : []),
  ];
}

function FinanceSide({ section, sample, scope, canManageAccess, canViewReconciliation }: { section: string; sample: boolean; scope: string; canManageAccess: boolean; canViewReconciliation: boolean }) {
  const full = scope === "full" || (scope === "" && !canViewReconciliation);
  const links: Array<[string, string]> = [
    ...(full ? [["", "Overview"], ["activity", "Activity"], ["reports", "Reports"], ["sheets", "Service Counts"], ["covenant", "Covenant Partners"]] as Array<[string, string]> : []),
    ...(scope === "counts" ? [["sheets", "Service Counts"] as [string, string]] : []),
    ...(canViewReconciliation ? [["reconciliation", "Reconciliation"] as [string, string], ["payouts", "Payouts and bank"] as [string, string], ["giving-reconciliation", "Giving Reconciliation"] as [string, string]] : []),
    ...(full ? [["settings", "Finance Settings"] as [string, string]] : []),
    ...(canManageAccess ? [["access", "Finance Team Access"] as [string, string]] : []),
  ];
  return (
    <nav className="fin-side" aria-label="Finance">
      <p className="fin-side-label">Finance</p>
      {links.map(([key, label]) => (
        <Link key={key || "overview"} href={financeHref(key, sample)} aria-current={section === key ? "page" : undefined}>{label}</Link>
      ))}
      <Link className="fin-side-return" href="/">Return to Church App</Link>
    </nav>
  );
}

function FinanceDock({ section, sample, scope, canManageAccess, canViewReconciliation, more, onMore }: { section: string; sample: boolean; scope: string; canManageAccess: boolean; canViewReconciliation: boolean; more: boolean; onMore: () => void }) {
  const router = useRouter();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [section]);

  const full = scope === "full";
  const countsOnly = scope === "counts";
  const accessOnly = scope === "access";
  const items = managementItems(scope, canManageAccess, canViewReconciliation);
  const motion = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth") as ScrollBehavior;

  function closeIfOpen() {
    if (more) onMore();
  }

  function openOverview(event: { preventDefault(): void }) {
    closeIfOpen();
    if (section !== "") return;
    event.preventDefault();
    window.history.replaceState(null, "", hrefFor("", sample));
    setHash("");
    window.scrollTo({ top: 0, behavior: motion() });
  }

  function openActivity(event: { preventDefault(): void }) {
    event.preventDefault();
    closeIfOpen();
    router.push(hrefFor("activity", sample));
  }

  const overviewCurrent = section === "" && hash !== "#activity" && !more;
  const activityCurrent = section === "activity";
  const reportsCurrent = section === "reports" || section === "statements";
  const moreCurrent = (more && section === "" && hash !== "#activity") || items.some(([key]) => key === section);

  return (
    <nav className="fin-dock" aria-label="Finance">
      {more ? <button type="button" className="fin-dock-backdrop" aria-label="Close finance menu" onClick={onMore} /> : null}
      {more ? (
        <div className="fin-dock-sheet" id="fin-manage">
          <Link className="fin-manage-link" href="/" onClick={closeIfOpen}>
            <span className="fin-row-icon"><Icon name="church" /></span>
            <span>Return to Church App</span>
          </Link>
          {items.map(([key, label]) => (
            <Link key={key} className="fin-manage-link" href={hrefFor(key, sample)} onClick={closeIfOpen}>
              <span className="fin-row-icon"><Icon name={key} /></span>
              <span>{label}</span>
            </Link>
          ))}
        </div>
      ) : null}
      <div className="fin-dock-tabs">
        <Link className="fin-dock-tab" href={hrefFor("", sample)} aria-current={overviewCurrent ? "page" : undefined} onClick={openOverview}>
          <Icon name="overview" />
          <span>Overview</span>
        </Link>
        {full ? (
          <a className="fin-dock-tab" href={hrefFor("activity", sample)} aria-current={activityCurrent ? "page" : undefined} onClick={openActivity}>
            <Icon name="activity" />
            <span>Activity</span>
          </a>
        ) : null}
        {countsOnly ? (
          <Link className="fin-dock-tab" href={hrefFor("sheets", sample)} aria-current={section === "sheets" ? "page" : undefined} onClick={closeIfOpen}>
            <Icon name="sheets" />
            <span>Activity</span>
          </Link>
        ) : null}
        {countsOnly ? (
          <Link className="fin-dock-tab" href={hrefFor("count", sample)} aria-current={section === "count" ? "page" : undefined} onClick={closeIfOpen}>
            <Icon name="count" />
            <span>Count</span>
          </Link>
        ) : null}
        {accessOnly ? (
          <Link className="fin-dock-tab" href={hrefFor("access", sample)} aria-current={section === "access" ? "page" : undefined} onClick={closeIfOpen}>
            <Icon name="access" />
            <span>Team</span>
          </Link>
        ) : null}
        {full ? (
          <Link className="fin-dock-tab" href={hrefFor("reports", sample)} aria-current={reportsCurrent ? "page" : undefined} onClick={closeIfOpen}>
            <Icon name="reports" />
            <span>Reports</span>
          </Link>
        ) : null}
        <button type="button" className="fin-dock-tab" aria-expanded={more} aria-current={moreCurrent ? "page" : undefined} onClick={onMore}>
          <Icon name="more" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}

type AnedotReviewRow = {
  id: string;
  reason: string;
  status: string;
  donorName?: string | null;
  intentFund?: string | null;
  providerFund?: string | null;
  intentAmount?: number | null;
  grossAmount?: number | null;
  netAmount?: number | null;
  feeAmount?: number | null;
  anedotDonationId?: string;
  settlementAt?: string | null;
};

function moneyLabel(value?: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? `$${value.toFixed(2)}` : "—";
}

function settlementLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

function Home({ sample, more, onMore, pending, recent, grossCents, weekLabel, ready, scope, canManageAccess, canViewReconciliation, reviews, canClassify, onClassify }: { sample: boolean; more: boolean; onMore: () => void; pending: number; recent: GiftRow[]; grossCents: number; weekLabel: string; ready: boolean; scope: string; canManageAccess: boolean; canViewReconciliation: boolean; reviews: AnedotReviewRow[]; canClassify: boolean; onClassify: (donationId: string, fund: "offering" | "tithe") => void }) {
  const countsOnly = scope === "counts";
  const accessOnly = scope === "access";
  const primary = countsOnly
    ? [["count", "Sunday count"], ["sheets", "Service counts"]] as const
    : accessOnly
      ? [] as const
      : PRIMARY;
  const moreItems = managementItems(scope, canManageAccess, canViewReconciliation);
  const showDonors = !countsOnly && !accessOnly && (sample || scope === "full");
  const donors = uniqueRecentDonors(recent).slice(0, 8);
  const donorNames = donors.map((donor) => donor.donorName);
  return (
    <div className="fin-home">
      <section className="fin-hero">
        <Link className="fin-app-return" href="/">
          <span className="fin-nav-arrow" aria-hidden="true">←</span>
          Church App
        </Link>
        <div className="fin-hero-top">
          <p className="fin-kicker">Shanah City</p>
          <span className="fin-chip">{accessOnly ? "Access" : countsOnly ? "Counts" : "This week"}</span>
        </div>
        {countsOnly || accessOnly ? (
          <p className="fin-sub">{accessOnly ? "Choose who can open Finance." : "Service counts for this church."}</p>
        ) : scope === "full" || sample ? (
          <>
            <p className="fin-amount">{ready ? formatCents(grossCents) : "—"}</p>
            <p className="fin-sub">{ready ? `${pending} waiting · ${weekLabel}` : weekLabel}</p>
          </>
        ) : (
          <p className="fin-sub">Loading finance</p>
        )}
        <div className="fin-actions">
          {accessOnly ? (
            <Link className="fin-action" href={hrefFor("access", sample)}>
              <span className="fin-orb"><Icon name="more" /></span>
              <span>Finance Team Access</span>
            </Link>
          ) : null}
          {primary.map(([key, label]) => (
            <Link key={key} className="fin-action" href={hrefFor(key, sample)}>
              <span className="fin-orb"><Icon name={key} /></span>
              <span>{label}</span>
            </Link>
          ))}
          {moreItems.length ? (
            <button type="button" className="fin-action" onClick={onMore} aria-expanded={more}>
              <span className="fin-orb"><Icon name="more" /></span>
              <span>More</span>
            </button>
          ) : null}
        </div>
      </section>
      {reviews.length ? (
        <section className="fin-panel" aria-label="Anedot payment review">
          <h2>Anedot payments</h2>
          {reviews.map((item) => (
            <div key={item.id}>
              <p>
                <strong>{anedotReviewLabel(item.reason)}</strong>
                <span className="fin-meta">
                  {item.donorName || "Donor not verified"} · checkout {item.intentFund || "none"} · Anedot recorded {item.providerFund || "unmapped"} · gift {moneyLabel(item.intentAmount)} · charged {moneyLabel(item.grossAmount)} · fee {moneyLabel(item.feeAmount)} · net {moneyLabel(item.netAmount)}
                  {item.anedotDonationId ? ` · ${item.anedotDonationId}` : ""}
                </span>
              </p>
              {item.settlementAt ? <p className="fin-meta">Settlement {settlementLabel(item.settlementAt)} is stored. It attaches when this gift is posted.</p> : null}
              {canClassify && item.status === "open" && item.anedotDonationId ? (
                <div className="fin-actions-row">
                  <button type="button" className="fin-primary" onClick={() => onClassify(item.anedotDonationId!, "offering")}>Post as offering</button>
                  <button type="button" className="fin-secondary" onClick={() => onClassify(item.anedotDonationId!, "tithe")}>Post as tithe</button>
                </div>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}
      {showDonors ? (
        <div id="fin-activity">
          <section className="fin-panel">
            <div className="fin-panel-head"><h2>Recent donors</h2><Link className="fin-link" href={hrefFor("donors", sample)}>See all</Link></div>
            <div className="fin-people">
              {donors.map((row) => (
                <Link key={row.userId || row.donorKey || row.id} className="fin-person" href={row.userId ? hrefFor("donors", sample, { member: row.userId }) : hrefFor("donors", sample)}>
                  <DonorAvatar userId={row.userId} name={row.donorName} />
                  {recentDonorLabel(row.donorName, donorNames)}
                </Link>
              ))}
            </div>
          </section>
          <section className="fin-panel">
            <div className="fin-panel-head"><h2>Recent gifts</h2><Link className="fin-link" href={hrefFor("activity", sample)}>See all</Link></div>
            {recent.length ? <GiftRows rows={recent} /> : <p className="fin-meta">{ready ? "No gifts recorded this week." : "Loading gifts."}</p>}
          </section>
        </div>
      ) : null}
    </div>
  );
}

function GiftRows({ rows }: { rows: GiftRow[] }) {
  const [openId, setOpenId] = useState("");
  return (
    <div className="fin-list">
      {rows.map((row, index) => {
        const funds = row.allocations ?? [];
        const split = funds.length > 1;
        return (
          <div className="fin-row fin-gift-row" key={row.id}>
            <span className={`fin-icon ${COLORS[index % COLORS.length]}`}><Icon name="gift" /></span>
            <span className="fin-row-copy">
              <p>{row.donorName}</p>
              {split ? (
                <button type="button" className="fin-link" onClick={() => setOpenId((current) => current === row.id ? "" : row.id)} aria-expanded={openId === row.id}>
                  {providerLabel(row.method)} · {openId === row.id ? "Hide funds" : `${funds.length} funds`}
                </button>
              ) : (
                <p className="fin-meta">{providerLabel(row.method)} · {fundLabel(funds[0]?.fundKey || row.fundKey || "offering")}{row.status === "reversed" ? " · Voided" : row.status === "pending" ? " · Pending" : ""}</p>
              )}
              {openId === row.id ? funds.map((line) => (
                <p className="fin-meta" key={`${row.id}-${line.fundKey}`}>{fundLabel(line.fundKey)} · {formatCents(line.amountCents)}</p>
              )) : null}
            </span>
            <span className="fin-amount-sm">{formatCents(row.amountCents)}</span>
          </div>
        );
      })}
    </div>
  );
}

function SheetList({ sample, data, loading, error, canApprove, onRetry, onApprove, onReopen, onOpenPdf }: { sample: boolean; data: Record<string, unknown>; loading: boolean; error: string | null; canApprove: boolean; onRetry: () => void; onApprove: (id: string) => void; onReopen: (id: string) => void; onOpenPdf: (pdf: PdfRequest) => void }) {
  const view = serviceCountView({ counts: data.counts, sheets: data.sheets, loading, error });
  return (
    <div className="fin-page">
      <Link className="fin-primary" href={hrefFor("count", sample, { from: "sheets" })}>New service count</Link>
      {view.kind === "loading" ? <p className="fin-meta">Loading service counts</p> : null}
      {error ? (
        <section className="fin-panel">
          <h2>Service counts could not be loaded</h2>
          <p>{error}</p>
          <button className="fin-secondary" type="button" onClick={onRetry}>Try again</button>
        </section>
      ) : null}
      {view.kind === "empty" ? (
        <section className="fin-panel">
          <h2>No Sunday counts yet</h2>
          <p>Start a count for this service. Building Fund is already included. Drafts and submitted counts stay in this list.</p>
        </section>
      ) : null}
      {view.counts.map((count) => (
        <article className="fin-panel" key={count.id}>
          <h2>{formatFinanceDay(count.serviceDate)}</h2>
          <p>{SERVICE_LABELS[count.serviceKey] ?? count.serviceKey}</p>
          <p className="fin-meta">{serviceCountStatusLabel(count.status)} · {count.countedByName || "Counter"}</p>
          <Link className="fin-secondary" href={hrefFor("count", sample, { from: "sheets", date: count.serviceDate })}>Open this count</Link>
          {sample ? null : <button type="button" className="fin-secondary" onClick={() => onOpenPdf({ title: `Offering count ${count.serviceDate}`, url: `/api/finance/team/export?format=pdf&doc=count&id=${encodeURIComponent(count.id)}`, filename: `shanah-count-${count.serviceDate}.pdf` })}>Count PDF</button>}
          {canApprove ? (
            <div className="fin-actions-row">
              <button type="button" className="fin-secondary" onClick={() => onReopen(count.id)}>Reopen</button>
              <button type="button" className="fin-primary" onClick={() => onApprove(count.id)}>Approve</button>
            </div>
          ) : null}
        </article>
      ))}
      {view.sheets.length ? (
        <section className="fin-panel">
          <h2>Earlier weekly sheets</h2>
          {view.sheets.map((sheet) => (
            <p key={sheet.id}>{formatFinanceDay(sheet.weekEnding)} · {serviceCountStatusLabel(sheet.status)}</p>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function PendingList({ data, sample, loading, onVerify, onNav }: { data: Record<string, unknown>; sample: boolean; loading: boolean; onVerify: (id: string) => void; onNav: (nav: NavOverride) => void }) {
  const contributions = (data.contributions as GiftRow[]) ?? [];
  const [selected, setSelected] = useState<GiftRow | null>(null);
  useEffect(() => {
    if (!selected) {
      onNav(null);
      return;
    }
    onNav({ label: "Pending review", onBack: () => setSelected(null) });
    return () => onNav(null);
  }, [selected, onNav]);
  if (selected) {
    return (
      <div className="fin-page">
        <section className="fin-panel">
          <h2>{selected.donorName}</h2>
          <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(selected.amountCents)}</p>
          <p className="fin-meta">{METHOD_LABELS[selected.method] ?? selected.method} · {fundLabel(selected.fundKey || "offering")}</p>
          <p className="fin-meta">Member ID: {selected.userId || "Not a member gift"}</p>
          <button type="button" className="fin-primary" onClick={() => onVerify(selected.id)}>Verify {selected.donorName}</button>
        </section>
      </div>
    );
  }
  const intents = (data.intents as { id: string; amount: number; methodKey: string }[]) ?? [];
  return (
    <div className="fin-page">
      <div className="fin-panel">
        {contributions.map((row) => (
          <button key={row.id} type="button" className="fin-row" onClick={() => setSelected(row)}>
            <span className="fin-row-copy"><strong>{row.donorName}</strong><br /><span className="fin-meta">{METHOD_LABELS[row.method] ?? row.method}</span></span>
            <span className="fin-amount-sm">{formatCents(row.amountCents)}</span>
          </button>
        ))}
        {!contributions.length ? <p className="fin-meta">{loading ? "Loading pending gifts" : "No gifts are waiting."}</p> : null}
      </div>
      {intents.map((intent) => (
        <Link key={intent.id} className="fin-secondary" href={hrefFor("record", sample, { from: "pending", intent: intent.id })}>Match {METHOD_LABELS[intent.methodKey] ?? intent.methodKey}</Link>
      ))}
      <section className="fin-panel">
        <h2>Reported Zelle and Cash App</h2>
        {intents.map((intent) => <p key={intent.id} className="fin-meta">{METHOD_LABELS[intent.methodKey] ?? intent.methodKey} · ${Number(intent.amount).toFixed(2)}</p>)}
      </section>
    </div>
  );
}

function Reconcile({ data, sample, loading, onOpenPdf }: { data: Record<string, unknown>; sample: boolean; loading: boolean; onOpenPdf: (pdf: PdfRequest) => void }) {
  const loaded = data.report as ReportShape | undefined;
  if (!sample && !loaded && loading) return <p className="fin-page fin-meta">Loading reconciliation</p>;
  const report = loaded ?? (sample
    ? { grossCents: 80000, namedCents: 50000, anonymousCents: 30000, statementNote: "Named gifts inside a count stay inside that count." }
    : { grossCents: 0, namedCents: 0, anonymousCents: 0, statementNote: "The count total appears after this sheet is saved." });
  return (
    <div className="fin-page">
      <h2>Service count</h2>
    <div className="fin-scores">
      <Score label="Count income" value={formatCents(report.grossCents ?? 0)} />
      <Score label="Named" value={formatCents(report.namedCents ?? 0)} />
      <Score label="Anonymous" value={formatCents(report.anonymousCents ?? 0)} />
      <p className="fin-panel">{report.statementNote}</p>
      {sample ? null : (
        <button type="button" className="fin-secondary" onClick={() => onOpenPdf({
          title: "Reconciliation report",
          url: `/api/finance/team/export?format=pdf&doc=reconciliation&period=custom&start=${encodeURIComponent(String(data.weekStart || ""))}&end=${encodeURIComponent(String(data.weekEnd || ""))}`,
          filename: "shanah-reconciliation.pdf",
        })}>Service count reconciliation PDF</button>
      )}
    </div>
    </div>
  );
}

const ACTIVITY_STATUS: Record<string, string> = { verified: "Completed", pending: "Pending", reversed: "Voided" };

function activityDateHeading(givenOn: string) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(givenOn);
  if (!parts) return givenOn;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12)));
}

function processorOf(method: string) {
  if (method === "stripe") return "stripe";
  if (method === "anedot") return "anedot";
  return "recorded";
}

function ActivityList({ sample, data, loading, onOpenPdf }: { sample: boolean; data: Record<string, unknown>; loading: boolean; onOpenPdf: (pdf: PdfRequest) => void }) {
  const rows = ((data.transactions as ActivityRow[] | undefined) ?? (sample ? sampleActivity() : []));
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState("");
  const [fund, setFund] = useState("");
  const [status, setStatus] = useState("");
  const [processor, setProcessor] = useState("");
  const [donor, setDonor] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draft, setDraft] = useState({ method: "", fund: "", status: "", processor: "", donor: "", start: "", end: "" });
  const [selectedId, setSelectedId] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("shanah-finance-activity") || "{}") as Record<string, string>;
      if (saved.query) setQuery(saved.query);
      if (saved.method) setMethod(saved.method);
      if (saved.fund) setFund(saved.fund);
      if (saved.status) setStatus(saved.status);
      if (saved.processor) setProcessor(saved.processor);
      if (saved.donor) setDonor(saved.donor);
      if (saved.start) setStart(saved.start);
      if (saved.end) setEnd(saved.end);
      if (saved.selectedId) setSelectedId(saved.selectedId);
      const y = Number(saved.scroll || 0);
      if (y) requestAnimationFrame(() => window.scrollTo(0, y));
    } catch {
      /* The list still works if storage is unavailable. */
    }
  }, []);
  useEffect(() => {
    const save = () => sessionStorage.setItem("shanah-finance-activity", JSON.stringify({ query, method, fund, status, processor, donor, start, end, selectedId, scroll: String(window.scrollY) }));
    save();
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [query, method, fund, status, processor, donor, start, end, selectedId]);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const filtered = rows.filter((row) => {
    const needle = query.trim().toLowerCase();
    const haystack = `${row.donorName} ${row.donorEmail ?? ""} ${row.reference ?? ""}`.toLowerCase();
    if (needle && !haystack.includes(needle)) return false;
    if (method && row.method !== method) return false;
    if (processor && processorOf(row.method) !== processor) return false;
    if (donor && row.donorName !== donor) return false;
    if (fund && !row.allocations.some((line) => line.fundKey === fund)) return false;
    if (status && row.status !== status) return false;
    if (start && row.givenOn < start) return false;
    if (end && row.givenOn > end) return false;
    return true;
  });
  const donors = [...new Set(rows.map((row) => row.donorName))].sort((a, b) => a.localeCompare(b));
  const activeFilters = [method, fund, status, processor, donor, start, end].filter(Boolean).length;
  const groups = [...filtered.reduce((map, row) => {
    const list = map.get(row.givenOn) ?? [];
    list.push(row);
    map.set(row.givenOn, list);
    return map;
  }, new Map<string, ActivityRow[]>())].sort(([a], [b]) => b.localeCompare(a));
  function openFilters() {
    setDraft({ method, fund, status, processor, donor, start, end });
    setFiltersOpen(true);
  }
  function applyFilters() {
    setMethod(draft.method);
    setFund(draft.fund);
    setStatus(draft.status);
    setProcessor(draft.processor);
    setDonor(draft.donor);
    setStart(draft.start);
    setEnd(draft.end);
    setFiltersOpen(false);
  }
  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen]);
  function clearFilters() {
    const empty = { method: "", fund: "", status: "", processor: "", donor: "", start: "", end: "" };
    setDraft(empty);
    setMethod("");
    setFund("");
    setStatus("");
    setProcessor("");
    setDonor("");
    setStart("");
    setEnd("");
  }
  if (selected) {
    const card = selected.method === "stripe" || selected.method === "anedot";
    const recorded = (cents: number | null | undefined) => !card ? "Not a card settlement" : cents == null ? "Not recorded" : formatCents(cents);
    const churchPaid = recorded(selected.churchAbsorbedFeeCents);
    const bankSettlement = selected.method !== "stripe" && selected.method !== "anedot" ? "Not a card settlement" : "Not recorded";
    const payout = selected.payoutStatus === "voided"
      ? "Voided"
      : selected.payoutStatus === "stripe_balance_pending"
        ? "Pending in Stripe"
        : selected.payoutStatus === "stripe_balance_available"
          ? "Became available in Stripe. Bank deposit is not confirmed."
          : selected.payoutStatus === "provider_settled"
            ? "Payout sent by the processor. Bank deposit is not confirmed."
            : "Not recorded";
    return (
      <div className="fin-page">
        <button type="button" className="fin-secondary" onClick={() => setSelectedId("")}>All activity</button>
        <section className="fin-panel fin-receipt">
          <p className="fin-receipt-provider">{providerLabel(selected.method, selected.paymentSource)}</p>
          <h2>{selected.donorName}</h2>
          <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(selected.amountCents)}</p>
          <p className="fin-meta">Contribution · {ACTIVITY_STATUS[selected.status] ?? selected.status}</p>
          <p className="fin-meta">{formatFinanceTimestamp(selected.occurredAt || `${selected.givenOn}T12:00:00Z`)}</p>
          <div className="fin-alloc-list">
            {selected.allocations.map((line) => (
              <p key={`${selected.id}-${line.fundKey}`}>{fundLabel(line.fundKey)} <strong>{formatCents(line.amountCents)}</strong></p>
            ))}
            <p>Original contribution <strong>{formatCents(selected.amountCents)}</strong></p>
            <p>Giving credit <strong>{formatCents(selected.netCents)}</strong></p>
            <p>Additional donor-paid amounts <strong>{recorded(selected.additionalDonorPaidCents)}</strong></p>
            <p>Actual processor fees <strong>{recorded(selected.processorFeeCents)}</strong></p>
            <p>Donor fee coverage applied <strong>{recorded(selected.donorFeeAppliedCents)}</strong></p>
            <p>Church-absorbed fees <strong>{churchPaid}</strong></p>
            <p>Excess donor fee coverage <strong>{recorded(selected.excessDonorFeeCoverageCents)}</strong></p>
            <p>Refunds <strong>{formatCents(selected.refundCents)}</strong></p>
            <p>Adjustments <strong>{recorded(selected.adjustmentCents)}</strong></p>
            <p>Total charged <strong>{card && selected.processorFeeCents == null && selected.netProceedsCents == null ? "Not recorded" : formatCents(selected.chargedCents)}</strong></p>
            <p>Net processor proceeds <strong>{recorded(selected.netProceedsCents)}</strong></p>
            <p>Processor payout <strong>{payout}</strong></p>
            <p>Confirmed bank deposit <strong>{bankSettlement}</strong></p>
          </div>
          {selected.reference ? (
            <p className="fin-receipt-ref">
              <span>Reference {shortReference(selected.reference)}</span>
              <button type="button" className="fin-link" onClick={() => void navigator.clipboard?.writeText(selected.reference || "")}>Copy reference</button>
            </p>
          ) : null}
          <button type="button" className="fin-secondary" onClick={() => onOpenPdf({
            title: `Receipt for ${selected.donorName}`,
            url: `/api/finance/team/export?format=pdf&doc=receipt&id=${encodeURIComponent(selected.id)}${sample ? "&sample=1" : ""}`,
            filename: `shanah-receipt-${selected.givenOn}.pdf`,
            backLabel: "Back to Activity",
          })}>View receipt</button>
        </section>
        <section className="fin-panel">
          <h2>Transaction history</h2>
          {selected.history.map((event) => <p key={`${event.at}-${event.label}`} className="fin-meta">{event.label} · {formatFinanceTimestamp(event.at)}</p>)}
        </section>
      </div>
    );
  }
  return (
    <div className="fin-page">
      <label className="fin-filter-search">Search contributions
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, or reference" />
      </label>
      <div className="fin-filter-bar">
        <label>From<input type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
        <label>To<input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
        <button type="button" className="fin-secondary fin-filter-button" onClick={openFilters}>
          Filters{activeFilters ? ` (${activeFilters})` : ""}
        </button>
      </div>
      {filtersOpen ? (
        <div className="fin-filter-layer">
          <button type="button" className="fin-dock-backdrop" aria-label="Close filters" onClick={() => setFiltersOpen(false)} />
          <section className="fin-filter-sheet" role="dialog" aria-modal="true" aria-labelledby="activity-filters-title">
            <h2 id="activity-filters-title">Filters</h2>
            <label>From<input type="date" value={draft.start} onChange={(event) => setDraft((current) => ({ ...current, start: event.target.value }))} /></label>
            <label>To<input type="date" value={draft.end} onChange={(event) => setDraft((current) => ({ ...current, end: event.target.value }))} /></label>
            <label>Payment method
              <select value={draft.method} onChange={(event) => setDraft((current) => ({ ...current, method: event.target.value }))}>
                <option value="">All methods</option>
                {Object.entries(METHOD_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label>Giving fund
              <select value={draft.fund} onChange={(event) => setDraft((current) => ({ ...current, fund: event.target.value }))}>
                <option value="">All funds</option>
                {countableFunds((data.custom as FinanceFundDefinition[] | undefined) ?? []).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select>
            </label>
            <label>Payment processor
              <select value={draft.processor} onChange={(event) => setDraft((current) => ({ ...current, processor: event.target.value }))}>
                <option value="">All processors</option>
                <option value="stripe">Stripe</option>
                <option value="anedot">Anedot</option>
                <option value="recorded">Recorded payment</option>
              </select>
            </label>
            <label>Contribution status
              <select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value }))}>
                <option value="">All statuses</option>
                <option value="verified">Completed</option>
                <option value="pending">Pending</option>
                <option value="reversed">Voided</option>
              </select>
            </label>
            <label>Donor
              <select value={draft.donor} onChange={(event) => setDraft((current) => ({ ...current, donor: event.target.value }))}>
                <option value="">All donors</option>
                {donors.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <button type="button" className="fin-primary" onClick={applyFilters}>Apply Filters</button>
            <button type="button" className="fin-secondary" onClick={clearFilters}>Clear Filters</button>
          </section>
        </div>
      ) : null}
      <div className="fin-panel">
        {loading && !rows.length ? <p className="fin-meta">Loading activity</p> : null}
        {!loading && !filtered.length ? <p className="fin-meta">{rows.length ? "No gifts match these filters." : "No gifts are recorded yet."}</p> : null}
        {groups.map(([day, dayRows]) => (
          <section key={day}>
            <h2 className="fin-txn-date">{activityDateHeading(day)}</h2>
            {dayRows.map((row) => {
              const funds = row.allocations.length ? row.allocations : [{ fundKey: "offering", amountCents: row.amountCents }];
              return (
                <button key={row.id} type="button" className="fin-row fin-txn" onClick={() => setSelectedId(row.id)}>
                  <span className="fin-row-copy">
                    <strong>{row.donorName}</strong>
                    <p className="fin-meta">{funds.map((line) => fundLabel(line.fundKey)).join(", ")}</p>
                    <p className="fin-meta">{providerLabel(row.method, row.paymentSource)}</p>
                    <p className="fin-meta">{ACTIVITY_STATUS[row.status] ?? row.status}</p>
                  </span>
                  <span className="fin-row-end">
                    <span className="fin-amount-sm">{formatCents(row.amountCents)}</span>
                    <span className="fin-recon-chevron" aria-hidden="true">›</span>
                  </span>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

function DonorList({ sample, data, loading, initialMemberId = "", onFocus }: { sample: boolean; data: Record<string, unknown>; loading: boolean; initialMemberId?: string; onFocus: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(initialMemberId);
  useEffect(() => { setSelectedId(initialMemberId); }, [initialMemberId]);
  const year = denverIsoDate().slice(0, 4);
  const rawDonors = data.donors;
  const storedGifts = Array.isArray(data.gifts) ? data.gifts as GiftRow[] : [];
  const inlineGifts = Array.isArray(rawDonors) && rawDonors.some((row) => row && typeof row === "object" && "amountCents" in row && !("contributionCount" in row))
    ? rawDonors as GiftRow[]
    : storedGifts;
  const directory = Array.isArray(rawDonors) && rawDonors.some((row) => row && typeof row === "object" && "contributionCount" in row)
    ? rawDonors as DonorDirectoryEntry[]
    : buildDonorDirectory(inlineGifts.map((row) => ({ ...row, givenOn: row.givenOn || "" })), year);
  const visible = filterDonorDirectory(directory, query);
  const selected = directory.find((entry) => entry.id === selectedId || entry.userId === selectedId) ?? null;
  const profile = selected ? inlineGifts.filter((row) => donorDirectoryKey(row) === selected.id) : [];
  function open(entry: DonorDirectoryEntry) {
    setSelectedId(entry.id);
    onFocus(entry.id);
  }
  function close() {
    setSelectedId("");
    onFocus("");
  }
  if (selected) {
    return (
      <div className="fin-page">
        <article className="fin-panel fin-donor-profile">
          <DonorAvatar userId={selected.userId} name={selected.donorName} />
          <div className="fin-row-copy">
            <strong>{selected.donorName}</strong>
            <span className="fin-meta">{selected.donorEmail || (selected.userId ? "Member" : "External donor")}</span>
          </div>
          <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(selected.annualCents)}</p>
          <p className="fin-meta">{year} giving credit · {selected.contributionCount} contribution{selected.contributionCount === 1 ? "" : "s"}{selected.lastGivenOn ? ` · last ${formatFinanceDay(selected.lastGivenOn)}` : ""}</p>
          <button type="button" className="fin-secondary" onClick={close}>All donors</button>
        </article>
        <div className="fin-panel">
          {profile.length ? <GiftRows rows={profile} /> : <p className="fin-meta">This person's gifts are listed in Contribution Activity.</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="fin-page">
      <label className="fin-filters">
        Search donors
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or email" autoComplete="off" />
      </label>
      <p className="fin-meta">One row per person. Matching names stay separate unless they share a member record or email. Transaction lines stay in Activity.</p>
      {loading && !directory.length ? <p className="fin-meta">Loading donors</p> : null}
      {!loading && !visible.length ? <p className="fin-meta">{query ? "No donor matches that search." : "No donors are recorded yet."}</p> : null}
      <div className="fin-panel">
        {visible.map((entry) => (
          <button type="button" className="fin-row fin-donor-row" key={entry.id} onClick={() => open(entry)}>
            <DonorAvatar userId={entry.userId} name={entry.donorName} />
            <span className="fin-row-copy">
              <strong>{entry.donorName}</strong>
              <span className="fin-meta">{entry.contributionCount} contribution{entry.contributionCount === 1 ? "" : "s"}{entry.lastGivenOn ? ` · ${formatFinanceDay(entry.lastGivenOn)}` : ""}</span>
            </span>
            <span className="fin-amount-sm">{formatCents(entry.annualCents)}</span>
          </button>
        ))}
      </div>
      {sample ? null : <FinanceMemberSearch sample={sample} label="Open a member" selected={null} onSelect={(member) => { if (member) open({ id: `member:${member.id}`, donorName: member.name, userId: member.id, donorEmail: member.email, contributionCount: 0, annualCents: 0, lastGivenOn: "" }); }} onClear={close} />}
    </div>
  );
}

function Thanks({ data, loading, onResend }: { data: Record<string, unknown>; loading: boolean; onResend: (id: string) => void }) {
  const rows = (data.acknowledgments as { id: string; channel: string; status: string; contribution?: { donorName: string }; contributionId?: string }[]) ?? [];
  return (
    <div className="fin-page">
      <p className="fin-panel">{FINANCE_THANK_YOU}</p>
      {loading && !rows.length ? <p className="fin-meta">Loading thank-you notes</p> : null}
      {!loading && !rows.length ? <p className="fin-meta">No thank-you notes yet.</p> : null}
      {rows.map((row) => (
        <article className="fin-panel" key={row.id}>
          <div className="fin-row">
            <span className="fin-row-copy"><strong>{row.contribution?.donorName}</strong><br /><span className="fin-meta">{row.channel} · {row.status}</span></span>
          </div>
          <button type="button" className="fin-secondary" onClick={() => onResend(row.contributionId || row.id)}>Send again if it failed</button>
        </article>
      ))}
    </div>
  );
}

function ReportView({ data, sample, canViewReconciliation, report, onOpenPdf }: { data: Record<string, unknown>; sample: boolean; canViewReconciliation: boolean; report?: ReportShape; onOpenPdf: (pdf: PdfRequest) => void }) {
  const [period, setPeriod] = useState("week");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [loadedReport, setLoadedReport] = useState<ReportShape | undefined>(report);
  useEffect(() => { setLoadedReport(report); }, [report]);
  useEffect(() => {
    if (sample) return;
    const today = denverIsoDate();
    const params = new URLSearchParams({ view: "report" });
    if (period === "last-week") {
      params.set("period", "week");
      params.set("anchor", lastWeekAnchor(today));
    } else if (period === "last-month") {
      params.set("period", "month");
      params.set("anchor", lastMonthAnchor(today));
    } else if (period === "custom") {
      if (!customStart || !customEnd) return;
      params.set("period", "custom");
      params.set("start", customStart);
      params.set("end", customEnd);
      params.set("anchor", customStart);
    } else {
      params.set("period", period);
      params.set("anchor", today);
    }
    let cancel = false;
    void fetch(`/api/finance/team?${params}`).then(async (response) => {
      const body = await response.json() as { report?: ReportShape };
      if (!cancel && response.ok && body.report) setLoadedReport(body.report);
    }).catch(() => undefined);
    return () => { cancel = true; };
  }, [period, customStart, customEnd, sample]);
  const loaded = loadedReport ?? (data.report as ReportShape | undefined) ?? report;
  if (!sample && !loaded) return <p className="fin-page fin-meta">Loading contribution reports.</p>;
  const current = loaded ?? sampleReport();
  const labels = countableFunds((data.custom as FinanceFundDefinition[] | undefined) ?? []);
  const funds = Object.entries(current.byFund ?? {}).filter(([, value]) => value > 0);
  const max = Math.max(...funds.map(([, value]) => value), 1);
  const start = current.start || (sample ? "2026-11-30" : "");
  const end = current.end || (sample ? "2026-12-06" : "");
  const range = start && end ? formatFinanceRange(start, end) : "";
  return (
    <div className="fin-report-layout">
      <section className="fin-hero">
        <div className="fin-hero-top">
          <p className="fin-kicker">Contribution Reports</p>
          <span className="fin-chip">{range}</span>
        </div>
        <div className="fin-period-row">
          {([
            ["week", "This week"],
            ["last-week", "Last week"],
            ["month", "This month"],
            ["last-month", "Last month"],
            ["quarter", "Quarter"],
            ["year", "Year"],
            ["custom", "Custom"],
          ] as const).map(([key, label]) => (
            <button key={key} type="button" className={period === key ? "fin-choice is-on" : "fin-choice"} onClick={() => setPeriod(key)}>{label}</button>
          ))}
        </div>
        {period === "custom" ? (
          <div className="fin-filters">
            <label>From<input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} /></label>
            <label>To<input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} /></label>
          </div>
        ) : null}
        <p className="fin-amount">{formatCents(current.grossCents ?? 0)}</p>
        <p className="fin-sub">Original contributions</p>
        <p className="fin-sub">Giving credit after refunds {formatCents(current.netCents ?? 0)}</p>
        <div className="fin-bars" aria-hidden="true">
          {funds.map(([key, value]) => (
            <div key={key} style={{ flex: 1 }}>
              <div className="fin-bar" style={{ height: `${Math.max(12, (value / max) * 120)}px` }} />
              <div className="fin-bar-label">{fundLabel(key, labels)}</div>
            </div>
          ))}
        </div>
      </section>
      <div>
        <div className="fin-scores">
          <Score label="Original contributions" value={formatCents(current.grossCents ?? 0)} />
          <Score label="Giving credit after refunds" value={formatCents(current.netCents ?? 0)} />
          <Score label="Additional donor-paid amounts" value={presentRecordedTotal(current.onlineCount ? (current.additionalDonorPaidCents ?? 0) : null, current.additionalDonorPaidUnrecorded ?? 0)} />
          <Score label="Actual processor fees" value={presentRecordedTotal(current.onlineCount ? (current.feeCents ?? 0) : null, current.processorFeesUnrecorded ?? 0)} />
          <Score label="Donor fee coverage applied" value={presentRecordedTotal(current.onlineCount ? (current.donorFeeAppliedCents ?? 0) : null, current.donorFeeAppliedUnrecorded ?? 0)} />
          <Score label="Church-absorbed fees" value={presentRecordedTotal(current.churchPaidFeeCents ?? null, current.churchFeesUnrecorded ?? 0)} />
          <Score label="Excess donor fee coverage" value={presentRecordedTotal(current.onlineCount ? (current.excessDonorFeeCoverageCents ?? 0) : null, current.excessDonorFeeCoverageUnrecorded ?? 0)} />
          <Score label="Refunds and reversals" value={formatCents(current.refundCents ?? 0)} />
          <Score label="Adjustments" value={presentRecordedTotal(current.adjustmentCents ?? null, current.adjustmentsUnrecorded ?? 0)} />
          <Score label="Net processor proceeds" value={presentRecordedTotal(current.netProcessorProceedsCents ?? null, current.netProcessorProceedsUnrecorded ?? 0)} />
          <Score label="Matched payouts" value={current.payoutsMatched == null ? "Not recorded" : String(current.payoutsMatched)} />
          <Score label="Confirmed bank deposits" value={current.bankSettlementCents == null ? "Not recorded" : formatCents(current.bankSettlementCents)} />
          <Score label="Service count" value={RECONCILIATION_LABELS[current.reconciliation || "none"] ?? "No service count for this period"} />
        </div>
        <section className="fin-panel">
          <h2>Original contributions by fund</h2>
          <p className="fin-meta">These bars are donor giving credit. They are not net processor proceeds.</p>
          <div className="fin-progress">{funds.map(([key, value], index) => <i key={key} style={{ width: `${(value / max) * 100}%`, background: ["#2f6fed", "#1aa6a6", "#e0a23a", "#7a5af8"][index % 4] }} />)}</div>
          <div className="fin-list">
            {funds.map(([key, value], index) => (
              <div className="fin-row" key={key}>
                <span className={`fin-icon ${COLORS[index % COLORS.length]}`}><Icon name="gift" /></span>
                <span className="fin-row-copy"><p>{fundLabel(key, labels)}</p><p className="fin-meta">{range || "Selected period"}</p></span>
                <span className="fin-amount-sm">{formatCents(value)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="fin-panel">
          <h2>Individual giving history</h2>
          <p className="fin-meta">These church-wide totals stay separate from one person's gifts.</p>
          <ReportPerson sample={sample} />
        </section>
        <div className="fin-pdf-links">
          <button type="button" className="fin-secondary" onClick={() => onOpenPdf({
            title: sample ? "Weekly contribution report" : "Contribution report",
            url: `/api/finance/team/export?format=pdf&doc=contributions&period=custom&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}${sample ? "&sample=1" : ""}`,
            filename: `shanah-contributions-${start || "report"}.pdf`,
            backLabel: "Back to Reports",
          })}>View this report</button>
          {sample ? null : (
            <>
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({ title: "Monthly contribution report", url: `/api/finance/team/export?format=pdf&period=month&anchor=${encodeURIComponent(end)}`, filename: `shanah-month-${end}.pdf` })}>Monthly report</button>
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({ title: "Quarterly contribution report", url: `/api/finance/team/export?format=pdf&period=quarter&anchor=${encodeURIComponent(end)}`, filename: `shanah-quarter-${end}.pdf` })}>Quarterly report</button>
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({ title: "Annual contribution report", url: `/api/finance/team/export?format=pdf&period=year&anchor=${encodeURIComponent(end)}`, filename: `shanah-year-${end}.pdf` })}>Annual report</button>
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({ title: "Building Fund report", url: `/api/finance/team/export?format=pdf&doc=building&period=custom&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, filename: `shanah-building-${start}.pdf` })}>Building Fund</button>
              <button type="button" className="fin-secondary" onClick={() => onOpenPdf({ title: "Service count reconciliation", url: `/api/finance/team/export?format=pdf&doc=reconciliation&period=custom&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, filename: `shanah-reconciliation-${start}.pdf`, backLabel: "Back to Reports" })}>Service count report</button>
              <a className="fin-primary" href={`/api/finance/team/export?format=xlsx&period=custom&start=${start}&end=${end}`}>Excel</a>
            </>
          )}
          <Link className="fin-secondary" href={hrefFor("service-counts/reconciliation", sample)}>Service Count Reconciliation</Link>
          {canViewReconciliation ? <Link className="fin-secondary" href={hrefFor("reconciliation", sample)}>Processor Reconciliation</Link> : null}
          {canViewReconciliation ? <Link className="fin-secondary" href={hrefFor("payouts", sample)}>Payouts and bank</Link> : null}
        </div>
      </div>
    </div>
  );
}

function ReportPerson({ sample }: { sample: boolean }) {
  const [person, setPerson] = useState<FinanceMemberMatch | null>(null);
  return (
    <>
      <FinanceMemberSearch sample={sample} label="Find a member" selected={person} onSelect={setPerson} onClear={() => setPerson(null)} />
      {person ? <a className="fin-secondary" href={sample ? `/finance/donors?sample=1&member=${person.id}` : `/finance/donors?member=${person.id}`}>Open {person.name || "this member"}'s gifts</a> : null}
    </>
  );
}

function StatementForm({ sample, onDraft, onNav, onOpenPdf }: { sample: boolean; onDraft: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>; onNav: (nav: NavOverride) => void; onOpenPdf: (pdf: PdfRequest) => void }) {
  const [person, setPerson] = useState<FinanceMemberMatch | null>(sample ? { id: "sample-member", name: "Ada Mensah", firstName: "Ada", lastName: "Mensah", email: "ada@example.com", phone: null, avatarUrl: null } : null);
  const [guestEmail, setGuestEmail] = useState("");
  const [start, setStart] = useState(sample ? "2026-01-01" : `${denverIsoDate().slice(0, 4)}-01-01`);
  const [end, setEnd] = useState(sample ? "2026-12-31" : denverIsoDate());
  const [draft, setDraft] = useState<{ donorName: string; totalCents: number; start: string; end: string } | null>(null);
  const [kind, setKind] = useState<StatementPeriodKind>("year");
  const [layout, setLayout] = useState<"summary" | "detail">("detail");
  function applyKind(next: StatementPeriodKind) {
    setKind(next);
    const range = statementRange(next, sample ? "2026-12-10" : denverIsoDate(), { start, end });
    setStart(range.start);
    setEnd(range.end);
  }
  useEffect(() => {
    if (!draft) {
      onNav(null);
      return;
    }
    onNav({ label: "Statements", onBack: () => setDraft(null) });
    return () => onNav(null);
  }, [draft, onNav]);
  if (draft) {
    return (
      <div className="fin-page">
      <section className="fin-panel">
        <h2>{draft.donorName}</h2>
        <p className="fin-amount" style={{ color: "var(--fin-ink)" }}>{formatCents(draft.totalCents)}</p>
        <p className="fin-meta">{formatFinanceRange(draft.start, draft.end)}. This draft is not emailed from this screen.</p>
        {sample ? null : (
          <button type="button" className="fin-secondary" onClick={() => {
            const params = new URLSearchParams({ format: "pdf", doc: "statement", period: "custom", start, end, name: draft.donorName, layout });
            if (person?.id) params.set("userId", person.id);
            else if (guestEmail) params.set("email", guestEmail);
            onOpenPdf({ title: `Statement for ${draft.donorName}`, url: `/api/finance/team/export?${params.toString()}`, filename: `shanah-statement-${start}.pdf` });
          }}>{layout === "summary" ? "View summary PDF" : "View detailed PDF"}</button>
        )}
      </section>
      </div>
    );
  }
  return (
    <div className="fin-page">
    <form onSubmit={(event) => {
      event.preventDefault();
      void onDraft({
        action: "draft-statement",
        userId: person?.id,
        donorName: person?.name || guestEmail,
        email: person?.email || guestEmail,
        start,
        end,
      }).then((payload) => {
        if (!payload && !sample) return;
        const issue = payload?.issue as { totalCents?: number; donorName?: string } | undefined;
        setDraft({
          donorName: issue?.donorName || person?.name || guestEmail || "Statement",
          totalCents: issue?.totalCents ?? 0,
          start,
          end,
        });
      });
    }}>
      <FinanceMemberSearch sample={sample} label="Member for this statement" selected={person} onSelect={(member) => { setPerson(member); setGuestEmail(""); }} onClear={() => setPerson(null)} />
      {person ? null : (
        <>
          <label>Or an earlier guest email
            <input type="email" value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} placeholder="name@email.com" autoComplete="off" />
          </label>
          <FinanceEmailSuggest sample={sample} email={guestEmail} onUseMember={(member) => { setPerson(member); setGuestEmail(""); }} />
        </>
      )}
      <div className="fin-period-row fin-period-row-ink">
        {(["month", "quarter", "year", "lifetime", "custom"] as const).map((item) => (
          <button key={item} type="button" className={`fin-choice${kind === item ? " is-on" : ""}`} onClick={() => applyKind(item)}>{item === "lifetime" ? "Lifetime" : item[0].toUpperCase() + item.slice(1)}</button>
        ))}
      </div>
      <div className="fin-period-row fin-period-row-ink">
        <button type="button" className={`fin-choice${layout === "summary" ? " is-on" : ""}`} onClick={() => setLayout("summary")}>Summary PDF</button>
        <button type="button" className={`fin-choice${layout === "detail" ? " is-on" : ""}`} onClick={() => setLayout("detail")}>Detailed PDF</button>
      </div>
      <label>From<input type="date" value={start} onChange={(event) => { setKind("custom"); setStart(event.target.value); }} /></label>
      <label>Through<input type="date" value={end} onChange={(event) => { setKind("custom"); setEnd(event.target.value); }} /></label>
      <button className="fin-primary" type="submit">Draft statement for review</button>
      <p className="fin-meta">Verified gifts only. Test payments, duplicates, and unverified gifts stay off the statement. Refunds are listed apart from giving credit. Drafts are not emailed.</p>
    </form>
    <StatementCenter sample={sample} onDraft={onDraft} />
    </div>
  );
}

function StatementCenter({ sample, onDraft }: { sample: boolean; onDraft: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null> }) {
  type Issue = { id: string; donorName: string; rangeStart: string; rangeEnd: string; totalCents: number; status: string; delivery?: string };
  const [issues, setIssues] = useState<Issue[]>(sample ? [
    { id: "sample-draft", donorName: "Ada Mensah", rangeStart: "2026-01-01", rangeEnd: "2026-12-31", totalCents: 51000, status: "draft", delivery: "not_sent" },
    { id: "sample-issued", donorName: "Jordan Cole", rangeStart: "2025-01-01", rangeEnd: "2025-12-31", totalCents: 7500, status: "issued", delivery: "not_sent" },
  ] : []);
  const [year, setYear] = useState(denverIsoDate().slice(0, 4));
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    if (sample) return;
    const response = await fetch("/api/finance/team?view=statements", { cache: "no-store" });
    const payload = await response.json().catch(() => null);
    if (response.ok && Array.isArray(payload?.issues)) setIssues(payload.issues);
  }, [sample]);
  useEffect(() => { void load(); }, [load]);
  async function run(body: Record<string, unknown>, local?: (rows: Issue[]) => Issue[]) {
    if (sample) {
      if (local) setIssues(local);
      setNote("Sample only. No statement was saved or sent.");
      return;
    }
    const payload = await onDraft(body);
    if (payload) {
      setNote("Saved. Nothing was emailed.");
      await load();
    }
  }
  const drafts = issues.filter((issue) => issue.status === "draft");
  const approved = issues.filter((issue) => issue.status === "issued");
  const corrections = issues.filter((issue) => issue.status === "corrected");
  return (
    <section className="fin-panel fin-statement-center">
      <h2>Statements Center</h2>
      <p className="fin-meta">Individual drafts, the annual batch, approved statements, and corrections stay here. Delivery is a secure download after approval. Statements are not sent on their own.</p>
      <label>Annual batch year<input value={year} onChange={(event) => setYear(event.target.value)} inputMode="numeric" /></label>
      <button type="button" className="fin-secondary" onClick={() => void run({ action: "draft-annual-statements", year }, (rows) => [...rows, { id: `sample-batch-${year}`, donorName: "Ada Mensah", rangeStart: `${year}-01-01`, rangeEnd: `${year}-12-31`, totalCents: 51000, status: "draft", delivery: "not_sent" }])}>Draft annual statements</button>
      {note ? <p className="fin-meta" role="status">{note}</p> : null}
      <h3>Drafts</h3>
      {drafts.length ? drafts.map((issue) => (
        <article key={issue.id} className="fin-row">
          <span className="fin-row-copy"><strong>{issue.donorName}</strong><span className="fin-meta">{formatFinanceRange(issue.rangeStart, issue.rangeEnd)} · not sent</span></span>
          <span className="fin-amount-sm">{formatCents(issue.totalCents)}</span>
          <button type="button" className="fin-secondary" onClick={() => void run({ action: "issue-statement", issueId: issue.id }, (rows) => rows.map((row) => row.id === issue.id ? { ...row, status: "issued" } : row))}>Approve</button>
        </article>
      )) : <p className="fin-meta">No drafts waiting.</p>}
      <h3>Approved</h3>
      {approved.length ? approved.map((issue) => (
        <article key={issue.id} className="fin-row">
          <span className="fin-row-copy"><strong>{issue.donorName}</strong><span className="fin-meta">Approved · download only · not sent</span></span>
          <button type="button" className="fin-secondary" onClick={() => void run({ action: "correct-statement", issueId: issue.id }, (rows) => rows.map((row) => row.id === issue.id ? { ...row, status: "corrected" } : row))}>Correct</button>
        </article>
      )) : <p className="fin-meta">No approved statements yet.</p>}
      <h3>Corrections</h3>
      {corrections.length ? corrections.map((issue) => (
        <p key={issue.id} className="fin-meta">{issue.donorName} · replaced by a new draft. The earlier statement stays in history.</p>
      )) : <p className="fin-meta">No correction requests.</p>}
    </section>
  );
}

function CategoryList({ sample, data, onSave }: { sample: boolean; data: Record<string, unknown>; onSave: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null> | void }) {
  const incoming = (data.custom as FinanceFundDefinition[] | undefined) ?? [];
  const archivedIncoming = (data.archived as FinanceFundDefinition[] | undefined) ?? [];
  const [custom, setCustom] = useState<FinanceFundDefinition[]>(incoming);
  const [archived, setArchived] = useState<FinanceFundDefinition[]>(archivedIncoming);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    setCustom(incoming);
    setArchived(archivedIncoming);
  }, [data]);
  function remember(next: FinanceFundDefinition[], nextArchived = archived) {
    setCustom(next);
    setArchived(nextArchived);
  }
  async function rename(fund: FinanceFundDefinition) {
    const label = (names[fund.key] ?? fund.label).trim();
    if (!label || label === fund.label) return;
    if (sample) {
      remember(custom.map((item) => item.key === fund.key ? { ...item, label } : item));
      return;
    }
    const payload = await onSave({ action: "rename-fund", key: fund.key, label });
    const saved = payload?.fund as FinanceFundDefinition | undefined;
    if (saved) remember(custom.map((item) => item.key === fund.key ? { ...item, label: saved.label } : item));
  }
  async function move(fund: FinanceFundDefinition, direction: -1 | 1) {
    const keys = custom.map((item) => item.key);
    const nextKeys = reorderCustomKeys(keys, fund.key, direction);
    if (!nextKeys) return;
    const next = nextKeys.map((key) => custom.find((item) => item.key === key)).filter((item): item is FinanceFundDefinition => Boolean(item));
    remember(next);
    if (!sample) await onSave({ action: "reorder-funds", keys: nextKeys });
  }
  async function setActive(fund: FinanceFundDefinition, active: boolean) {
    if (!active && !window.confirm(`Archive ${fund.label}? Gifts already recorded stay on the reports.`)) return;
    if (sample) {
      remember(
        active ? [...custom, { ...fund, active: true }] : custom.filter((item) => item.key !== fund.key),
        active ? archived.filter((item) => item.key !== fund.key) : [...archived, { ...fund, active: false }],
      );
      return;
    }
    const payload = await onSave({ action: "archive-fund", key: fund.key, active });
    if (!payload?.fund) return;
    remember(
      active ? [...custom, { ...fund, active: true }] : custom.filter((item) => item.key !== fund.key),
      active ? archived.filter((item) => item.key !== fund.key) : [...archived, { ...fund, active: false }],
    );
  }
  return (
    <div className="fin-page">
      <section className="fin-panel">
        <h2>Church categories</h2>
        <p className="fin-meta">Building Fund is included on every Sunday count. Church categories stay in place. Gifts already recorded keep their original category.</p>
        {SYSTEM_FUNDS.map((fund) => (
          <p className="fin-fund" key={fund.key}>{fund.label}{fund.restricted ? " · Restricted" : ""}</p>
        ))}
      </section>
      <section className="fin-panel">
        <h2>Custom categories</h2>
        {custom.length ? custom.map((fund) => (
          <div className="fin-category" key={fund.key}>
            <label>Name
              <input value={names[fund.key] ?? fund.label} onChange={(event) => setNames((current) => ({ ...current, [fund.key]: event.target.value }))} />
            </label>
            <div className="fin-fund-tools">
              <button type="button" onClick={() => void rename(fund)}>Save name</button>
              <button type="button" onClick={() => void move(fund, -1)}>Move earlier</button>
              <button type="button" onClick={() => void move(fund, 1)}>Move later</button>
              <button type="button" onClick={() => void setActive(fund, false)}>Archive</button>
            </div>
          </div>
        )) : <p className="fin-meta">No custom categories yet.</p>}
        {archived.length ? <h2>Archived</h2> : null}
        {archived.map((fund) => (
          <div className="fin-category" key={fund.key}>
            <p className="fin-fund">{fund.label}</p>
            <div className="fin-fund-tools">
              <button type="button" onClick={() => void setActive(fund, true)}>Restore</button>
            </div>
          </div>
        ))}
      </section>
      <form className="fin-panel" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const label = String(form.get("label") ?? "").trim();
        const key = String(form.get("key") ?? "").trim().toLowerCase().replace(/\s+/g, "_");
        if (sample) {
          if (!label || !key) return;
          setCustom((current) => [...current, { key, label, restricted: form.get("restricted") === "on", aliases: [key], system: false, active: true }]);
          event.currentTarget.reset();
          return;
        }
        void onSave({ action: "save-fund", key, label, restricted: form.get("restricted") === "on" });
      }}>
        <h2>New category</h2>
        <label>Name<input name="label" placeholder="Youth outreach" /></label>
        <label>Key<input name="key" placeholder="youth_outreach" /></label>
        <label className="fin-check"><input name="restricted" type="checkbox" /> Restricted designation</label>
        <button className="fin-primary" type="submit">{sample ? "Preview only" : "Save category"}</button>
      </form>
    </div>
  );
}

function Settings({ sample, canManageAccess, canManageFunds, churchLegal, schedule, onSave }: { sample: boolean; canManageAccess: boolean; canManageFunds: boolean; churchLegal?: { ein?: string; canEdit?: boolean; letterhead?: string }; schedule?: { weekday?: number; hour?: number; label?: string }; onSave: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null> }) {
  const [weekday, setWeekday] = useState(String(schedule?.weekday ?? 1));
  const [hour, setHour] = useState(String(schedule?.hour ?? 8));
  const [saved, setSaved] = useState("");
  const [ein, setEin] = useState(churchLegal?.ein || "82-4763392");
  const [einNote, setEinNote] = useState("");
  const canEditEin = sample || churchLegal?.canEdit === true;
  useEffect(() => {
    if (schedule?.weekday != null) setWeekday(String(schedule.weekday));
    if (schedule?.hour != null) setHour(String(schedule.hour));
  }, [schedule?.weekday, schedule?.hour]);
  return (
    <div className="fin-page">
      <Link className="fin-secondary" href={hrefFor("categories", sample)}>Offering categories</Link>
      {canManageAccess ? <Link className="fin-secondary" href={hrefFor("access", sample)}>Finance Team Access</Link> : <p className="fin-meta">The Senior Pastor manages finance team access.</p>}
      {canManageFunds ? <FinancePaymentMethods /> : null}
      <section className="fin-panel">
        <h2>Church tax identity</h2>
        <p className="fin-meta">{churchLegal?.letterhead || "Shanah City Church, 380 S Potomac Street, Unit 120, Aurora, CO 80012. EIN 82-4763392."}</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (!canEditEin) return;
          if (sample) {
            setEinNote("Sample only. The EIN was not saved.");
            return;
          }
          void onSave({ action: "save-church-ein", ein }).then((body) => {
            const next = body?.churchLegal as { ein?: string } | undefined;
            if (next?.ein) setEin(next.ein);
            setEinNote(next?.ein ? "Saved. Official statements use this EIN. Nothing was sent." : "Could not save.");
          });
        }}>
          <label>EIN
            <input value={ein} onChange={(event) => setEin(event.target.value)} inputMode="numeric" autoComplete="off" disabled={!canEditEin} />
          </label>
          <button className="fin-primary" type="submit" disabled={!canEditEin}>Save EIN</button>
          {!canEditEin ? <p className="fin-meta">The Senior Pastor or an authorized administrator can change this.</p> : null}
          {einNote ? <p className="fin-meta" role="status">{einNote}</p> : null}
        </form>
      </section>
      <section className="fin-panel">
        <h2>Weekly processor reconciliation</h2>
        <p className="fin-meta">This summary is separate from the weekly giving report. The default is Monday at 8:00 AM America/Denver, covering the previous Monday through Sunday.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (sample) {
            setSaved("Sample settings are not saved.");
            return;
          }
          void onSave({ action: "save-reconciliation-summary", weekday: Number(weekday), hour: Number(hour) }).then((body) => {
            const label = (body?.reconciliationSummary as { label?: string } | undefined)?.label;
            setSaved(label ? `Saved. ${label}.` : "Saved.");
          });
        }}>
          <div className="fin-filters">
            <label>Day
              <select value={weekday} onChange={(event) => setWeekday(event.target.value)}>
                {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, index) => <option key={day} value={index}>{day}</option>)}
              </select>
            </label>
            <label>Hour
              <select value={hour} onChange={(event) => setHour(event.target.value)}>
                {Array.from({ length: 24 }, (_, index) => <option key={index} value={index}>{index === 0 ? "12:00 AM" : index < 12 ? `${index}:00 AM` : index === 12 ? "12:00 PM" : `${index - 12}:00 PM`}</option>)}
              </select>
            </label>
          </div>
          <button className="fin-primary" type="submit" disabled={!canManageFunds && !sample}>Save summary schedule</button>
          {saved ? <p className="fin-meta" role="status">{saved}</p> : null}
        </form>
      </section>
    </div>
  );
}

function Score({ label, value }: { label: string; value: string }) {
  const missingOnly = value === "Not recorded";
  const split = value.match(/^(.*?)\s·\s(\d+ not recorded)$/);
  const primary = missingOnly ? "" : split?.[1] || value;
  const note = missingOnly ? "Not recorded" : split?.[2] || "";
  const status = Boolean(primary) && !primary.startsWith("$") && !/^\d/.test(primary);
  return (
    <article className={`fin-panel fin-score${status ? " is-status" : ""}`}>
      <span className="fin-meta">{label}</span>
      {primary ? <strong>{primary}</strong> : null}
      {note ? <span className="fin-score-note">{note}</span> : null}
    </article>
  );
}

function Icon({ name }: { name: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (name === "record") return <svg viewBox="0 0 24 24" {...common}><path d="M12 5v14M5 12h14" /></svg>;
  if (name === "count") return <svg viewBox="0 0 24 24" {...common}><path d="M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4" /></svg>;
  if (name === "pending") return <svg viewBox="0 0 24 24" {...common}><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></svg>;
  if (name === "reports") return <svg viewBox="0 0 24 24" {...common}><path d="M4 19V9M10 19V5M16 19v-7M22 19H2" /></svg>;
  if (name === "more") return <svg viewBox="0 0 24 24" {...common}><circle cx="6" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="18" cy="12" r="1.2" fill="currentColor" /></svg>;
  if (name === "overview") return <svg viewBox="0 0 24 24" {...common}><path d="M4 10.5 12 4l8 6.5V20H4z" /><path d="M10 20v-6h4v6" /></svg>;
  if (name === "activity") return <svg viewBox="0 0 24 24" {...common}><path d="M5 7h14M5 12h14M5 17h9" /></svg>;
  if (name === "church") return <svg viewBox="0 0 24 24" {...common}><path d="M4 20V10l8-6 8 6v10" /><path d="M10 20v-5h4v5" /></svg>;
  if (name === "sheets" || name === "reconcile" || name === "reconciliation" || name === "giving-reconciliation" || name === "service-counts/reconciliation") return <svg viewBox="0 0 24 24" {...common}><path d="M6 4h9l3 3v13H6z" /><path d="M9 11h6M9 15h6" /></svg>;
  if (name === "donors" || name === "access") return <svg viewBox="0 0 24 24" {...common}><circle cx="9" cy="9" r="3" /><path d="M4 19c1-3 3-4 5-4s4 1 5 4M17 11h4M19 9v4" /></svg>;
  if (name === "thanks") return <svg viewBox="0 0 24 24" {...common}><path d="M12 19s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z" /></svg>;
  if (name === "statements" || name === "categories") return <svg viewBox="0 0 24 24" {...common}><path d="M7 3h10v18H7zM9 8h6M9 12h6M9 16h4" /></svg>;
  if (name === "settings") return <svg viewBox="0 0 24 24" {...common}><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" /></svg>;
  if (name === "covenant") return <svg viewBox="0 0 24 24" {...common}><path d="M8 4h8v6a4 4 0 0 1-8 0zM6 20h12M8 20c0-2 1.5-3 4-3s4 1 4 3" /></svg>;
  return <svg viewBox="0 0 24 24" {...common}><path d="M12 3v18M7 8h8a3 3 0 0 1 0 6H8" /></svg>;
}

function initials(name: string) {
  return name.split(" ").slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();
}

function DonorAvatar({ userId, name }: { userId?: string | null; name: string }) {
  const [photo, setPhoto] = useState(Boolean(userId));
  if (userId && photo) {
    return (
      <img
        className="fin-avatar"
        alt=""
        src={`/api/profile/avatar?userId=${encodeURIComponent(userId)}`}
        onError={() => setPhoto(false)}
      />
    );
  }
  return <span className="fin-avatar">{initials(name)}</span>;
}

function titleFor(section: string) {
  return ({ record: "Record a gift", count: "Sunday count", sheets: "Service counts", pending: "Pending review", activity: "Activity", reconcile: "Processor Reconciliation", reconciliation: "Processor Reconciliation", payouts: "Payouts and bank", "giving-reconciliation": "Giving Reconciliation", "service-counts/reconciliation": "Service Count Reconciliation", donors: "Donors", thanks: "Thank-you", reports: "Contribution Reports", statements: "Statements", settings: "Finance settings", categories: "Offering categories", covenant: "Covenant Partners", access: "Finance Team Access" } as Record<string, string>)[section] ?? "Finance";
}

function subtitleFor(section: string) {
  return ({ record: "One gift at a time", count: "Two counters, one fund at a time", activity: "Every gift, one list", reports: "Church-wide contributions for the selected period", reconciliation: "Stripe and Anedot fees, proceeds, and payouts", "giving-reconciliation": "Zelle and Cash App email notices", "service-counts/reconciliation": "Physical offering counts for this period", statements: "Drafts stay here until Finance approves them. Nothing is sent automatically.", donors: "One row for each person", covenant: "Building together. Advancing the vision.", access: "Who can open the Finance Workspace" } as Record<string, string>)[section] ?? "Finance team";
}

type CountChoice = {
  id: string;
  serviceDate: string;
  serviceKey: string;
  status: string;
  countedByName?: string;
  discrepancyNotes?: string | null;
  lines?: { fundKey: string; method: string; amountCents: number }[];
};
type IntentChoice = {
  id: string;
  amount: number;
  methodKey: string;
  fund?: string;
  userId: string;
  member?: { name: string; displayName?: string | null; email: string; phone?: string | null } | null;
};
type GiftAllocation = { fundKey: string; amountCents: number };
type GiftRow = { id: string; donorName: string; method: string; fundKey?: string; amountCents: number; userId?: string | null; donorEmail?: string | null; donorKey?: string | null; givenOn?: string; occurredAt?: string; status?: string; allocations?: GiftAllocation[] };
type SavedGift = {
  id: string;
  donorName: string;
  donorEmail: string | null;
  donorPhone: string | null;
  userId: string | null;
  amountCents: number;
  method: string;
  givenOn: string;
  status: string;
  fundKey: string;
  allocations?: GiftAllocation[];
  acknowledgments?: { id: string; channel: string; status: string }[];
};
type ReportShape = {
  start?: string;
  end?: string;
  grossCents?: number;
  feeCents?: number;
  processorFeesUnrecorded?: number;
  coveredFeeCents?: number;
  additionalDonorPaidCents?: number;
  additionalDonorPaidUnrecorded?: number;
  donorFeeAppliedCents?: number;
  donorFeeAppliedUnrecorded?: number;
  excessDonorFeeCoverageCents?: number;
  excessDonorFeeCoverageUnrecorded?: number;
  churchFeesUnavailable?: boolean;
  churchPaidFeeCents?: number | null;
  churchFeesUnrecorded?: number;
  adjustmentCents?: number | null;
  adjustmentsUnrecorded?: number;
  bankSettlementCents?: number | null;
  payoutsMatched?: number | null;
  refundCents?: number;
  netCents?: number;
  netProcessorProceedsCents?: number | null;
  netProcessorProceedsUnrecorded?: number;
  onlineCount?: number;
  namedCents?: number;
  anonymousCents?: number;
  statementNote?: string;
  reconciliation?: string;
  byFund?: Record<string, number>;
};

type ActivityRow = {
  id: string;
  donorName: string;
  donorEmail?: string | null;
  method: string;
  amountCents: number;
  chargedCents: number;
  coveredFeeCents: number;
  withheldFeeCents: number;
  refundCents: number;
  netCents: number;
  churchFeeKnown?: boolean;
  churchAbsorbedFeeCents?: number | null;
  netProceedsCents?: number | null;
  processorFeeCents?: number | null;
  additionalDonorPaidCents?: number | null;
  donorFeeAppliedCents?: number | null;
  excessDonorFeeCoverageCents?: number | null;
  adjustmentCents?: number | null;
  payoutStatus?: string | null;
  status: "pending" | "verified" | "reversed";
  givenOn: string;
  occurredAt?: string;
  paymentSource?: string | null;
  reference?: string | null;
  allocations: GiftAllocation[];
  history: { label: string; at: string }[];
};

function sampleActivity(): ActivityRow[] {
  return [
    {
      id: "activity-tithe",
      donorName: "Ada Mensah",
      donorEmail: "ada@example.com",
      method: "anedot",
      amountCents: 100,
      chargedCents: 134,
      coveredFeeCents: 34,
      withheldFeeCents: 0,
      refundCents: 0,
      netCents: 100,
      additionalDonorPaidCents: 34,
      processorFeeCents: 34,
      donorFeeAppliedCents: 34,
      churchAbsorbedFeeCents: 0,
      excessDonorFeeCoverageCents: 0,
      adjustmentCents: null,
      netProceedsCents: 100,
      status: "verified",
      givenOn: "2026-12-07",
      reference: "d-sample-tithe",
      allocations: [{ fundKey: "tithe", amountCents: 100 }],
      occurredAt: "2026-12-07T23:26:14.000Z",
      paymentSource: "credit_card",
      churchFeeKnown: true,
      history: [{ label: "donation completed", at: "2026-12-07T23:26:14.000Z" }],
    },
    {
      id: "activity-card",
      donorName: "Guest donor",
      method: "stripe",
      amountCents: 22400,
      chargedCents: 22400,
      coveredFeeCents: 0,
      withheldFeeCents: 0,
      refundCents: 0,
      netCents: 22400,
      churchFeeKnown: false,
      status: "verified",
      givenOn: "2026-12-07",
      occurredAt: "2026-12-07T23:07:00.000Z",
      reference: "cs_live_a0FcCIazvwSAMPLE224",
      allocations: [{ fundKey: "tithe", amountCents: 22400 }],
      history: [{ label: "Gift recorded", at: "2026-12-07T23:07:00.000Z" }],
    },
    {
      id: "activity-void",
      donorName: "Guest donor",
      donorEmail: "guest@example.com",
      method: "anedot",
      amountCents: 0,
      chargedCents: 100,
      coveredFeeCents: 0,
      withheldFeeCents: 0,
      refundCents: 100,
      netCents: 0,
      status: "reversed",
      givenOn: "2026-12-07",
      reference: "d-sample-void",
      allocations: [{ fundKey: "offering", amountCents: 100 }],
      history: [
        { label: "donation completed", at: "2026-12-07T15:34:06.000Z" },
        { label: "donation voided", at: "2026-12-07T15:34:14.000Z" },
      ],
    },
    {
      id: "g1",
      donorName: "Ada Mensah",
      donorEmail: "ada@example.com",
      method: "zelle",
      amountCents: 50000,
      chargedCents: 50000,
      coveredFeeCents: 0,
      withheldFeeCents: 0,
      refundCents: 0,
      netCents: 50000,
      status: "verified",
      givenOn: "2026-12-06",
      reference: "Zelle family",
      allocations: [{ fundKey: "tithe", amountCents: 25000 }, { fundKey: "offering", amountCents: 10000 }, { fundKey: "building", amountCents: 15000 }],
      history: [{ label: "Gift recorded", at: "2026-12-06T18:00:00.000Z" }],
    },
    {
      id: "activity-large",
      donorName: "Christopher Emmanuel Boateng-Mensah",
      method: "check",
      amountCents: 10000000,
      chargedCents: 10000000,
      coveredFeeCents: 0,
      withheldFeeCents: 0,
      refundCents: 0,
      netCents: 10000000,
      status: "verified",
      givenOn: "2026-12-02",
      reference: "Check 100000",
      allocations: [{ fundKey: "tithe", amountCents: 10000000 }],
      history: [{ label: "Gift recorded", at: "2026-12-02T18:00:00.000Z" }],
    },
  ];
}

function sampleGifts(): GiftRow[] {
  return [
    { id: "g1", donorName: "Ada Mensah", method: "zelle", fundKey: "tithe", amountCents: 50000, userId: "sample-member", givenOn: "2026-12-06", status: "verified", allocations: [{ fundKey: "tithe", amountCents: 25000 }, { fundKey: "offering", amountCents: 10000 }, { fundKey: "building", amountCents: 15000 }] },
    { id: "g1b", donorName: "Ada Mensah", method: "cash", fundKey: "tithe", amountCents: 1000, userId: "sample-member", givenOn: "2026-12-05", status: "verified" },
    { id: "g2", donorName: "Jordan Cole", method: "zelle", fundKey: "offering", amountCents: 7500, userId: "sample-jordan", givenOn: "2026-12-04", status: "verified" },
    { id: "g3", donorName: "Anonymous", method: "cash", fundKey: "offering", amountCents: 30000, givenOn: "2026-12-06", status: "verified" },
    { id: "g4", donorName: "Ruth Boateng", method: "check", fundKey: "missions", amountCents: 20000, givenOn: "2026-12-03", status: "verified" },
    { id: "g5", donorName: "Ada Mensah", method: "check", fundKey: "offering", amountCents: 4000, donorEmail: "guest-ada@example.com", givenOn: "2026-12-02", status: "verified" },
    { id: "g6", donorName: "Alexandria-Grace Nkrumah-Boateng", method: "check", fundKey: "building", amountCents: 125000000, givenOn: "2026-11-02", status: "verified" },
    { id: "g7", donorName: "Ruth Boateng", method: "cash", fundKey: "offering", amountCents: 2500, givenOn: "2026-10-01", status: "verified" },
  ];
}

function sampleReport(): ReportShape {
  return {
    start: "2026-11-30",
    end: "2026-12-06",
    grossCents: 80000,
    namedCents: 50000,
    anonymousCents: 30000,
    feeCents: 120,
    processorFeesUnrecorded: 0,
    additionalDonorPaidCents: 0,
    additionalDonorPaidUnrecorded: 0,
    donorFeeAppliedCents: 0,
    donorFeeAppliedUnrecorded: 0,
    excessDonorFeeCoverageCents: 0,
    excessDonorFeeCoverageUnrecorded: 0,
    churchPaidFeeCents: 120,
    churchFeesUnrecorded: 0,
    adjustmentCents: null,
    adjustmentsUnrecorded: 1,
    onlineCount: 1,
    netProcessorProceedsCents: null,
    netProcessorProceedsUnrecorded: 1,
    payoutsMatched: 0,
    refundCents: 500,
    netCents: 79500,
    reconciliation: "approved",
    byFund: { offering: 50000, tithe: 22000, missions: 8000, building: 0 },
    statementNote: "These totals are contributions and processor adjustments. They are not a complete accounting statement.",
  };
}

function sampleData(section: string): Record<string, unknown> {
  if (section === "pending") return { contributions: sampleGifts().slice(0, 2), intents: [{ id: "intent-1", amount: 40, methodKey: "zelle" }] };
  if (section === "activity") return { transactions: sampleActivity() };
  if (section === "donors") return { donors: sampleGifts() };
  if (section === "thanks") return { acknowledgments: [{ id: "ack-1", contributionId: "g1", channel: "in_app", status: "delivered", contribution: { donorName: "Ada Mensah" } }] };
  if (section === "access") return {
    members: [
      { userId: "sample-member", name: "Ada Mensah", email: "ada@example.com", phone: "3035550100", avatarUrl: null, label: "Finance Administrator", level: "administrator", status: "active", accessAdministrator: false },
      { userId: "sample-jordan", name: "Jordan Cole", email: "jordan@example.com", phone: null, avatarUrl: null, label: "Sunday Offering Counter", level: "counter", status: "active", accessAdministrator: false },
    ],
    events: [{ id: "audit-1", actorName: "Senior Pastor", summary: "Granted finance access for Ada Mensah: Finance Administrator", createdAt: "2026-12-06T18:00:00.000Z" }],
    canAppointAccessAdmin: true,
    canManageAccess: true,
  };
  if (section === "sheets") return {
    counts: [
      { id: "count-draft", serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "draft", countedByName: "Jordan Cole" },
      { id: "count-submitted", serviceDate: "2026-11-29", serviceKey: "sunday_celebration", status: "submitted", countedByName: "Ada Mensah" },
      { id: "count-approved", serviceDate: "2026-11-22", serviceKey: "sunday_celebration", status: "approved", countedByName: "Ruth Boateng" },
    ],
  };
  if (section === "service-counts/reconciliation") return { report: sampleReport(), isSeniorPastor: true, scope: "full", canManageAccess: true };
  if (section === "reports" || section === "reconciliation" || section === "reconcile" || section === "") return {
    pending: 2,
    recent: sampleGifts(),
    report: sampleReport(),
    counts: [{ serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "submitted" }],
    isSeniorPastor: true,
    processorStatus: { onlineGifts: 3, stripeGifts: 2, anedotGifts: 1, verifiedSettlements: 0, outstanding: 3 },
    automaticQueue: {
      counts: { automatically_reconciled: 2, awaiting_processor: 1, requires_review: 1, manually_reconciled: 40, test_transaction: 1 },
      recent: [{ id: "sample-job", givingRecordId: "sample-test", source: "stripe", status: "test_transaction", label: "Test transaction", reason: "stripe_test_reference", updatedAt: "2026-12-07T20:00:00.000Z" }],
      health: {
        enabled: true,
        lastSuccessfulRun: null,
        nextScheduledRun: "2026-12-07T20:10:00.000Z",
        pendingJobs: 1,
        failedJobs: 0,
        reviewJobs: 1,
        automaticallyReconciled: 2,
        manuallyReconciled: 40,
      },
    },
    testTransactions: [{
      givingRecordId: "sample-test",
      donorName: "Sample donor",
      givenOn: "2026-08-21",
      amountCents: 2500,
      fund: "offering",
      reason: "stripe_test_reference",
      status: "identified" as const,
      approverName: null,
      approvedAt: null,
    }],
    reconciliationSummary: { weekday: 1, hour: 8, label: "Monday at 8:00 AM America/Denver", latest: null },
    churchLegal: { ein: "82-4763392", canEdit: true, letterhead: "Shanah City Church, 380 S Potomac Street, Unit 120, Aurora, CO 80012. 720-278-3175. admin@shanahcity.org. EIN 82-4763392." },
  };
  return {
    pending: 2,
    recent: sampleGifts(),
    counts: [{ id: "count-1", serviceDate: "2026-12-06", serviceKey: "sunday_celebration", status: "submitted", countedByName: "Jordan Cole", lines: [{ fundKey: "offering", method: "cash", amountCents: 80000 }] }],
    intents: [{ id: "intent-1", amount: 40, methodKey: "zelle", fund: "tithe", userId: "sample-member", member: { name: "Ada Mensah", email: "ada@example.com" } }],
  };
}
