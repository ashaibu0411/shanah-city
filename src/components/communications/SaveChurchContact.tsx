"use client";

import { useState, type ReactNode } from "react";
import { CHURCH_DIGITAL_CONTACT } from "@/lib/communications/church-contact";
import { churchContactStatus, openChurchContact, type ChurchContactOpenResult } from "@/lib/communications/open-church-contact";

const COPY = "Save this contact so church texts and WhatsApp messages appear under SHANAH CITY. Your phone asks before it adds the contact. Nothing is saved until you confirm.";

export function SaveChurchContact({
  variant = "public",
  icon,
}: {
  variant?: "public" | "app" | "website" | "comm" | "row";
  icon?: ReactNode;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    let result: ChurchContactOpenResult = "failed";
    try {
      result = await openChurchContact();
    } catch {
      result = "failed";
    }
    setStatus(churchContactStatus(result));
    setBusy(false);
  }

  const download = (
    <a href={CHURCH_DIGITAL_CONTACT.downloadPath} download={CHURCH_DIGITAL_CONTACT.fileName}>
      Download Contact
    </a>
  );

  if (variant === "row") {
    return (
      <div>
        <button type="button" className="comm-row" onClick={() => void save()} disabled={busy}>
          {icon ? <span className="comm-row-icon">{icon}</span> : null}
          <span className="comm-row-copy">
            <p>Save Church Contact</p>
            <small>Your phone asks before adding SHANAH CITY</small>
          </span>
          <span className="comm-chevron" aria-hidden="true">›</span>
        </button>
        {status ? <p className="comm-muted" role="status">{status}</p> : null}
        <a className="comm-row" href={CHURCH_DIGITAL_CONTACT.downloadPath} download={CHURCH_DIGITAL_CONTACT.fileName}>
          <span className="comm-row-copy">
            <p>Download Contact</p>
            <small>Open SHANAH-CITY.vcf, then confirm the save</small>
          </span>
        </a>
      </div>
    );
  }

  if (variant === "comm") {
    return (
      <section className="comm-panel">
        <h2 className="font-display">Save Church Contact</h2>
        <p>{COPY}</p>
        <p className="comm-muted">Text and WhatsApp: {CHURCH_DIGITAL_CONTACT.phoneDisplay}. Church office: {CHURCH_DIGITAL_CONTACT.officeDisplay}.</p>
        <button type="button" className="comm-button" onClick={() => void save()} disabled={busy}>Save Church Contact</button>
        {status ? <p className="comm-muted" role="status">{status}</p> : null}
        <p className="comm-muted">{download}. Open SHANAH-CITY.vcf and confirm the save in your contacts app.</p>
      </section>
    );
  }

  const buttonClass = variant === "website"
    ? "mt-4 flex min-h-11 w-full items-center justify-center rounded-full bg-[#076797] px-6 text-sm font-extrabold text-white sm:w-auto"
    : variant === "app"
      ? "mt-3 flex min-h-11 w-full items-center justify-center rounded-full bg-night-950 px-4 text-sm font-semibold text-white"
      : "mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-[#10264a] px-5 text-sm font-semibold text-white sm:w-auto";
  const downloadClass = variant === "website"
    ? "mt-3 flex min-h-11 items-center text-sm font-semibold text-[#076797] underline"
    : variant === "app"
      ? "mt-3 flex min-h-11 items-center text-sm font-semibold text-night-800 underline dark:text-sand-100"
      : "mt-3 flex min-h-11 items-center text-sm font-semibold text-[#10264a] underline";

  return (
    <section className={variant === "app" ? "rounded-2xl bg-white p-4 ring-1 ring-night-900/8 dark:bg-[var(--color-surface)] dark:ring-white/10" : undefined}>
      <h2 className={variant === "website" ? "font-extrabold text-[#17191c]" : variant === "public" ? "font-display text-lg font-semibold text-[#17191c]" : "font-display text-lg font-semibold text-night-900 dark:text-sand-100"}>
        Save Church Contact
      </h2>
      <p className={variant === "website" ? "mt-1 leading-7 text-slate-600" : variant === "public" ? "mt-2 text-sm leading-relaxed text-[#667085]" : "mt-2 text-sm leading-relaxed text-night-600 dark:text-sand-300"}>
        {COPY} Text and WhatsApp use {CHURCH_DIGITAL_CONTACT.phoneDisplay}. The church office number is {CHURCH_DIGITAL_CONTACT.officeDisplay}.
      </p>
      <button type="button" className={buttonClass} onClick={() => void save()} disabled={busy}>
        {busy ? "Opening contact…" : "Save Church Contact"}
      </button>
      {status ? <p className="mt-3 text-sm" role="status">{status}</p> : null}
      <a className={downloadClass} href={CHURCH_DIGITAL_CONTACT.downloadPath} download={CHURCH_DIGITAL_CONTACT.fileName}>
        Download Contact
      </a>
      <p className={variant === "website" ? "mt-2 text-sm leading-6 text-slate-600" : "mt-2 text-sm leading-relaxed text-night-600 dark:text-sand-300"}>
        If the contact screen does not open, download SHANAH-CITY.vcf and open that file. Confirm the save in your contacts app.
      </p>
    </section>
  );
}
