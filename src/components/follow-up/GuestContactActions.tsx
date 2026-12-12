"use client";

import { useEffect, useState } from "react";

type CareProfile = {
  contactPreference: string;
  emailConsent: boolean;
  smsConsent?: boolean;
};

type GuestContactActionsBarProps = {
  guestId: string;
  phone?: string | null;
  email?: string | null;
};

export function GuestContactActionsBar({ guestId, phone, email }: GuestContactActionsBarProps) {
  const [care, setCare] = useState<CareProfile | null>(null);

  useEffect(() => {
    let active = true;
    void fetch(`/api/follow-up/care?guestId=${encodeURIComponent(guestId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (active) setCare(d.profile ?? null);
      })
      .catch(() => {
        if (active) setCare(null);
      });
    return () => {
      active = false;
    };
  }, [guestId]);

  const pref = care?.contactPreference ?? "none";
  const emailOk = Boolean(email) && care?.emailConsent === true && (pref === "email" || pref === "any");
  const smsOk = Boolean(phone) && care?.smsConsent === true && (pref === "text" || pref === "any");
  const callOk = Boolean(phone) && pref !== "email";

  const btn =
    "inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-sm font-semibold sm:flex-none sm:px-4";

  return (
    <div className="flex flex-wrap gap-2">
      {callOk ? (
        <a href={`tel:${phone}`} className={`${btn} bg-[#10264a] text-white`}>
          Call
        </a>
      ) : (
        <span className={`${btn} cursor-not-allowed bg-night-900/10 text-night-500`} title="No phone or preference">
          Call
        </span>
      )}
      {smsOk && (pref === "any" || pref === "text" || pref === "phone") ? (
        <a href={`sms:${phone}`} className={`${btn} bg-sand-100 text-night-900 dark:bg-night-800 dark:text-sand-50`}>
          Text
        </a>
      ) : (
        <span className={`${btn} cursor-not-allowed bg-night-900/5 text-night-400`} title="SMS not consented">
          Text
        </span>
      )}
      {emailOk ? (
        <a href={`mailto:${email}`} className={`${btn} bg-sand-100 text-night-900 dark:bg-night-800 dark:text-sand-50`}>
          Email
        </a>
      ) : (
        <span className={`${btn} cursor-not-allowed bg-night-900/5 text-night-400`} title="Email not consented">
          Email
        </span>
      )}
    </div>
  );
}