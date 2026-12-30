"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SaveChurchContact } from "@/components/communications/SaveChurchContact";
import { Composer, type MemberHit, type Review } from "./composer";
import { sampleWhatsApp, WhatsAppInbox } from "./whatsapp-inbox";
import { PreferenceOversight, TemplateCenter, WorkflowBoard } from "./template-center";
import { WhatsAppTestHistory } from "./whatsapp-test-history";
import "./communications.css";

const SECTIONS = ["", "compose", "schedule", "audience", "templates", "history", "consent", "delivery", "usage", "settings", "sms", "push", "email", "whatsapp", "kids", "finance", "workflows", "preferences"] as const;
const DOCK = ["", "compose", "audience", "history"] as const;
const MORE = ["schedule", "templates", "workflows", "preferences", "consent", "delivery", "usage", "settings", "sms", "whatsapp", "kids", "finance", "push", "email"] as const;

type Summary = { selected: number; eligibleSms: number; optedOut: number; missingPhone: number; missingEmail: number; estimatedUsd: number };

const CHANNEL_COPY: Record<string, { name: string; short: string; detail: string }> = {
  sms: { name: "SMS", short: "Individual, group, and bulk", detail: "The Senior Pastor confirms every send. Bulk sends show the recipient count, exclusions, cost, and remaining budget." },
  push: { name: "Push notifications", short: "Existing schedules stay in place", detail: "Push schedules already in the app stay where they are. This center does not send them." },
  email: { name: "Email", short: "Existing email stays in place", detail: "Church email continues on its current path. This center does not send email." },
  whatsapp: { name: "WhatsApp", short: "Sender confirmed", detail: "The existing Shanah City WhatsApp sender is on file. A staff reply inside 24 hours needs separate WhatsApp consent. Outside that window, an approved template is required. Automated notices stay off until those templates are approved. SMS consent does not authorize WhatsApp." },
  kids: { name: "Kids Ministry", short: "App first, then consented SMS", detail: "Teachers contact parents from the Kids dashboard. The app is used first. A text goes out only when that parent accepted the current children's ministry consent, has not opted out, and the monthly limit allows it. The text does not include a child's name, medical note, or pickup code." },
  finance: { name: "Finance", short: "Thank-you and receipt", detail: "A future verified contribution can send a thank-you text with a secure receipt link when that donor has SMS consent and the monthly limit allows it. The text does not ask for another gift. Gifts already acknowledged are not texted again. Texts prepared from 9:00 PM to 8:00 AM Denver wait until morning." },
};

