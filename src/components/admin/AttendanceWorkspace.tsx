"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Dashboard = {
  level: "full" | "manage" | "ministry";
  canManage: boolean;
  canGrant: boolean;
  dateKey: string;
  status: "open" | "scheduled" | "closed";
  checkedIn: number;
  previousCheckedIn: number;
  firstTimeVisitors: number;
  open: { key: string; label: string }[];
  services: { key: string; label: string; weekday: number; opens: string; closes: string; enabled: boolean; startMinutes: number; endMinutes: number }[];
  laterToday: { key: string; label: string; opens: string }[];
  scheduled: { id: string; label: string; dateKey: string; opensAt: string; closesAt: string }[];
  recent: { id: string; name: string; avatarUrl: string | null; serviceKey: string; serviceDateKey: string; checkedInAt: string; source: string }[];
  difficulties: { id: string; name: string; label: string; updatedAt: string }[];
  weekly: { start: string; end: string; count: number }[];
  monthly: { month: string; count: number }[];
  audits: { id: string; actorName: string; summary: string; createdAt: string }[];
  groups: { id: string; name: string }[];
};

type Member = { id: string; name: string; email: string | null; phone: string | null; avatarUrl: string | null };

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function statusClass(status: string) {
  if (status === "open") return "bg-sage-100 text-sage-800 dark:bg-sage-900/40 dark:text-sage-100";
  if (status === "scheduled") return "bg-gold-100 text-night-900 dark:bg-gold-900/30 dark:text-gold-100";
  return "bg-night-900/10 text-night-700 dark:bg-white/10 dark:text-sand-200";
}

