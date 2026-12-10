"use client";

import { COMMUNICATION_TEMPLATES } from "@/lib/communications/templates";
import { warningLabel } from "@/lib/communications/spend";

export type MemberHit = { id: string; name: string; sms: boolean; initials: string; avatarUrl: string | null };
export type Review = {
  body: string;
  segments: number;
  encoding: string;
  selected: number;
  eligible: number;
  excluded: number;
  missingPhone: number;
  optedOut: number;
  estimatedCents: number;
  spentCents: number;
  reservedCents: number;
  remainingCents: number | null;
  warning: "50" | "75" | "90" | null;
  overLimit: boolean;
  limitActive: boolean;
  willSend: boolean;
  readyToSend?: boolean;
  scope?: string;
  reason: string;
};

type ComposerProps = {
  mode: "compose" | "schedule";
  role: string;
  step: number;
  setStep: (step: number) => void;
  purpose: string;
  setPurpose: (value: string) => void;
  title: string;
  setTitle: (value: string) => void;
  subject: string;
  setSubject: (value: string) => void;
  body: string;
  setBody: (value: string) => void;
  audienceKey: string;
  setAudienceKey: (value: string) => void;
  audiences: { key: string; label: string }[];
  channels: string[];
  setChannels: (value: string[]) => void;
  when: string;
  setWhen: (value: string) => void;
  memberQuery: string;
  setMemberQuery: (value: string) => void;
  memberResults: MemberHit[];
  selectedMember: { id: string; name: string } | null;
  setSelectedMember: (value: { id: string; name: string } | null) => void;
  review: Review | null;
  onReview: () => Promise<void>;
  onSave: () => void;
  onTransmit: () => void;
  confirmed: boolean;
  setConfirmed: (value: boolean) => void;
  bulkConfirmed: boolean;
  setBulkConfirmed: (value: boolean) => void;
  recurrence: string;
  setRecurrence: (value: string) => void;
  weekday: string;
  setWeekday: (value: string) => void;
  saving: boolean;
};

const STEPS = ["Purpose", "Recipients", "Message", "Preview", "Cost", "Confirm"];

function dollars(cents: number | null) {
  if (cents === null) return "No active limit";
  return `$${(cents / 100).toFixed(2)}`;
}