export default function CommunicationsWorkspace({ section, role, canApprove, canEditSettings, canManageTemplates, filter = "", sample = false }: { section: string; role: string; canApprove: boolean; canEditSettings: boolean; canManageTemplates: boolean; filter?: string; sample?: boolean }) {
  const router = useRouter();
  const [more, setMore] = useState(false);
  const [data, setData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audienceKey, setAudienceKey] = useState("members");
  const [channels, setChannels] = useState<string[]>(["sms"]);
  const [when, setWhen] = useState("");
  const [saveKey, setSaveKey] = useState("");
  const saving = useRef(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState("");
  const [step, setStep] = useState(1);
  const [purpose, setPurpose] = useState("announcement");
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<MemberHit[]>([]);
  const [selectedMember, setSelectedMember] = useState<{ id: string; name: string } | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [bulkConfirmed, setBulkConfirmed] = useState(false);
  const [recurrence, setRecurrence] = useState("once");
  const [weekday, setWeekday] = useState("");
  const current = (SECTIONS as readonly string[]).includes(section) ? section : "";
  const href = (key: string) => (key ? `/admin/communications?section=${key}` : "/admin/communications");

  useLayoutEffect(() => {
    document.body.setAttribute("data-communications-workspace", "true");
    return () => document.body.removeAttribute("data-communications-workspace");
  }, []);

  useEffect(() => {
    if (sample) {
      setLoading(false);
      return;
    }
    const view = current === "delivery" ? "history" : current === "audience" || current === "templates" || current === "history" || current === "consent" || current === "usage" ? current : "overview";
    const audience = current === "audience" ? `&audience=${encodeURIComponent(audienceKey)}` : "";
    const search = current === "consent" ? `&q=${encodeURIComponent(query)}` : "";
    setLoading(true);
    void fetch(`/api/admin/communications?view=${view}${audience}${search}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => {
        setError(payload.error ?? "");
        setData(payload);
      })
      .catch(() => setError("Unable to load communications."))
      .finally(() => setLoading(false));
  }, [current, audienceKey, query, sample]);

  useEffect(() => {
    const needle = memberQuery.trim();
    if (needle.length < 1) {
      setMemberResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void fetch(`/api/admin/communications?view=search&q=${encodeURIComponent(needle)}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((payload) => setMemberResults(Array.isArray(payload.members) ? payload.members : []))
        .catch(() => setMemberResults([]));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [memberQuery]);

  async function post(action: string, extra: Record<string, unknown>) {
    setError("");
    const response = await fetch("/api/admin/communications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "Unable to save.");
    return payload;
  }

  async function campaignAction(action: "cancel" | "approve" | "pause" | "resume", id: string) {
    try {
      await post(action, { id });
      setError(action === "approve" ? "Approved. Approval does not send the message." : action === "pause" ? "Schedule paused. It will not be submitted." : action === "resume" ? "Schedule resumed. It will not be submitted." : "Cancelled before it could be submitted.");
      setData((currentData) => ({
        ...currentData,
        recentCampaigns: Array.isArray(currentData.recentCampaigns)
          ? (currentData.recentCampaigns as { id: string; status: string; scheduledFor?: string | null }[]).map((row) => row.id === id ? { ...row, status: action === "cancel" ? "cancelled" : action === "pause" ? "paused" : action === "resume" ? "scheduled" : row.scheduledFor ? "scheduled" : "draft" } : row)
          : currentData.recentCampaigns,
        campaigns: Array.isArray(currentData.campaigns)
          ? (currentData.campaigns as { id: string; status: string; scheduledFor?: string | null }[]).map((row) => row.id === id ? { ...row, status: action === "cancel" ? "cancelled" : action === "pause" ? "paused" : action === "resume" ? "scheduled" : row.scheduledFor ? "scheduled" : "draft" } : row)
          : currentData.campaigns,
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update the message.");
    }
  }

  function savePrepared(transmit: boolean) {
    if (saving.current) return;
    if (transmit && !confirmed) return;
    if (current === "schedule" && recurrence === "weekly" && weekday === "") {
      setError("Choose a weekday. No service reminder is created automatically.");
      return;
    }
    const key = saveKey || crypto.randomUUID();
    if (!saveKey) setSaveKey(key);
    saving.current = true;
    const payload = {
      idempotencyKey: key,
      title: title || "Church message",
      subject,
      body,
      audienceKey,
      memberId: selectedMember?.id ?? "",
      channels,
      requestedStatus: current === "schedule" ? "scheduled" : "draft",
      scheduledFor: recurrence === "weekly" ? "" : when,
      recurrence: recurrence === "weekly" ? "weekly" : "",
      recurrenceWeekday: weekday === "" ? -1 : Number(weekday),
      recurrenceTime: recurrence === "weekly" ? when : "",
    };
    void post("save", payload).then(async (saved) => {
      if (!transmit) {
        setSaveKey("");
        setReview(null);
        setError(saved.duplicate ? "This draft was already saved." : role === "ministry_leader" || (current === "schedule" && role !== "senior_pastor") ? "Submitted for approval. It will not be sent." : "Saved. It will not be sent.");
        return;
      }
      const sent = await post("transmit", { id: saved.campaign?.id, confirm: true, confirmBulk: bulkConfirmed });
      setError(sent.willSend ? "Submitted to Twilio. A message already accepted cannot be recalled." : String(sent.reason ?? "Sending is disabled."));
    }).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to save.")).finally(() => { saving.current = false; });
  }

  function editCampaign(row: { title: string; subject?: string; body?: string; audienceKey?: string; scheduledFor?: string | null }) {
    setTitle(row.title);
    setSubject(row.subject ?? "");
    setBody(row.body ?? "");
    if (row.audienceKey) setAudienceKey(row.audienceKey);
    setWhen(row.scheduledFor ? denverInput(row.scheduledFor) : "");
    setStep(3);
    setReview(null);
    setSaveKey("");
    router.push("/admin/communications?section=schedule");
  }

  const audiences = Array.isArray(data.audiences) ? data.audiences as { key: string; label: string }[] : [];
  const moreCurrent = more || (MORE as readonly string[]).includes(current);
  const side = [
    ["", "Overview"],
    ["compose", "Compose"],
    ["schedule", "Schedule"],
    ["audience", "Audience"],
    ["templates", "Templates"],
    ["workflows", "Workflows"],
    ["preferences", "Preferences"],
    ["whatsapp", "WhatsApp"],
    ["history", "Message history"],
    ["consent", "Consent"],
    ["delivery", "Delivery reports"],
    ["usage", "Usage"],
    ...(canEditSettings ? [["settings", "Settings"]] : []),
  ] as const;

  return (
    <div className={current === "whatsapp" ? "comm-shell is-whatsapp" : "comm-shell"}>
      <nav className="comm-side" aria-label="Communications">
        <p>Communications</p>
        {side.map(([key, label]) => (
          <Link key={key || "overview"} href={href(key)} aria-current={current === key ? "page" : undefined}>{label}</Link>
        ))}
        <Link className="comm-app-return" href="/">← Church App</Link>
      </nav>
      <div className="comm-column">
        <div className="comm-scroll">
          {current === "" ? <Dashboard href={href} data={data} loading={loading} error={error} /> : current === "whatsapp" ? null : <Link className="comm-back" href={href("")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg><span>Communications</span></Link>}
          {error && current !== "" ? <p className="comm-alert" role="alert">{error}</p> : null}
          {current === "compose" || current === "schedule" ? (
            <Composer
              mode={current === "schedule" ? "schedule" : "compose"}
              role={role}
              step={step}
              setStep={setStep}
              purpose={purpose}
              setPurpose={setPurpose}
              title={title}
              setTitle={setTitle}
              subject={subject}
              setSubject={setSubject}
              body={body}
              setBody={(value) => { setConfirmed(false); setBody(value); }}
              audienceKey={audienceKey}
              setAudienceKey={(value) => { setConfirmed(false); setAudienceKey(value); }}
              audiences={audiences}
              channels={channels}
              setChannels={setChannels}
              when={when}
              setWhen={(value) => { setConfirmed(false); setWhen(value); }}
              memberQuery={memberQuery}
              setMemberQuery={setMemberQuery}
              memberResults={memberResults}
              selectedMember={selectedMember}
              setSelectedMember={(value) => { setConfirmed(false); setSelectedMember(value); }}
              review={review}
              confirmed={confirmed}
              setConfirmed={setConfirmed}
              bulkConfirmed={bulkConfirmed}
              setBulkConfirmed={setBulkConfirmed}
              recurrence={recurrence}
              setRecurrence={setRecurrence}
              weekday={weekday}
              setWeekday={setWeekday}
              onReview={async () => {
                const payload = await post("review", { body, audienceKey, memberId: selectedMember?.id ?? "", campaignKey: saveKey || "preview" });
                setReview(payload);
              }}
              saving={saving.current}
              onSave={() => savePrepared(false)}
              onTransmit={() => savePrepared(true)}
            />
          ) : null}
          {current === "schedule" ? <><Campaigns data={data} loading={loading} canApprove={canApprove} onAction={campaignAction} onEdit={editCampaign} /><ScheduleHistory /></> : null}
          {current === "audience" ? <Audience data={data} loading={loading} audienceKey={audienceKey} onChange={setAudienceKey} /> : null}
          {current === "templates" ? <><TemplateCenter canEdit={canManageTemplates} canRunControlledTest={role === "senior_pastor"} preview={sample} /><Templates data={data} loading={loading} canEdit={canManageTemplates} onError={setError} /></> : null}
          {current === "workflows" ? <WorkflowBoard preview={sample} /> : null}
          {current === "preferences" ? <PreferenceOversight preview={sample} /> : null}
          {current === "history" || current === "delivery" ? <History data={data} loading={loading} canApprove={canApprove} onAction={campaignAction} onEdit={editCampaign} delivery={current === "delivery"} filter={filter} seniorPastor={role === "senior_pastor"} sample={sample} /> : null}
          {current === "consent" ? <Consent data={data} loading={loading} query={query} onQuery={setQuery} filter={filter} /> : null}
          {current === "usage" ? <Usage data={data} loading={loading} /> : null}
          {current === "whatsapp" ? <WhatsAppInbox preview={sample ? sampleWhatsApp : undefined} /> : CHANNEL_COPY[current] ? <ChannelPage id={current} /> : null}
          {current === "settings" ? (
            <form className="comm-page" onSubmit={(event) => {
              event.preventDefault();
              void post("settings", { spendLimitCents: Number(limit) }).then(() => setError("Spending limit saved.")).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to save."));
            }}>
              <h2>Settings</h2>
              <p className="comm-muted">Role: {role}. Scheduled delivery remains off. {canApprove ? "You can approve drafts. Approval does not send them." : "You can prepare a draft and submit it for approval."}</p>
              <p className="comm-muted">A suggested starting budget is $25. It is not turned on until you save a limit. Enter 0 to remove an active limit.</p>
              {typeof data.spendLimitCents === "number" ? <p>Active monthly limit: ${(data.spendLimitCents / 100).toFixed(2)}</p> : <p>No monthly SMS limit is active.</p>}
              {canEditSettings ? (
                <>
                  <label className="comm-field">SMS spending limit in cents<input inputMode="numeric" value={limit} placeholder="2500" onChange={(event) => setLimit(event.target.value)} /></label>
                  <button className="comm-button" type="submit" disabled={limit.trim() === ""}>Save limit</button>
                  <p className="comm-muted">Current month: ${((Number((data.spend as { spentCents?: number } | undefined)?.spentCents ?? 0)) / 100).toFixed(2)}. Reserved: ${((Number((data.spend as { reservedCents?: number } | undefined)?.reservedCents ?? 0)) / 100).toFixed(2)}. Remaining: {(data.spend as { limitActive?: boolean; remainingCents?: number | null } | undefined)?.limitActive ? `$${((Number((data.spend as { remainingCents?: number }).remainingCents ?? 0)) / 100).toFixed(2)}` : "No active limit"}.</p>
                  {(data.spend as { warning?: string | null } | undefined)?.warning ? <p className="comm-alert" role="status">Monthly SMS spending has reached {String((data.spend as { warning?: string }).warning)}% of the approved limit.</p> : null}
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsPaused", enabled: true }).then(() => setError("Communications Center SMS is paused. Messages already accepted by Twilio cannot be recalled."))}>Pause all Communications Center SMS</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsPaused", enabled: false }).then(() => setError("Pause cleared. Sending stays off until its own flag is enabled."))}>Resume Communications Center SMS</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsIndividualDisabled", enabled: true }).then(() => setError("Individual messaging is disabled. Messages already accepted by Twilio cannot be recalled."))}>Disable individual messaging</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsGroupDisabled", enabled: true }).then(() => setError("Small-group messaging is disabled. Individual sending is unchanged."))}>Disable small-group messaging</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsBulkDisabled", enabled: true }).then(() => setError("Bulk messaging is disabled. Individual sending is unchanged."))}>Disable bulk messaging</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsScheduleDisabled", enabled: true }).then(() => setError("Scheduled messaging is disabled. Individual sending is unchanged."))}>Disable scheduled messaging</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("cancel-pending", {}).then((payload) => setError(`${payload.cancelled ?? 0} pending campaigns cancelled. ${payload.note ?? ""}`))}>Cancel pending campaigns</button>
                  <p className="comm-muted">Clearing a lock does not enable sending. Each scope still needs its own server flag. Messages already submitted to Twilio cannot reliably be recalled.</p>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsIndividualDisabled", enabled: false }).then(() => setError("Individual lock cleared. The individual flag is unchanged."))}>Allow individual messaging again</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsGroupDisabled", enabled: false }).then(() => setError("Small-group lock cleared. The group flag is unchanged."))}>Allow small-group messaging again</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsBulkDisabled", enabled: false }).then(() => setError("Bulk lock cleared. The bulk flag is unchanged."))}>Allow bulk messaging again</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsScheduleDisabled", enabled: false }).then(() => setError("Schedule lock cleared. Scheduled execution is still off."))}>Allow scheduled messaging again</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsKidsDisabled", enabled: true }).then(() => setError("Kids Ministry SMS is paused."))}>Pause Kids Ministry SMS</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsKidsDisabled", enabled: false }).then(() => setError("Kids lock cleared. A text still requires the current children's ministry consent."))}>Allow Kids Ministry SMS again</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsFinanceDisabled", enabled: true }).then(() => setError("Finance SMS is paused."))}>Pause Finance SMS</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsFinanceDisabled", enabled: false }).then(() => setError("Finance lock cleared. A text still requires SMS consent, the monthly limit, and a newly verified gift."))}>Allow Finance SMS again</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsWhatsappDisabled", enabled: true }).then(() => setError("WhatsApp replies are paused."))}>Pause WhatsApp</button>
                  <button className="comm-button secondary" type="button" onClick={() => void post("control", { key: "smsWhatsappDisabled", enabled: false }).then(() => setError("WhatsApp lock cleared. A reply still needs WhatsApp consent and an open 24-hour window."))}>Allow WhatsApp again</button>
                </>
              ) : <p className="comm-muted">The Senior Pastor sets the spending limit.</p>}
            </form>
          ) : null}
        </div>
        {more ? <button type="button" className="comm-backdrop" aria-label="Close communications menu" onClick={() => setMore(false)} /> : null}
        {more ? (
          <div className="comm-sheet">
            <Link className="comm-row" href="/" onClick={() => setMore(false)}><Icon name="church" /><span>Church App</span></Link>
            {MORE.filter((key) => key !== "settings" || canEditSettings).map((key) => (
              <Link key={key} className="comm-row" href={href(key)} onClick={() => setMore(false)}><Icon name={key} /><span>{labelFor(key)}</span></Link>
            ))}
            <SaveChurchContact variant="row" icon={<Icon name="contact" />} />
          </div>
        ) : null}
        <nav className="comm-dock" aria-label="Communications">
          <div className="comm-dock-tabs">
            {DOCK.map((key) => (
              <Link key={key || "overview"} className="comm-dock-tab" href={href(key)} aria-current={current === key && !more ? "page" : undefined} onClick={() => setMore(false)}>
                <Icon name={key || "overview"} />
                <span>{key ? labelFor(key) : "Overview"}</span>
              </Link>
            ))}
            <button type="button" className="comm-dock-tab" aria-expanded={more} aria-current={moreCurrent ? "page" : undefined} onClick={() => setMore((value) => !value)}>
              <Icon name="more" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}