export function AttendanceWorkspace() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Member | null>(null);
  const [reason, setReason] = useState("");
  const [serviceKey, setServiceKey] = useState("sunday");
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [period, setPeriod] = useState("week");
  const [quietDays, setQuietDays] = useState("30");
  const [groupId, setGroupId] = useState("");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [reportService, setReportService] = useState("");
  const [reportMember, setReportMember] = useState<Member | null>(null);
  const [reportQuery, setReportQuery] = useState("");
  const [reportMatches, setReportMatches] = useState<Member[]>([]);

  async function load() {
    const response = await fetch("/api/admin/attendance?view=dashboard", { cache: "no-store" });
    const body = await response.json();
    if (response.status === 401 || response.status === 403) {
      window.location.assign("/");
      return;
    }
    if (!response.ok) {
      setError(body.error || "Attendance could not be loaded.");
      return;
    }
    setData(body as Dashboard);
    setError("");
  }

  useEffect(() => { void load(); }, []);

  async function post(body: Record<string, unknown>) {
    const response = await fetch("/api/admin/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      window.location.assign("/");
      return null;
    }
    if (!response.ok) {
      setNotice(payload.error || "Request failed.");
      return null;
    }
    setNotice("Saved.");
    await load();
    return payload;
  }

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1 || selected) {
      setMembers([]);
      return;
    }
    const handle = setTimeout(() => {
      void fetch(`/api/admin/attendance?view=members&q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((body) => setMembers((body.members ?? []) as Member[]))
        .catch(() => setMembers([]));
    }, 200);
    return () => clearTimeout(handle);
  }, [query, selected]);

  useEffect(() => {
    const q = reportQuery.trim();
    if (q.length < 1 || reportMember) {
      setReportMatches([]);
      return;
    }
    const handle = setTimeout(() => {
      void fetch(`/api/admin/attendance?view=members&q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((body) => setReportMatches((body.members ?? []) as Member[]))
        .catch(() => setReportMatches([]));
    }, 200);
    return () => clearTimeout(handle);
  }, [reportQuery, reportMember]);

  async function loadReport() {
    const params = new URLSearchParams({ view: "report", period, quietDays, anchor: data?.dateKey || "" });
    if (groupId) params.set("groupId", groupId);
    if (period === "custom") {
      if (rangeStart) params.set("start", rangeStart);
      if (rangeEnd) params.set("end", rangeEnd);
    }
    if (reportService) params.set("service", reportService);
    if (reportMember) params.set("userId", reportMember.id);
    const response = await fetch(`/api/admin/attendance?${params}`, { cache: "no-store" });
    const body = await response.json();
    if (response.ok) setReport(body);
    else setNotice(body.error || "Report failed.");
  }

  const maxWeek = Math.max(1, ...(data?.weekly.map((row) => row.count) ?? [1]));

  return (
    <div className="mx-auto max-w-5xl px-4 pb-28 sm:px-6">
      <div className="sticky top-[var(--app-mobile-header-offset,60px)] z-30 -mx-4 mb-5 border-b border-night-900/10 bg-[#f8f7f4]/95 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#1b1409]/95 lg:top-0">
        <Link href="/admin" className="inline-flex min-h-11 items-center text-base font-semibold text-night-900 dark:text-sand-50">‹ Back to admin</Link>
      </div>
      <header className="mb-6">
        <p className="text-sm font-semibold text-clay-700 dark:text-gold-300">Attendance</p>
        <h1 className="mt-1 font-display text-3xl text-night-900 dark:text-sand-50">Attendance management</h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-night-700 dark:text-sand-200">Recorded check-ins for worship and enabled church events. A missing check-in is not a record of absence.</p>
      </header>
      {error ? <p className="mb-4 rounded-2xl bg-clay-100 px-4 py-3 text-base text-clay-800" role="alert">{error}</p> : null}
      {notice ? <p className="mb-4 rounded-2xl bg-sand-100 px-4 py-3 text-base text-night-800 dark:bg-white/10 dark:text-sand-100" role="status">{notice}</p> : null}

      {data ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Today">
            <Summary label="Check-in" value={data.status === "open" ? "Open" : data.status === "scheduled" ? "Scheduled" : "Closed"} tone={data.status} />
            <Summary label="Checked in today" value={String(data.checkedIn)} />
            <Summary label="Previous equivalent service" value={String(data.previousCheckedIn)} />
            <Summary label="First-time visitors" value={String(data.firstTimeVisitors)} />
          </section>
          <p className="mt-3 text-sm text-night-600 dark:text-sand-300">
            {data.open.length ? `Open now: ${data.open.map((item) => item.label).join(", ")}` : data.laterToday.length ? `Next today: ${data.laterToday.map((item) => `${item.label} at ${item.opens}`).join(", ")}` : "No check-in window is open."}
          </p>

          <section className="mt-8">
            <h2 className="font-display text-2xl text-night-900 dark:text-sand-50">This week and recent months</h2>
            <div className="mt-4 space-y-2">
              {data.weekly.map((week) => (
                <div key={week.start} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3 text-sm">
                  <span className="text-night-600 dark:text-sand-300">{week.start.slice(5)}</span>
                  <span className="h-3 rounded-full bg-night-900/10 dark:bg-white/10"><span className="block h-3 rounded-full bg-night-800 dark:bg-gold-400" style={{ width: `${Math.round((week.count / maxWeek) * 100)}%` }} /></span>
                  <span className="text-right font-semibold text-night-900 dark:text-sand-50">{week.count}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {data.monthly.map((month) => (
                <p key={month.month} className="rounded-full bg-white px-3 py-2 text-sm text-night-800 ring-1 ring-night-900/10 dark:bg-white/5 dark:text-sand-100 dark:ring-white/10">{month.month} {month.count}</p>
              ))}
            </div>
          </section>

          <section className="mt-8 grid gap-4 lg:grid-cols-2">
            <article className="rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
              <h2 className="font-display text-xl text-night-900 dark:text-sand-50">Recent check-ins</h2>
              {data.recent.length ? data.recent.map((row) => (
                <div key={row.id} className="mt-3 flex items-center gap-3">
                  <Face name={row.name} avatarUrl={row.avatarUrl} />
                  <div>
                    <p className="font-semibold text-night-900 dark:text-sand-50">{row.name}</p>
                    <p className="text-sm text-night-600 dark:text-sand-300">{row.serviceDateKey} {row.source === "manual" ? "Manual entry" : "Location verified"}</p>
                  </div>
                </div>
              )) : <p className="mt-3 text-base text-night-600 dark:text-sand-300">No check-ins recorded yet.</p>}
            </article>
            <article className="rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
              <h2 className="font-display text-xl text-night-900 dark:text-sand-50">Check-in difficulties</h2>
              {data.difficulties.length ? data.difficulties.map((row) => (
                <p key={row.id} className="mt-3 text-base text-night-800 dark:text-sand-100"><strong>{row.name}</strong><br />{row.label}</p>
              )) : <p className="mt-3 text-base text-night-600 dark:text-sand-300">No difficulties recorded today.</p>}
            </article>
          </section>

          {data.canManage ? (
            <section className="mt-8 rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
              <h2 className="font-display text-2xl text-night-900 dark:text-sand-50">Service check-in</h2>
              <div className="mt-4 space-y-4">
                {data.services.filter((service) => service.key === "sunday" || service.key === "friday").map((service) => (
                  <div key={service.key} className="rounded-2xl border border-night-900/10 p-4 dark:border-white/10">
                    <p className="text-lg font-semibold text-night-900 dark:text-sand-50">{service.label}</p>
                    <p className="text-sm text-night-600 dark:text-sand-300">{WEEKDAYS[service.weekday]} {service.opens} to {service.closes}. {service.enabled ? "Enabled" : "Disabled"}</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      <button type="button" className="min-h-12 rounded-2xl bg-night-900 px-3 text-base font-semibold text-sand-50" onClick={() => void post({ action: "open", serviceKey: service.key })}>Open now</button>
                      <button type="button" className="min-h-12 rounded-2xl border border-night-900/15 px-3 text-base font-semibold text-night-900 dark:text-sand-50" onClick={() => void post({ action: "close", serviceKey: service.key })}>Close now</button>
                      <button type="button" className="min-h-12 rounded-2xl border border-night-900/15 px-3 text-base font-semibold text-night-900 dark:text-sand-50" onClick={() => void post({ action: "extend", serviceKey: service.key, minutes: 30 })}>Extend 30 min</button>
                    </div>
                    <ServiceEditor service={service} onSave={(body) => void post(body)} />
                  </div>
                ))}
              </div>
              <form className="mt-5 grid gap-3" onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void post({ action: "schedule", serviceKey: String(form.get("serviceKey")), label: String(form.get("label")), dateKey: String(form.get("dateKey")), open: String(form.get("open")), close: String(form.get("close")) });
              }}>
                <h3 className="text-lg font-semibold text-night-900 dark:text-sand-50">Schedule a window</h3>
                <input name="label" placeholder="Service name" className="min-h-12 rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                <input name="dateKey" type="date" required className="min-h-12 rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input name="open" type="time" required className="min-h-12 rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                  <input name="close" type="time" required className="min-h-12 rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                </div>
                <input name="serviceKey" type="hidden" value="scheduled" />
                <button className="min-h-12 rounded-2xl bg-night-900 px-4 text-base font-semibold text-sand-50" type="submit">Save schedule</button>
              </form>
              {data.scheduled.length ? <div className="mt-4 space-y-2">{data.scheduled.map((session) => <p key={session.id} className="text-sm text-night-700 dark:text-sand-200">{session.dateKey} {session.label}</p>)}</div> : null}
            </section>
          ) : null}

          {data.canManage ? (
            <section className="mt-8 rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
              <h2 className="font-display text-2xl text-night-900 dark:text-sand-50">Manual check-in</h2>
              <p className="mt-2 text-base text-night-700 dark:text-sand-200">For a member who cannot check in on their phone. This is recorded as a manual entry and does not verify location.</p>
              {selected ? (
                <div className="mt-4 flex items-center gap-3">
                  <Face name={selected.name} avatarUrl={selected.avatarUrl} />
                  <div>
                    <p className="font-semibold text-night-900 dark:text-sand-50">{selected.name}</p>
                    <p className="text-sm text-night-600 dark:text-sand-300">{selected.email || "Email unavailable"}</p>
                    <p className="text-sm text-night-600 dark:text-sand-300">{selected.phone || "Phone unavailable"}</p>
                    <button type="button" className="mt-1 text-sm font-semibold underline" onClick={() => setSelected(null)}>Change member</button>
                  </div>
                </div>
              ) : (
                <label className="mt-4 block text-base text-night-800 dark:text-sand-100">Find a member
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="First name, last name, email, or phone" className="mt-2 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                </label>
              )}
              <div className="mt-3 space-y-2">
                {members.map((member) => (
                  <button type="button" key={member.id} className="flex min-h-12 w-full items-center gap-3 text-left" onClick={() => { setSelected(member); setQuery(""); }}>
                    <Face name={member.name} avatarUrl={member.avatarUrl} />
                    <span className="font-semibold text-night-900 dark:text-sand-50">{member.name}</span>
                  </button>
                ))}
              </div>
              <label className="mt-3 block text-base">Service
                <select value={serviceKey} onChange={(event) => setServiceKey(event.target.value)} className="mt-2 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-night-900 dark:text-sand-50">
                  {data.services.map((service) => <option key={service.key} value={service.key}>{service.label}</option>)}
                  {data.open.filter((item) => item.key.startsWith("event:")).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                </select>
              </label>
              <label className="mt-3 block text-base">Reason
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} className="mt-2 w-full rounded-2xl border border-night-900/10 px-3 py-3 text-base dark:bg-transparent dark:text-sand-50" />
              </label>
              <button type="button" className="mt-3 min-h-12 w-full rounded-2xl bg-night-900 px-4 text-base font-semibold text-sand-50" disabled={!selected} onClick={() => selected && void post({ action: "manual-check-in", userId: selected.id, serviceKey, reason }).then(() => { setSelected(null); setReason(""); })}>Record manual check-in</button>
            </section>
          ) : null}

          <section className="mt-8 rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
            <h2 className="font-display text-2xl text-night-900 dark:text-sand-50">Reports</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>Range
                <select value={period} onChange={(event) => setPeriod(event.target.value)} className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-night-900 dark:text-sand-50">
                  <option value="service">This service day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="quarter">Quarter</option>
                  <option value="year">Year</option>
                  <option value="custom">Custom dates</option>
                </select>
              </label>
              <label>Ministry
                <select value={groupId} onChange={(event) => setGroupId(event.target.value)} className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-night-900 dark:text-sand-50">
                  <option value="">All authorized people</option>
                  {data.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
              </label>
              <label>Service
                <select value={reportService} onChange={(event) => setReportService(event.target.value)} className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-night-900 dark:text-sand-50">
                  <option value="">All services</option>
                  {data.services.map((service) => <option key={service.key} value={service.key}>{service.label}</option>)}
                </select>
              </label>
              <label>No check-in for days
                <input value={quietDays} onChange={(event) => setQuietDays(event.target.value)} inputMode="numeric" className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
              </label>
              {period === "custom" ? (
                <>
                  <label>From
                    <input type="date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                  </label>
                  <label>To
                    <input type="date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                  </label>
                </>
              ) : null}
              <label className="sm:col-span-2">Member
                {reportMember ? (
                  <span className="mt-1 flex min-h-12 items-center justify-between rounded-2xl border border-night-900/10 px-3 text-base">
                    {reportMember.name}
                    <button type="button" className="font-semibold underline" onClick={() => setReportMember(null)}>Clear</button>
                  </span>
                ) : (
                  <input value={reportQuery} onChange={(event) => setReportQuery(event.target.value)} placeholder="Search a member" className="mt-1 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
                )}
              </label>
              {reportMatches.map((member) => (
                <button type="button" key={member.id} className="min-h-12 text-left font-semibold text-night-900 dark:text-sand-50" onClick={() => { setReportMember(member); setReportQuery(""); setReportMatches([]); }}>{member.name}</button>
              ))}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button type="button" className="min-h-12 rounded-2xl bg-night-900 text-base font-semibold text-sand-50" onClick={() => void loadReport()}>Show report</button>
              <a className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-night-900/15 text-base font-semibold text-night-900 dark:text-sand-50" href={`/api/admin/attendance?view=export&period=${encodeURIComponent(period)}&quietDays=${encodeURIComponent(quietDays)}${groupId ? `&groupId=${encodeURIComponent(groupId)}` : ""}${reportService ? `&service=${encodeURIComponent(reportService)}` : ""}${reportMember ? `&userId=${encodeURIComponent(reportMember.id)}` : ""}${period === "custom" && rangeStart ? `&start=${encodeURIComponent(rangeStart)}` : ""}${period === "custom" && rangeEnd ? `&end=${encodeURIComponent(rangeEnd)}` : ""}`}>Export CSV</a>
            </div>
            {report ? <ReportView report={report} /> : null}
          </section>

          {data.audits.length ? (
            <section className="mt-8">
              <h2 className="font-display text-2xl text-night-900 dark:text-sand-50">Audit history</h2>
              {data.audits.map((row) => <p key={row.id} className="mt-3 text-base text-night-800 dark:text-sand-100"><strong>{row.actorName}</strong><br />{row.summary}</p>)}
            </section>
          ) : null}

          {data.canGrant ? <AccessGrant onSave={post} /> : null}
        </>
      ) : !error ? <p className="text-base text-night-600">Loading attendance records</p> : null}
    </div>
  );
}

