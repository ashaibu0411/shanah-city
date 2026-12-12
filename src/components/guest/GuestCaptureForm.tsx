"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Card } from "@/components/ui";
import { USHER_SERVICE_TIMES } from "@/lib/frontliners-types";
import { SMS_CONSENT_DISCLOSURE_TEXT } from "@/lib/sms-consent-copy";

export function GuestCaptureForm({ embedded = false, standalone = false }: { embedded?: boolean; standalone?: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [serviceTime, setServiceTime] = useState("10:00");
  const [isFirstVisit, setIsFirstVisit] = useState(true);
  const [notes, setNotes] = useState("");
  const [feedbackRating,setFeedbackRating]=useState(0);
  const [feedbackComment,setFeedbackComment]=useState("");
  const [emailConsent,setEmailConsent]=useState(false);
  const [smsConsent,setSmsConsent]=useState(false);
  const [whatsAppConsent,setWhatsAppConsent]=useState(false);
  const [contactPreference,setContactPreference]=useState("none");
  const [wantsPrayer,setWantsPrayer]=useState(false);
  const [wantsPastoralContact,setWantsPastoralContact]=useState(false);
  const [ministryInterest,setMinistryInterest]=useState("");
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    setError(null);

    const response = await fetch("/api/guests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        phone,
        visitDate,
        serviceTime,
        isFirstVisit,
        notes,
        website,
        emailConsent,smsConsent,whatsAppConsent,contactPreference,wantsPrayer,wantsPastoralContact,ministryInterest,feedbackRating,feedbackComment,
      }),
    });
    const data = await response.json();
    setLoading(false);

    if (!response.ok) {
      setError(data.error ?? "Could not submit your info. Please try again.");
      return;
    }

    setSubmitted(true);
    setMessage(data.message ?? "Thanks for connecting with us!");
    setName("");
    setEmail("");
    setPhone("");
    setVisitDate("");
    setNotes("");
    setFeedbackRating(0);setFeedbackComment("");setEmailConsent(false);setSmsConsent(false);setWhatsAppConsent(false);setContactPreference("none");setWantsPrayer(false);setWantsPastoralContact(false);setMinistryInterest("");
  }

  const fieldClass =
    "mobile-field mt-1 block w-full rounded-xl border border-night-900/15 bg-sand-100 px-3 py-2.5 text-base text-night-900 outline-none ring-night-900/5 placeholder:text-night-400 focus:border-night-900/25 focus:bg-white focus:ring-2";

  if (submitted && message) {
    const success = (
      <div className={embedded ? "text-left" : "text-center"}>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">
          Welcome
        </p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-night-900">{message}</h2>
        <p className="mt-3 text-sm text-night-600">
          Someone from our welcome team will be glad to meet you. No account needed.
        </p>
        {standalone ? (
          <button type="button" className="mt-6 rounded-xl border border-[#0b6c99] px-5 py-3 text-sm font-bold text-[#075b83]" onClick={() => setSubmitted(false)}>
            Submit another guest
          </button>
        ) : (
          <Button className="mt-6" variant="secondary" onClick={() => setSubmitted(false)}>
            Submit another guest
          </Button>
        )}
      </div>
    );
    return embedded ? success : <Card>{success}</Card>;
  }

  const form = (
    <form onSubmit={handleSubmit} className="space-y-4">
        <div className="hidden" aria-hidden="true">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </label>
        </div>

        <label className="block text-sm text-night-800">
          <span className="font-semibold">Your name</span>
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="First and last name"
            className={fieldClass}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-night-800">
            <span className="font-semibold">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className={fieldClass}
            />
          </label>
          <label className="block text-sm text-night-800">
            <span className="font-semibold">Phone</span>
            <input
              type="tel"
              required
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Best number to reach you"
              autoComplete="tel"
              className={fieldClass}
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-night-800">
            <span className="font-semibold">Visit date (optional)</span>
            <input
              type="date"
              value={visitDate}
              onChange={(event) => setVisitDate(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block text-sm text-night-800">
            <span className="font-semibold">Service time</span>
            <select
              value={serviceTime}
              onChange={(event) => setServiceTime(event.target.value)}
              className={fieldClass}
            >
              {USHER_SERVICE_TIMES.map((slot) => (
                <option key={slot.value} value={slot.value}>
                  {slot.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm text-night-800">
          <input
            type="checkbox"
            checked={isFirstVisit}
            onChange={(event) => setIsFirstVisit(event.target.checked)}
            className="rounded border-night-900/20"
          />
          <span>This is my first visit to Shanah City</span>
        </label>

        <label className="block text-sm text-night-800">
          <span className="font-semibold">Notes or prayer request (optional)</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            placeholder="Anything you'd like us to know…"
            className={fieldClass}
          />
        </label>

        <fieldset className="space-y-3 rounded-xl border border-night-900/15 p-3"><legend className="px-1 text-sm font-semibold">How can Shanah City connect with you?</legend>
        <label className="block text-sm">Preferred follow-up<select value={contactPreference} onChange={e=>setContactPreference(e.target.value)} className={fieldClass}><option value="none">A person will follow up</option><option value="email">Email</option><option value="phone">Phone call</option><option value="text">Text message</option><option value="whatsapp">WhatsApp</option></select><span className="mt-1 block text-xs text-night-600">This does not subscribe you to announcements. Text and WhatsApp still need their own checkboxes below.</span></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={wantsPrayer} onChange={e=>setWantsPrayer(e.target.checked)}/>I would like prayer</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={wantsPastoralContact} onChange={e=>setWantsPastoralContact(e.target.checked)}/>I would like a pastor to contact me</label>
        <label className="block text-sm">I'm interested in<select value={ministryInterest} onChange={e=>setMinistryInterest(e.target.value)} className={fieldClass}><option value="">Select if interested</option><option value="Men of Legacy">Men of Legacy</option><option value="Transformed Women">Transformed Women</option><option value="Young Adults">Young Adults</option><option value="Shanah Worship">Shanah Worship</option><option value="Shanah Kids">Shanah Kids</option><option value="Prayer Ministry">Prayer Ministry</option></select></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={emailConsent} onChange={e=>setEmailConsent(e.target.checked)} className="mt-1"/>I agree to receive welcome and follow-up emails from Shanah City. I can unsubscribe at any time.</label>
        <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-sm text-night-800">
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={smsConsent} onChange={e=>setSmsConsent(e.target.checked)}/><span><strong>Optional SMS updates:</strong> {SMS_CONSENT_DISCLOSURE_TEXT}</span></label>
          <p className="mt-2 pl-6 text-xs">Read our <Link href="/privacy" className="font-semibold underline">Privacy Policy</Link> and <Link href="/terms" className="font-semibold underline">Terms of Service</Link>. Leave this unchecked to continue without SMS.</p>
        </div>
        <div className="rounded-xl border border-green-200 bg-green-50/60 p-3 text-sm text-night-800">
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-1" checked={whatsAppConsent} onChange={e=>setWhatsAppConsent(e.target.checked)}/><span><strong>Optional WhatsApp updates:</strong> I separately agree to receive WhatsApp messages from Shanah City at the phone number provided about services, events, church announcements and guest follow-up. Message frequency varies. I may opt out by replying STOP or contacting the church. This consent is optional and independent of SMS consent.</span></label>
          <p className="mt-2 pl-6 text-xs">See our <Link href="/privacy" className="font-semibold underline">Privacy Policy</Link> and <Link href="/terms" className="font-semibold underline">Terms &amp; Conditions</Link>. Unchecked by default.</p>
        </div>
        </fieldset>
        <fieldset className="space-y-2 rounded-xl border border-night-900/15 p-3"><legend className="px-1 text-sm font-semibold">Optional guest experience feedback</legend><label className="block text-sm">How welcoming was your visit?<select value={feedbackRating} onChange={e=>setFeedbackRating(Number(e.target.value))} className={fieldClass}><option value={0}>Prefer not to rate</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} of 5</option>)}</select></label><label className="block text-sm">Anything we can improve?<textarea value={feedbackComment} onChange={e=>setFeedbackComment(e.target.value)} maxLength={500} rows={2} className={fieldClass}/></label></fieldset>
        {error && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        )}

        {standalone ? (
          <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#086a9c] px-7 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#08527a] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
            {loading ? "Sending…" : "Connect with us"}
          </button>
        ) : (
          <Button type="submit" disabled={loading} className="w-full sm:w-auto">
            {loading ? "Sending…" : "Connect with us"}
          </Button>
        )}

        <p className="text-xs text-night-500">
          Continue without SMS by leaving Optional SMS Consent unchecked. A phone number is for the welcome team and
          does not opt you in. No account is required.
        </p>
      </form>
  );

  return embedded ? <div className="mt-4">{form}</div> : <Card>{form}</Card>;
}