function denverInput(iso: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function labelFor(key: string) {
  const labels: Record<string, string> = {
    compose: "Compose", schedule: "Schedule", audience: "Audience", templates: "Templates", workflows: "Workflows", preferences: "Preferences", history: "History",
    consent: "Consent", delivery: "Delivery", usage: "Usage", settings: "Settings", sms: "SMS", push: "App notifications", email: "Email", whatsapp: "WhatsApp", kids: "Kids", finance: "Finance",
  };
  return labels[key] ?? key;
}

function Icon({ name }: { name: string }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (name === "compose") return <svg {...common}><path d="M4 20h4l10-10-4-4L4 16z" /><path d="M13 7l4 4" /></svg>;
  if (name === "schedule") return <svg {...common}><circle cx="12" cy="12" r="8" /><path d="M12 8v5l3 2" /></svg>;
  if (name === "audience") return <svg {...common}><circle cx="9" cy="9" r="3" /><circle cx="16" cy="10" r="2" /><path d="M4 18c1-3 3-4 5-4s4 1 5 4" /><path d="M14 18c.4-1.6 1.4-2.6 3-3" /></svg>;
  if (name === "templates") return <svg {...common}><path d="M7 4h8l4 4v12H7z" /><path d="M15 4v4h4" /></svg>;
  if (name === "overview") return <svg {...common}><path d="M4 10.5 12 4l8 6.5V20H4z" /><path d="M10 20v-6h4v6" /></svg>;
  if (name === "history") return <svg {...common}><path d="M4 12a8 8 0 1 0 2-5" /><path d="M4 4v4h4" /><path d="M12 8v5l3 2" /></svg>;
  if (name === "delivery") return <svg {...common}><path d="M3 7h11v8H3z" /><path d="M14 10h4l3 3v2h-7" /><circle cx="7" cy="18" r="1.4" /><circle cx="17" cy="18" r="1.4" /></svg>;
  if (name === "more") return <svg {...common}><circle cx="6" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="18" cy="12" r="1" /></svg>;
  if (name === "consent") return <svg {...common}><path d="M12 3 6 6v5c0 4 2.5 7 6 8 3.5-1 6-4 6-8V6z" /></svg>;
  if (name === "usage") return <svg {...common}><path d="M4 19V10M10 19V5M16 19v-7M20 19H4" /></svg>;
  if (name === "settings") return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
  if (name === "contact") return <svg {...common}><circle cx="12" cy="8" r="3" /><path d="M6 19c1.2-3 3-4 6-4s4.8 1 6 4" /></svg>;
  if (name === "church") return <svg {...common}><path d="M4 20V10l8-6 8 6v10" /><path d="M10 20v-6h4v6" /></svg>;
  if (name === "sms") return <svg {...common}><path d="M5 6h14v9H8l-3 3z" /></svg>;
  if (name === "push") return <svg {...common}><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" /><path d="M10 18a2 2 0 0 0 4 0" /></svg>;
  if (name === "email") return <svg {...common}><path d="M4 6h16v12H4z" /><path d="m4 7 8 6 8-6" /></svg>;
  if (name === "whatsapp") return <svg {...common}><path d="M6 18l1.2-3A7 7 0 1 1 9 17.8z" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="8" /></svg>;
}

function Dashboard({ href, data, loading, error }: { href: (key: string) => string; data: Record<string, unknown>; loading: boolean; error: string }) {
  const deliveries = data.deliveries as Record<string, number> | undefined;
  const delivered = deliveries?.delivered ?? 0;
  const failed = (deliveries?.failed ?? 0) + (deliveries?.undelivered ?? 0);
  const optedOut = typeof data.optedOut === "number" ? data.optedOut : 0;
  const ready = !loading && !error && deliveries;
  return (
    <>
      <section className="comm-hero">
        <div className="comm-hero-top">
          <Link className="comm-app-return" href="/"><span aria-hidden="true">←</span><span>Church App</span></Link>
          <p className="comm-kicker">SHANAH CITY</p>
          <Link className="comm-icon-button" href={href("settings")} aria-label="Settings"><Icon name="settings" /></Link>
        </div>
        <h1 className="font-display">Communications</h1>
        <div className="comm-status-row">
          <span>{loading ? "Checking SMS" : data.smsConnected ? "SMS connected" : "SMS not connected"}</span>
          <span className="comm-chip">{data.transmissionEnabled ? "Sending enabled" : "Sending disabled"}</span>
        </div>
        <div className="comm-actions">
          {(["compose", "schedule", "audience", "templates"] as const).map((key) => (
            <Link key={key} className="comm-action" href={href(key)}>
              <span className="comm-orb"><Icon name={key} /></span>
              <span>{labelFor(key)}</span>
            </Link>
          ))}
        </div>
      </section>
      {error ? <p className="comm-alert" role="alert">{error}</p> : null}
      <section className="comm-panel">
        <h2 className="font-display">Messaging activity</h2>
        <p className="comm-period">{loading ? "Loading the reporting period" : String(data.periodLabel ?? "No recorded messages")}</p>
        {loading ? <p className="comm-muted" style={{ padding: "0 14px 12px" }}>Loading activity</p> : null}
        {ready ? (
          <>
            <div className="comm-stats">
              <Link className="comm-stat" href={`${href("delivery")}&filter=delivered`}><strong>{delivered}</strong><span>Delivered</span></Link>
              <Link className="comm-stat" href={`${href("delivery")}&filter=failed`}><strong>{failed}</strong><span>Failed</span></Link>
              <Link className="comm-stat" href={`${href("consent")}&filter=opted-out`}><strong>{optedOut}</strong><span>Opted out</span></Link>
            </div>
            {delivered === 0 && failed === 0 && optedOut === 0 ? <p className="comm-muted" style={{ padding: "0 14px 12px" }}>No delivery activity yet.</p> : null}
          </>
        ) : null}
      </section>
      <section className="comm-panel">
        <h2 className="font-display">Communications</h2>
        {([
          ["whatsapp", "WhatsApp inbox", "Conversations and replies"],
          ["sms", "SMS messaging", "Individual, group, and bulk"],
          ["push", "App notifications", "The church app remains first"],
          ["email", "Email communications", "Existing email stays in place"],
          ["workflows", "Automated workflows", "External sending stays off"],
          ["templates", "Message templates", "Drafts and provider status"],
          ["preferences", "Communication preferences", "No one is opted in automatically"],
          ["history", "Message history", "Sent and delivered stay separate"],
          ["usage", "Usage and costs", "Segments and estimated cost"],
          ["settings", "Settings", "Limits, pause, and resume"],
        ] as const).map(([key, label, detail]) => (
          <Link key={key} className="comm-row" href={href(key)}>
            <span className="comm-row-icon"><Icon name={key} /></span>
            <span className="comm-row-copy"><p>{label}</p><small>{detail}</small></span>
            <span className="comm-chevron" aria-hidden="true">›</span>
          </Link>
        ))}
        <SaveChurchContact variant="row" icon={<Icon name="contact" />} />
      </section>
    </>
  );
}

function ChannelPage({ id }: { id: string }) {
  const item = CHANNEL_COPY[id];
  return (
    <section className="comm-page">
      <h2>{item.name}</h2>
      <p>{item.short}</p>
      <details className="comm-note">
        <summary>How this channel works</summary>
        <p>{item.detail}</p>
      </details>
    </section>
  );
}

function Audience({ data, loading, audienceKey, onChange }: { data: Record<string, unknown>; loading: boolean; audienceKey: string; onChange: (value: string) => void }) {
  const audiences = Array.isArray(data.audiences) ? data.audiences as { key: string; label: string }[] : [];
  const summary = data.summary as Summary | undefined;
  return (
    <section className="comm-page">
      <h2>Audience</h2>
      <p className="comm-muted">Ministry enrollment is not SMS consent. People are counted once.</p>
      <label className="comm-field">Group
        <select value={audienceKey} onChange={(event) => onChange(event.target.value)}>
          {audiences.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
      </label>
      {loading ? <p>Loading audience</p> : null}
      {summary ? (
        <div>
          <p>Selected people: {summary.selected}</p>
          <p>Eligible for SMS: {summary.eligibleSms}</p>
          <p>Opted out: {summary.optedOut}</p>
          <p>Missing phone: {summary.missingPhone}</p>
          <p>Missing email: {summary.missingEmail}</p>
          <p>Estimated SMS cost at one segment each: ${summary.estimatedUsd.toFixed(4)}</p>
          <p className="comm-muted">Open Compose to see the exact message. This estimate is not a sent message.</p>
        </div>
      ) : null}
    </section>
  );
}

function Templates({ data, loading, canEdit, onError }: { data: Record<string, unknown>; loading: boolean; canEdit: boolean; onError: (value: string) => void }) {
  const templates = Array.isArray(data.templates) ? data.templates as { key: string; title: string; subject: string; body: string }[] : [];
  const [selected, setSelected] = useState(templates[0]?.key ?? "sunday");
  const signature = templates.map((item) => `${item.key}:${item.body}`).join("|");
  const current = templates.find((item) => item.key === selected) ?? templates[0];
  const [title, setTitle] = useState(current?.title ?? "");
  const [subject, setSubject] = useState(current?.subject ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  useEffect(() => {
    const next = templates.find((item) => item.key === selected) ?? templates[0];
    if (!next) return;
    setTitle(next.title);
    setSubject(next.subject);
    setBody(next.body);
  }, [selected, signature]);
  return (
    <form className="comm-page" onSubmit={(event) => {
      event.preventDefault();
      void fetch("/api/admin/communications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "template", key: selected, title, subject, body }) })
        .then((response) => response.json())
        .then((payload) => onError(payload.error ?? "Template saved."))
        .catch(() => onError("Unable to save the template."));
    }}>
      <h2>Templates</h2>
      {loading && templates.length === 0 ? <p>Loading templates</p> : null}
      <label className="comm-field">Template
        <select value={selected} onChange={(event) => setSelected(event.target.value)}>
          {templates.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
        </select>
      </label>
      <label className="comm-field">Title<input value={title} onChange={(event) => setTitle(event.target.value)} disabled={!canEdit} /></label>
      <label className="comm-field">Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} disabled={!canEdit} /></label>
      <label className="comm-field">Message<textarea rows={5} value={body} onChange={(event) => setBody(event.target.value)} disabled={!canEdit} /></label>
      {canEdit ? <button className="comm-button" type="submit">Save template</button> : <p className="comm-muted">You can use these templates. An administrator saves changes.</p>}
    </form>
  );
}

type CampaignRow = { id: string; title: string; status: string; scheduledFor: string | null; subject?: string; body?: string; audienceKey?: string; preview?: string };
type CampaignAction = "cancel" | "approve" | "pause" | "resume";

function Campaigns({ data, loading, canApprove, onAction, onEdit }: { data: Record<string, unknown>; loading: boolean; canApprove: boolean; onAction: (action: CampaignAction, id: string) => void; onEdit?: (row: CampaignRow) => void }) {
  const rows = (Array.isArray(data.recentCampaigns) ? data.recentCampaigns : Array.isArray(data.campaigns) ? data.campaigns : []) as CampaignRow[];
  return (
    <section className="comm-page">
      <h2>Prepared messages</h2>
      <p className="comm-muted">A scheduled message stays here until delivery is separately authorized. America/Denver is the only schedule clock.</p>
      {loading && rows.length === 0 ? <p>Loading prepared messages</p> : null}
      <ul className="comm-list">
        {!loading && rows.length === 0 ? <li>No prepared messages yet.</li> : rows.map((row) => (
          <li key={row.id}>
            <strong>{row.title}</strong>
            <p>Status: {row.status}</p>
            {row.preview ? <p className="comm-preview">{row.preview}</p> : null}
            {row.scheduledFor ? <p>Denver time: {new Date(row.scheduledFor).toLocaleString("en-US", { timeZone: "America/Denver" })}</p> : null}
            {row.status === "submitted" ? <p className="comm-muted">Submitted to Twilio. It cannot be recalled from here.</p> : null}
            {row.status === "draft" || row.status === "scheduled" || row.status === "pending_approval" || row.status === "paused" ? <button className="comm-button secondary" type="button" onClick={() => onAction("cancel", row.id)}>Cancel</button> : null}
            {row.status === "scheduled" ? <button className="comm-button secondary" type="button" onClick={() => onAction("pause", row.id)}>Pause</button> : null}
            {row.status === "paused" ? <button className="comm-button secondary" type="button" onClick={() => onAction("resume", row.id)}>Resume</button> : null}
            {onEdit && (row.status === "draft" || row.status === "scheduled" || row.status === "paused" || row.status === "pending_approval") ? <button className="comm-button secondary" type="button" onClick={() => onEdit(row)}>Edit</button> : null}
            {canApprove && row.status === "pending_approval" ? <button className="comm-button" type="button" onClick={() => onAction("approve", row.id)}>Approve without sending</button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function History({ data, loading, canApprove, onAction, onEdit, delivery, filter, seniorPastor, sample }: { data: Record<string, unknown>; loading: boolean; canApprove: boolean; onAction: (action: CampaignAction, id: string) => void; onEdit: (row: CampaignRow) => void; delivery: boolean; filter: string; seniorPastor: boolean; sample: boolean }) {
  const [channel, setChannel] = useState("all");
  const showSms = !seniorPastor || channel !== "whatsapp";
  const showWhatsApp = seniorPastor && channel !== "sms";
  const all = Array.isArray(data.messages) ? data.messages as { id: string; purpose: string; status: string; phone: string; messageSid: string | null; segments: number; errorCode: string | null }[] : [];
  const messages = all.filter((row) => !filter || (filter === "failed" ? row.status === "failed" || row.status === "undelivered" : row.status === filter));
  const title = filter === "delivered" ? "Delivered messages" : filter === "failed" ? "Failed messages" : delivery ? "Delivery reports" : "Message history";
  return (
    <section className="comm-page">
      <h2>{title}</h2>
      <p className="comm-muted">Sent and delivered are separate. A carrier acceptance is not delivery. Permanent failures are not retried.</p>
      {seniorPastor ? <label className="comm-field">Channel<select value={channel} onChange={(event) => setChannel(event.target.value)}>
        <option value="all">All channels</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option>
      </select></label> : null}
      {showSms && loading && messages.length === 0 ? <p>Loading messages</p> : null}
      {showWhatsApp ? <WhatsAppTestHistory filter={filter} sample={sample} /> : null}
      {showSms && ([
        ["sms", "SMS", (purpose: string) => !purpose.startsWith("kids") && !purpose.startsWith("finance") && !purpose.startsWith("whatsapp")],
        ["whatsapp", "WhatsApp", (purpose: string) => purpose.startsWith("whatsapp")],
        ["kids", "Kids Ministry", (purpose: string) => purpose.startsWith("kids")],
        ["finance", "Finance acknowledgements", (purpose: string) => purpose.startsWith("finance")],
      ] as const).map(([key, label, match]) => {
        const rows = messages.filter((row) => match(row.purpose));
        if (!rows.length) return null;
        return <div key={key}><h3>{label}</h3><ul className="comm-list">{rows.map((row) => (
          <li key={row.id}>
            <strong>{row.purpose}</strong>
            <p>Status: {row.status}</p>
            <p>Recipient: {row.phone}</p>
            <p>Provider reference: {row.messageSid ?? "Not assigned"}</p>
            <p>Segments: {row.segments}</p>
            {row.errorCode ? <p>Error: {row.errorCode}</p> : null}
          </li>
        ))}</ul></div>;
      })}
      {showSms && !loading && messages.length === 0 ? <p>No SMS messages match this report.</p> : null}
      {showSms ? <Campaigns data={data} loading={loading} canApprove={canApprove} onAction={onAction} onEdit={onEdit} /> : null}
    </section>
  );
}

function Consent({ data, loading, query, onQuery, filter }: { data: Record<string, unknown>; loading: boolean; query: string; onQuery: (value: string) => void; filter: string }) {
  const all = Array.isArray(data.records) ? data.records as { id: string; name: string; phone: string; status: string; kidsCovered?: boolean; purposes: string; source: string; consentedAt: string | null; changedAt: string | null; optOuts: string[]; renewal: string }[] : [];
  const records = filter === "opted-out" ? all.filter((row) => row.status === "Opted out") : all;
  return (
    <section className="comm-page">
      <h2>{filter === "opted-out" ? "Opted out" : "Consent and subscriptions"}</h2>
      <label className="comm-field">Search name or phone<input value={query} onChange={(event) => onQuery(event.target.value)} /></label>
      <p><a href="/sms-consent">Open the consent form</a> for a person who wants to opt in again.</p>
      {loading ? <p>Loading consent</p> : null}
      {!loading && records.length === 0 ? <p>No matching consent records.</p> : null}
      <ul className="comm-list">
        {records.map((row) => (
          <li key={row.id}>
            <strong>{row.name}</strong>
            <p>{row.phone}</p>
            <p>{row.status}</p>
            <p>{row.kidsCovered ? "Children's ministry: covered" : "Children's ministry: not on this consent"}</p>
            <p>{row.purposes}</p>
            <p>Source: {row.source}</p>
            <p>Consent date: {row.consentedAt ? new Date(row.consentedAt).toLocaleString("en-US", { timeZone: "America/Denver" }) : "None"}</p>
            <p>Latest change: {row.changedAt ? new Date(row.changedAt).toLocaleString("en-US", { timeZone: "America/Denver" }) : "None"}</p>
            <p>Opt-out history: {row.optOuts?.length ? row.optOuts.map((value) => new Date(value).toLocaleString("en-US", { timeZone: "America/Denver" })).join(", ") : "None"}</p>
            <p className="comm-muted">{row.renewal}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ScheduleHistory() {
  const [runs, setRuns] = useState<{ id: string; status: string; detail: string; createdAt: string }[]>([]);
  useEffect(() => {
    void fetch("/api/admin/communications?view=schedule-history", { cache: "no-store" })
      .then((response) => response.json())
      .then((payload) => setRuns(Array.isArray(payload.runs) ? payload.runs : []))
      .catch(() => setRuns([]));
  }, []);
  return (
    <section className="comm-page">
      <h2>Execution history</h2>
      <p className="comm-muted">Scheduled execution is off. A missed reminder is skipped instead of sent late.</p>
      <ul className="comm-list">
        {runs.length === 0 ? <li>No scheduled messages have run.</li> : runs.map((run) => (
          <li key={run.id}><strong>{run.status}</strong><p>{run.detail}</p><p>{new Date(run.createdAt).toLocaleString("en-US", { timeZone: "America/Denver" })}</p></li>
        ))}
      </ul>
    </section>
  );
}

function Usage({ data, loading }: { data: Record<string, unknown>; loading: boolean }) {
  return (
    <section className="comm-page">
      <h2>Usage and spending</h2>
      {loading && data.prepared === undefined ? <p>Loading usage</p> : null}
      <p>Prepared: {String(data.prepared ?? 0)}</p>
      <p>Queued: {String(data.queued ?? 0)}</p>
      <p>Sent: {String(data.sent ?? 0)}</p>
      <p>Delivered: {String(data.delivered ?? 0)}</p>
      <p>Undelivered: {String(data.undelivered ?? 0)}</p>
      <p>Failed: {String(data.failed ?? 0)}</p>
      <p>Suppressed: {String(data.suppressed ?? 0)}</p>
      <p>Opt-outs: {String(data.optedOut ?? 0)}</p>
      <p>SMS segments: {String(data.segments ?? 0)}</p>
      <p>Estimated provider cost: ${Number(data.estimatedUsd ?? 0).toFixed(4)}</p>
      <p>Conservative cost with carrier allowance: ${(Number(data.conservativeCents ?? 0) / 100).toFixed(2)}</p>
      <p>Monthly spending: ${(Number(data.spentCents ?? 0) / 100).toFixed(2)}</p>
      <p>Reserved for queued messages: ${(Number(data.reservedCents ?? 0) / 100).toFixed(2)}</p>
      <p>Remaining budget: {data.limitActive ? `$${(Number(data.remainingCents ?? 0) / 100).toFixed(2)}` : "No monthly limit is active. A suggested starting budget is $25."}</p>
      {data.warning === "50" || data.warning === "75" || data.warning === "90" ? <p className="comm-alert" role="status">Monthly SMS spending has reached {String(data.warning)}% of the approved limit.</p> : null}
      <p>Actual provider cost: {String(data.actualCost ?? "Not reported")}</p>
      <p className="comm-muted">{String(data.estimateNote ?? "")}</p>
      {data.byCategory && typeof data.byCategory === "object" ? (
        <div>
          <h3>By purpose</h3>
          {Object.entries(data.byCategory as Record<string, { count?: number; failed?: number; cents?: number }>).map(([key, item]) => (
            <p key={key}>{key}: {item.count ?? 0} messages, {item.failed ?? 0} failed, ${((item.cents ?? 0) / 100).toFixed(2)}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
