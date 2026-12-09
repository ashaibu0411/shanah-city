import { CHURCH_DIGITAL_CONTACT } from "@/lib/communications/church-contact";

const COPY = "Save this contact so incoming church text messages appear under SHANAH CITY on your phone. Your phone asks before it saves. This does not add the contact by itself.";

export function SaveChurchContact({ variant = "public" }: { variant?: "public" | "app" | "website" | "comm" }) {
  if (variant === "comm") {
    return (
      <section className="comm-panel">
        <h2 className="font-display">Save Church Contact</h2>
        <p>{COPY}</p>
        <p className="comm-muted">Digital messages: {CHURCH_DIGITAL_CONTACT.phoneDisplay}. The church office telephone is unchanged.</p>
        <a className="comm-button" href={CHURCH_DIGITAL_CONTACT.downloadPath}>Save Church Contact</a>
      </section>
    );
  }

  const buttonClass = variant === "website"
    ? "mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-[#076797] px-6 text-sm font-extrabold text-white"
    : variant === "app"
      ? "mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-night-950 px-4 text-sm font-semibold text-white"
      : "mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#10264a] px-5 text-sm font-semibold text-white";

  return (
    <section className={variant === "app" ? "rounded-2xl bg-white p-4 ring-1 ring-night-900/8 dark:bg-[var(--color-surface)] dark:ring-white/10" : undefined}>
      <h2 className={variant === "website" ? "font-extrabold text-[#17191c]" : variant === "public" ? "font-display text-lg font-semibold text-[#17191c]" : "font-display text-lg font-semibold text-night-900 dark:text-sand-100"}>
        Save Church Contact
      </h2>
      <p className={variant === "website" ? "mt-1 leading-7 text-slate-600" : variant === "public" ? "mt-2 text-sm leading-relaxed text-[#667085]" : "mt-2 text-sm leading-relaxed text-night-600 dark:text-sand-300"}>
        {COPY} Digital messages use {CHURCH_DIGITAL_CONTACT.phoneDisplay}.
      </p>
      <a className={buttonClass} href={CHURCH_DIGITAL_CONTACT.downloadPath}>Save Church Contact</a>
    </section>
  );
}