function Summary({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <article className="rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
      <p className="text-sm text-night-600 dark:text-sand-300">{label}</p>
      {tone ? <p className={`mt-2 inline-flex min-h-8 items-center rounded-full px-3 text-sm font-semibold ${statusClass(tone)}`}>{value}</p> : <p className="mt-2 font-display text-3xl text-night-900 dark:text-sand-50">{value}</p>}
    </article>
  );
}

function Face({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  if (avatarUrl && (avatarUrl.startsWith("/") || avatarUrl.startsWith("https://"))) {
    return <img src={avatarUrl} alt="" className="h-12 w-12 rounded-full object-cover" />;
  }
  const letters = name.split(" ").slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();
  return <span className="grid h-12 w-12 place-items-center rounded-full bg-sand-200 text-sm font-semibold text-night-900 dark:bg-white/10 dark:text-sand-50">{letters}</span>;
}

function ServiceEditor({ service, onSave }: { service: Dashboard["services"][number]; onSave: (body: Record<string, unknown>) => void }) {
  const [start, setStart] = useState(minutesToInput(service.startMinutes));
  const [end, setEnd] = useState(minutesToInput(service.endMinutes));
  const [enabled, setEnabled] = useState(service.enabled);
  return (
    <form className="mt-3 grid gap-2" onSubmit={(event) => { event.preventDefault(); onSave({ action: "save-service", key: service.key, label: service.label, weekday: service.weekday, start, end, enabled }); }}>
      <div className="grid gap-2 sm:grid-cols-2">
        <input type="time" value={start} onChange={(event) => setStart(event.target.value)} className="min-h-12 rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
        <input type="time" value={end} onChange={(event) => setEnd(event.target.value)} className="min-h-12 rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
      </div>
      <label className="flex min-h-12 items-center gap-3 text-base"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Attendance enabled for this service</label>
      <button type="submit" className="min-h-12 rounded-2xl border border-night-900/15 text-base font-semibold text-night-900 dark:text-sand-50">Save recurring schedule</button>
    </form>
  );
}

function minutesToInput(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function ReportView({ report }: { report: Record<string, unknown> }) {
  const regular = (report.regular as { userId: string; name: string; count: number }[]) ?? [];
  const quiet = (report.noRecentCheckIn as { userId: string; name: string }[]) ?? [];
  return (
    <div className="mt-4 text-base text-night-800 dark:text-sand-100">
      <p>{String(report.recorded ?? 0)} recorded check-ins. {String(report.unique ?? 0)} people.</p>
      <p className="mt-2 text-sm text-night-600 dark:text-sand-300">{String(report.note ?? "")}</p>
      <h3 className="mt-4 font-semibold">Regular attendees</h3>
      {regular.length ? regular.map((row) => <p key={row.userId}>{row.name} {row.count}</p>) : <p>No one has three recorded services in this range.</p>}
      <h3 className="mt-4 font-semibold">No recorded check-in recently</h3>
      {quiet.length ? quiet.map((row) => <p key={row.userId}>{row.name}</p>) : <p>Everyone in this filter has a recent recorded check-in.</p>}
    </div>
  );
}

function AccessGrant({ onSave }: { onSave: (body: Record<string, unknown>) => Promise<unknown> }) {
  const [query, setQuery] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<Member | null>(null);
  const [level, setLevel] = useState("manage");
  useEffect(() => {
    const q = query.trim();
    if (!q || selected) return;
    const handle = setTimeout(() => {
      void fetch(`/api/admin/attendance?view=members&q=${encodeURIComponent(q)}`, { cache: "no-store" })
        .then((response) => response.json())
        .then((body) => setMembers((body.members ?? []) as Member[]));
    }, 200);
    return () => clearTimeout(handle);
  }, [query, selected]);
  return (
    <section className="mt-8 rounded-3xl bg-white p-4 ring-1 ring-night-900/10 dark:bg-white/5 dark:ring-white/10">
      <h2 className="font-display text-2xl text-night-900 dark:text-sand-50">Attendance access</h2>
      <p className="mt-2 text-base text-night-700 dark:text-sand-200">Only the Senior Pastor can grant this. It does not change the member&apos;s ministry role.</p>
      {selected ? <p className="mt-3 font-semibold">{selected.name} <button type="button" className="ml-2 underline" onClick={() => setSelected(null)}>Change</button></p> : (
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the directory" className="mt-3 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-transparent dark:text-sand-50" />
      )}
      {members.map((member) => <button type="button" key={member.id} className="mt-2 block min-h-12 text-left font-semibold" onClick={() => { setSelected(member); setMembers([]); }}>{member.name}</button>)}
      <select value={level} onChange={(event) => setLevel(event.target.value)} className="mt-3 min-h-12 w-full rounded-2xl border border-night-900/10 px-3 text-base dark:bg-night-900 dark:text-sand-50">
        <option value="manage">Attendance administrator</option>
        <option value="ministry">Ministry attendance</option>
        <option value="none">Remove attendance access</option>
      </select>
      <button type="button" className="mt-3 min-h-12 w-full rounded-2xl bg-night-900 text-base font-semibold text-sand-50" disabled={!selected} onClick={() => selected && void onSave({ action: "set-access", userId: selected.id, level })}>Save access</button>
    </section>
  );
}
