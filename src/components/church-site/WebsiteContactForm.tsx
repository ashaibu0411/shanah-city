"use client";

import { useState } from "react";
import {
  WEBSITE_INQUIRY_CATEGORIES,
  WEBSITE_INQUIRY_CATEGORY_LABELS,
  type WebsiteInquiryCategory,
} from "@/lib/website-inquiry-types";

const fieldClass =
  "mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 outline-none ring-[#0b6f9c]/0 transition focus:border-[#0b6f9c] focus:ring-2 focus:ring-[#0b6f9c]/25";

export function WebsiteContactForm({ initialSubject = "" }: { initialSubject?: string } = {}) {
  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState(initialSubject);
  const [category, setCategory] = useState<WebsiteInquiryCategory>("general");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/website-inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          organization,
          email,
          phone,
          subject,
          category,
          message,
          website,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not send your message.");
      }
      setSuccess(data.message || "Thank you. We received your message.");
      setFullName("");
      setOrganization("");
      setEmail("");
      setPhone("");
      setSubject("");
      setCategory("general");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your message.");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="rounded-[26px] border border-emerald-200 bg-emerald-50 p-8 text-left">
        <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-800">Message received</p>
        <p className="mt-3 font-display text-2xl font-semibold text-emerald-950">{success}</p>
        <p className="mt-2 text-sm leading-relaxed text-emerald-900/90">
          A confirmation email is on its way if email delivery is available. Our team will follow up soon.
        </p>
        <button
          type="button"
          onClick={() => setSuccess("")}
          className="mt-6 rounded-full border border-emerald-800/30 px-5 py-2.5 text-sm font-bold text-emerald-900"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="rounded-[26px] border border-slate-200 bg-white p-6 sm:p-8">
      <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#0b6f9c]">Contact form</p>
      <h2 className="mt-2 font-display text-2xl font-bold text-slate-900">Send us a message</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        All fields marked with * are required. Business and ministry inquiries are welcome.
      </p>

      <div className="hidden" aria-hidden="true">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-800 sm:col-span-2">
          Full name *
          <input required className={fieldClass} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} autoComplete="name" />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Organization
          <input className={fieldClass} value={organization} onChange={(e) => setOrganization(e.target.value)} maxLength={160} autoComplete="organization" />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Phone
          <input className={fieldClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} autoComplete="tel" />
        </label>
        <label className="block text-sm font-semibold text-slate-800 sm:col-span-2">
          Email address *
          <input required className={fieldClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" />
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Inquiry category *
          <select required className={fieldClass} value={category} onChange={(e) => setCategory(e.target.value as WebsiteInquiryCategory)}>
            {WEBSITE_INQUIRY_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {WEBSITE_INQUIRY_CATEGORY_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Subject *
          <input required className={fieldClass} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
        </label>
        <label className="block text-sm font-semibold text-slate-800 sm:col-span-2">
          Message *
          <textarea required className={`${fieldClass} min-h-[140px]`} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={8000} />
        </label>
      </div>

      {error ? <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{error}</p> : null}

      <button
        type="submit"
        disabled={loading}
        className="mt-6 min-h-12 w-full rounded-full bg-[#076797] px-6 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#065e88] disabled:opacity-60 sm:w-auto"
      >
        {loading ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}