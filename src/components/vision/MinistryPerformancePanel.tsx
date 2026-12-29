"use client";

import { useEffect, useState } from "react";
import { performanceCatalog, performancePath, annualActual, monthlyActual, monthLabel, submittedReports, targetComparison, type MinistryPerformance, type PerformanceValues } from "@/lib/vision-performance";

const months = Array.from({length: 12}, (_, i) => "2027-" + String(i+1).padStart(2,"0"));
const showNumber = (n: number | null) => n === null ? "Not reported" : new Intl.NumberFormat("en-US", {maximumFractionDigits: 1}).format(n);
const statusLabel = (status: string | undefined) => status === "reviewed" ? "Reviewed" : status === "submitted" ? "Submitted · awaiting review" : status === "draft" ? "Draft · not counted" : "Not submitted";
const toInputs = (values: PerformanceValues) => Object.fromEntries(Object.entries(values).map(([key,value]) => [key, String(value)]));
const toNumbers = (values: Record<string,string>) => Object.fromEntries(Object.entries(values).filter(([,value]) => value !== "").map(([key,value]) => [key, Number(value)]));

export function MinistryPerformancePanel({ initial }: { initial: MinistryPerformance }) {
  const catalog = performanceCatalog(initial.ministryKey)!;
  const api = performancePath(catalog.key, true);
  // SSR can render actionable controls before their React handlers are attached.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => { setHydrated(true); }, []);
  const [data, setData] = useState(initial);
  const [month, setMonth] = useState(months.includes(initial.currentMonth) ? initial.currentMonth : initial.currentMonth < months[0] ? months[0] : months[11]);
  const current = data.reports.find(r => r.month === month);
  const [targets, setTargets] = useState(toInputs(initial.targets.values));
  const [values, setValues] = useState(toInputs(current?.values ?? {}));
  const [summary, setSummary] = useState(current?.summary ?? "");
  const [blockers, setBlockers] = useState(current?.blockers ?? "");
  const [nextSteps, setNextSteps] = useState(current?.nextSteps ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [targetDirty, setTargetDirty] = useState(false);
  const submitted = submittedReports(data.reports);
  const eligible = months.filter(m => m <= data.currentMonth);
  const pending = submitted.filter(r => r.status === "submitted").length;
  const editing = data.canReport && month <= data.currentMonth && (!current || current.status === "draft");
  const canReview = data.isOwner && data.planStatus === "approved" && current?.status === "submitted" && month <= data.currentMonth;
  function loadMonth(next: string, source = data) {
    setMonth(next);
    const report = source.reports.find(r => r.month === next);
    setValues(toInputs(report?.values ?? {}));
    setSummary(report?.summary ?? "");
    setBlockers(report?.blockers ?? "");
    setNextSteps(report?.nextSteps ?? "");
    setDirty(false);
  }
  async function save(action: string) {
    setBusy(true); setError(""); setMessage("");
    const isTarget = action === "set-targets";
    try {
      const res = await fetch(api, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify(isTarget ? { action, values:toNumbers(targets), revision:data.targets.revision } :
          { action, month, revision:current?.revision ?? 0, values:toNumbers(values), summary:catalog.aggregateOnly?"":summary, blockers:catalog.aggregateOnly?"":blockers, nextSteps:catalog.aggregateOnly?"":nextSteps })
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Unable to save.");
      setData(result);
      if (isTarget) { setTargets(toInputs(result.targets.values)); setTargetDirty(false); }
      else loadMonth(month, result);
      setMessage(isTarget ? "Pastoral targets saved." : action === "review" ? "Monthly report reviewed." : action === "return" ? "Report returned to draft." : action === "submit" ? "Monthly report submitted for pastoral review." : "Draft saved.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save. Try again."); }
    finally { setBusy(false); }
  }
  async function refresh() {
    if ((dirty || targetDirty) && !window.confirm("Discard unsaved changes and reload the report?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const res = await fetch(api, {cache:"no-store"});
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Unable to reload.");
      setData(result); setTargets(toInputs(result.targets.values)); setTargetDirty(false); loadMonth(month, result);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to reload."); }
    finally { setBusy(false); }
  }
  return <>
    <section className="dw-panel vp-panel" aria-label="Performance overview">
      <div className="dw-heading-row"><h2>2027 performance</h2><button className="vp-secondary" type="button" onClick={refresh} disabled={!hydrated || busy}>Refresh</button></div>
      <p className="dw-muted">Manual aggregate counts from submitted and reviewed monthly reports. Missing results are not zero; targets are not a ministry growth score.</p>
      <div className="vp-summary">
        <div><span>Months reported</span><strong>{submitted.length} / 12</strong><small>{eligible.length} reporting months elapsed or underway</small></div>
        <div><span>Awaiting pastoral review</span><strong>{pending}</strong></div>
        <div><span>Reviewed</span><strong>{submitted.length-pending}</strong></div>
      </div>
      {catalog.targets.some(metric => metric.period === "annual") && <h3>Annual activity goals</h3>}
      {catalog.targets.some(metric => metric.period === "annual") && <ul className="vp-list">
        {catalog.targets.filter(metric => metric.period === "annual").map(metric => {
          const a = annualActual(data.reports, metric.key);
          const goal = data.targets.values[metric.key];
          return <li key={metric.key}>
            <div><strong>{metric.label}</strong><span className="dw-muted">{a.months} months with this measure</span></div>
            <div><strong>{showNumber(a.actual)}{goal !== undefined ? " / " + goal : ""}</strong><span className="dw-muted">{goal === undefined ? "Target not set" : a.actual === null ? "Not reported" : a.actual >= goal ? "Annual goal reached" : "Annual goal in progress"}</span></div>
          </li>;
        })}
      </ul>}
      <p className="dw-note">{catalog.targets.some(metric => metric.period === "annual") ? "Annual activity totals are not a pace forecast. " : ""}Attendance and distinct monthly participants are not added into a unique annual headcount.</p>
    </section>
    {data.isOwner && <section className="dw-panel vp-panel" aria-label="Pastoral targets">
      <h2>Set pastoral targets</h2>
      <p className="dw-muted">Suggested frequencies are proposals, not commitments. Nothing is activated until you save. Set attendance and percentage targets after checking actual baselines.</p>
      {!data.planStatus ? <p className="dw-note">Create this ministry's vision plan first.</p> : <form onSubmit={e => {e.preventDefault(); void save("set-targets");}}>
        <div className="vp-input-grid">
          {catalog.targets.map(metric => <label key={metric.key} className="vp-field">
            <span>{metric.label} ({metric.period})</span>
            <input name={"target-"+metric.key} type="number" inputMode="numeric" min="1" max={metric.max} step="1" placeholder={metric.suggestion ? "Suggested: "+metric.suggestion : "Not set"} value={targets[metric.key] ?? ""} onChange={e => {setTargets({...targets,[metric.key]:e.target.value});setTargetDirty(true);}} disabled={!hydrated || busy}/>
          </label>)}
        </div>
        <button className="vp-primary" type="submit" disabled={!hydrated || busy || !targetDirty}>Save pastoral targets</button>
      </form>}
    </section>}
    <section className="dw-panel vp-panel" aria-label="Monthly performance report">
      <div className="dw-heading-row"><h2>Monthly report</h2><span className="dw-status">{statusLabel(current?.status)}</span></div>
      <label className="vp-field vp-month"><span>Reporting month</span><select value={month} disabled={!hydrated || busy} onChange={e => {if (!dirty || window.confirm("Discard unsaved changes to this report?")) {setError("");setMessage("");loadMonth(e.target.value);}}}>{months.map(m => <option key={m} value={m}>{monthLabel(m)}{data.reports.some(r=>r.month===m&&r.status==="reviewed")?" — reviewed":data.reports.some(r=>r.month===m&&r.status==="submitted")?" — submitted":""}</option>)}</select></label>
      {month > data.currentMonth && <p className="dw-note">This reporting month has not started. Actuals cannot be recorded yet.</p>}
      {data.planStatus !== "approved" && <p className="dw-note">The ministry vision must be approved before actual results can be recorded.</p>}
      <h3>Monthly targets and actuals</h3>
      <ul className="vp-list">
        {catalog.targets.filter(m=>m.period==="monthly").map(metric=>{
          const actual = current && current.status !== "draft" ? monthlyActual(current.values,metric.key,catalog) : null;
          const goal = data.targets.values[metric.key];
          return <li key={metric.key}><div><strong>{metric.label}</strong><span className="dw-muted">{targetComparison(actual,goal)}</span></div><div><strong>{showNumber(actual)}</strong><span className="dw-muted">Target: {goal ?? "not set"}</span></div></li>;
        })}
      </ul>
      {editing ? <form onSubmit={e=>{e.preventDefault();void save("save-draft");}}>
        <h3>Record actual results</h3>
        <p className="dw-muted">Leave unknown results blank. Enter zero only for a measured zero. {catalog.aggregateOnly ? "Anonymous numeric totals only. Never enter names, contact details, care case or family information. Finance approvals and actual expenses remain in Finance." : "Enter only aggregate counts and operational notes, never names, contact details, child or family information, counseling, or safeguarding details."}</p>
        <div className="vp-input-grid">
          {catalog.fields.map(field=><label key={field.key} className="vp-field"><span>{field.label}</span><small>{field.description}</small><input name={field.key} type="number" inputMode="numeric" min="0" max={field.max} step="1" placeholder="Unknown" value={values[field.key]??""} disabled={!hydrated || busy} onChange={e=>{setValues({...values,[field.key]:e.target.value});setDirty(true);}}/></label>)}
        </div>
        {!catalog.aggregateOnly && <>
        <label className="vp-field"><span>Monthly summary</span><textarea maxLength={1500} value={summary} onChange={e=>{setSummary(e.target.value);setDirty(true);}} disabled={!hydrated || busy}/></label>
        <label className="vp-field"><span>Challenges and support needed</span><textarea maxLength={1500} value={blockers} onChange={e=>{setBlockers(e.target.value);setDirty(true);}} disabled={!hydrated || busy}/></label>
        <label className="vp-field"><span>Next steps</span><textarea maxLength={1500} value={nextSteps} onChange={e=>{setNextSteps(e.target.value);setDirty(true);}} disabled={!hydrated || busy}/></label>
        </>}
        <div className="vp-actions"><button className="vp-secondary" type="submit" disabled={!hydrated || busy || !dirty}>Save draft</button><button className="vp-primary" type="button" disabled={!hydrated || busy || (!catalog.aggregateOnly && !summary.trim()) || !Object.values(values).some(v=>v!=="")} onClick={()=>{if(window.confirm("Submit this month's results for pastoral review?"))void save("submit");}}>Submit monthly report</button></div>
      </form> : current ? <>
        <h3>Recorded figures</h3>
        <ul className="vp-list">{catalog.fields.map(field=><li key={field.key}><span>{field.label}</span><strong>{showNumber(current.values[field.key]??null)}</strong></li>)}</ul>
        {!catalog.aggregateOnly && <dl className="vp-notes"><dt>Monthly summary</dt><dd>{current.summary||"Not provided"}</dd><dt>Challenges and support needed</dt><dd>{current.blockers||"Not provided"}</dd><dt>Next steps</dt><dd>{current.nextSteps||"Not provided"}</dd></dl>}
        {canReview && <div className="vp-actions"><button className="vp-primary" disabled={!hydrated || busy} type="button" onClick={()=>void save("review")}>Mark reviewed</button><button className="vp-secondary" disabled={!hydrated || busy} type="button" onClick={()=>{if(window.confirm("Return this report to the ministry leader for revision?"))void save("return");}}>Return for revision</button></div>}
      </> : <p className="dw-empty">No report for this month.</p>}
    </section>
    <section className="dw-panel vp-panel" aria-label="Reporting history">
      <h2>Reporting history</h2>
      <ul className="vp-list">{months.map(m=><li key={m}><button className="vp-month-link" type="button" disabled={!hydrated || busy} onClick={()=>{if(!dirty||window.confirm("Discard unsaved changes to this report?")){loadMonth(m);document.querySelector('[aria-label="Monthly performance report"]')?.scrollIntoView({block:"start"});}}}>{monthLabel(m)}</button><span className="dw-muted">{m>data.currentMonth?"Upcoming":statusLabel(data.reports.find(r=>r.month===m)?.status)}</span></li>)}</ul>
    </section>
    {error && <p role="alert" className="vp-feedback vp-error">{error}</p>}
    {message && <p role="status" className="vp-feedback">{message}</p>}
  </>;
}