export function Composer(props: ComposerProps) {
  const template = COMMUNICATION_TEMPLATES.find((item) => item.key === props.purpose) ?? COMMUNICATION_TEMPLATES[2];
  const warning = warningLabel(props.review?.warning ?? null);
  async function next() {
    if (props.step === 2 && props.audienceKey === "individual" && !props.selectedMember) return;
    if (props.step === 3 && props.body.trim().length < 1) return;
    if (props.step >= 3) await props.onReview();
    props.setStep(Math.min(6, props.step + 1));
  }
  const saveLabel = props.mode === "schedule" && props.role !== "senior_pastor"
    ? "Submit for approval"
    : props.role === "ministry_leader"
      ? "Submit for approval"
      : props.mode === "schedule"
        ? "Save schedule without sending"
        : "Save draft without sending";
  return (
    <section className="comm-page">
      <h2>{props.mode === "schedule" ? "Schedule" : "Compose"}</h2>
      <p className="comm-muted">Step {props.step} of 6 · {STEPS[props.step - 1]}. Nothing is sent from this screen.</p>
      {props.step === 1 ? (
        <div className="comm-choices">
          {COMMUNICATION_TEMPLATES.map((item) => (
            <button key={item.key} type="button" className="comm-choice" aria-pressed={props.purpose === item.key} onClick={() => { props.setPurpose(item.key); if (!props.title) props.setTitle(item.title); }}>
              {item.title}
            </button>
          ))}
        </div>
      ) : null}
      {props.step === 2 ? (
        <>
          <label className="comm-field">Recipients
            <select value={props.audienceKey} onChange={(event) => props.setAudienceKey(event.target.value)}>
              {(props.audiences.length ? props.audiences : [{ key: "members", label: "All eligible church members" }]).map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </label>
          <label className="comm-field">Search members
            <input value={props.memberQuery} onChange={(event) => props.setMemberQuery(event.target.value)} placeholder="Type a name" autoComplete="off" />
          </label>
          {props.selectedMember ? <p>Selected: {props.selectedMember.name}</p> : null}
          <ul className="comm-list">
            {props.memberResults.map((person) => (
              <li key={person.id}>
                <button type="button" className="comm-person" onClick={() => { props.setSelectedMember({ id: person.id, name: person.name }); props.setAudienceKey("individual"); }}>
                  {person.avatarUrl ? <img className="comm-avatar" src={person.avatarUrl} alt="" /> : <span className="comm-avatar">{person.initials}</span>}
                  <span><strong>{person.name}</strong><small>{person.sms ? "SMS eligible" : "Not eligible for SMS"}</small></span>
                </button>
              </li>
            ))}
          </ul>
          {props.audienceKey === "individual" && !props.selectedMember ? <p className="comm-muted">Choose a member before continuing.</p> : null}
        </>
      ) : null}
      {props.step === 3 ? (
        <>
          <label className="comm-field">Internal title<input value={props.title} onChange={(event) => props.setTitle(event.target.value)} maxLength={120} /></label>
          <label className="comm-field">Subject<input value={props.subject} onChange={(event) => props.setSubject(event.target.value)} maxLength={120} /></label>
          <label className="comm-field">Message<textarea value={props.body} onChange={(event) => props.setBody(event.target.value)} rows={5} maxLength={1000} /></label>
          <button type="button" className="comm-button secondary" onClick={() => { props.setTitle(template.title); props.setSubject(template.subject); props.setBody(template.body); }}>Use approved template</button>
          <p className="comm-muted">The subject stays with email and is not inserted into the SMS.</p>
        </>
      ) : null}
      {props.step === 4 && props.review ? (
        <>
          <p className="comm-preview">{props.review.body}</p>
          <p>Encoding: {props.review.encoding}</p>
          <p>SMS segments: {props.review.segments}</p>
        </>
      ) : null}
      {props.step === 5 && props.review ? (
        <>
          <p>Eligible recipients: {props.review.eligible}</p>
          <p>Excluded recipients: {props.review.excluded}</p>
          <p>Opted out: {props.review.optedOut}</p>
          <p>Missing phone: {props.review.missingPhone}</p>
          <p>SMS segments: {props.review.segments}</p>
          <p>Estimated campaign cost: {dollars(props.review.estimatedCents)}</p>
          <p>Monthly spending: {dollars(props.review.spentCents)}</p>
          <p>Reserved for queued messages: {dollars(props.review.reservedCents)}</p>
          <p>Remaining budget: {props.review.limitActive ? dollars(props.review.remainingCents) : "No monthly limit is active"}</p>
          {warning ? <p className="comm-alert" role="status">{warning}</p> : null}
          {props.review.overLimit ? <p className="comm-alert" role="alert">This message would exceed the approved monthly SMS limit.</p> : null}
          <p className="comm-muted">The estimate includes the published message rate and a carrier-fee allowance. It is not an invoice.</p>
        </>
      ) : null}
      {props.step === 6 ? (
        <>
          <div className="comm-checks">
            {["sms", "push", "email", "whatsapp"].map((channel) => (
              <label key={channel}><input type="checkbox" checked={props.channels.includes(channel)} onChange={(event) => props.setChannels(event.target.checked ? [...props.channels, channel] : props.channels.filter((item) => item !== channel))} />{channel === "sms" ? "SMS" : channel === "push" ? "Push" : channel === "email" ? "Email" : "WhatsApp"}</label>
            ))}
          </div>
          {props.mode === "schedule" ? (
            <>
              <label className="comm-field">Schedule
                <select value={props.recurrence} onChange={(event) => { props.setWhen(""); props.setWeekday(""); props.setRecurrence(event.target.value); }}>
                  <option value="once">One time</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>
              {props.recurrence === "weekly" ? (
                <label className="comm-field">Denver weekday
                  <select value={props.weekday} onChange={(event) => props.setWeekday(event.target.value)}>
                    <option value="">Choose a weekday</option>
                    {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, index) => <option key={day} value={String(index)}>{day}</option>)}
                  </select>
                </label>
              ) : null}
              <label className="comm-field">{props.recurrence === "weekly" ? "Denver time" : "Denver date and time"}<input type={props.recurrence === "weekly" ? "time" : "datetime-local"} value={props.when} onChange={(event) => props.setWhen(event.target.value)} /></label>
            </>
          ) : null}
          {props.review ? (
            <>
              <p className="comm-preview">{props.review.body}</p>
              <p>Audience: {props.audiences.find((item) => item.key === props.audienceKey)?.label ?? props.audienceKey}</p>
              <p>Eligible recipients: {props.review.eligible}</p>
              <p>Excluded recipients: {props.review.excluded}</p>
              <p>SMS segments: {props.review.segments}</p>
              <p>Estimated total cost: {dollars(props.review.estimatedCents)}</p>
              <p>Remaining monthly budget: {props.review.limitActive ? dollars(props.review.remainingCents) : "No monthly limit is active"}</p>
              {!["individual", "members", "visitors", "parents"].includes(props.audienceKey) ? <p>Small groups are limited to 10 eligible recipients.</p> : null}
              {props.review.readyToSend === false ? <p className="comm-alert" role="alert">{props.review.reason}</p> : null}
              {props.review.scope === "bulk" || ["members", "visitors", "parents"].includes(props.audienceKey) ? (
                <label className="comm-checks"><input type="checkbox" checked={props.bulkConfirmed} onChange={(event) => props.setBulkConfirmed(event.target.checked)} />I confirm this large send: {props.review.eligible} eligible, {props.review.excluded} excluded, {dollars(props.review.estimatedCents)} estimated, {props.review.limitActive ? dollars(props.review.remainingCents) : "no active limit"} remaining.</label>
              ) : null}
              {props.mode === "schedule" ? <p>Scheduled time: {props.when || "Not chosen"} {props.recurrence === "weekly" ? "(weekly, America/Denver)" : "(America/Denver)"}</p> : null}
            </>
          ) : <p className="comm-muted">Go back one step to refresh the exact message and cost.</p>}
          <p className="comm-muted">Approval records a decision. It does not transmit the message. Messages already accepted by Twilio cannot be recalled.</p>
          {props.review?.overLimit && props.mode === "schedule" ? <p className="comm-alert" role="alert">Scheduling is blocked because the projected cost exceeds the approved limit. You can still save a draft.</p> : null}
          <label className="comm-checks"><input type="checkbox" checked={props.confirmed} onChange={(event) => props.setConfirmed(event.target.checked)} />I confirm this exact message, audience, and cost.</label>
          <button type="button" className="comm-button" disabled={props.saving || !props.confirmed || (props.review?.overLimit === true && props.mode === "schedule" && props.role === "senior_pastor")} onClick={props.onSave}>{saveLabel}</button>
          {props.role === "senior_pastor" && props.mode === "compose" ? <button type="button" className="comm-button secondary" disabled={props.saving || !props.confirmed || !props.review || props.review.readyToSend === false || ((props.review.scope === "bulk" || ["members", "visitors", "parents"].includes(props.audienceKey)) && !props.bulkConfirmed)} onClick={props.onTransmit}>Confirm and send</button> : null}
        </>
      ) : null}
      <div>
        {props.step > 1 ? <button type="button" className="comm-button secondary" onClick={() => props.setStep(props.step - 1)}>Back</button> : null}
        {props.step < 6 ? <button type="button" className="comm-button" onClick={() => void next()}>Continue</button> : null}
      </div>
    </section>
  );
}
