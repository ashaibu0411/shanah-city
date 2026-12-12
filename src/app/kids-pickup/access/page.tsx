"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function PickupAccessForm() {
  const token = useSearchParams().get("t") ?? "";
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setCode("");
    const response = await fetch("/api/kids/pickup-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, phone }),
    });
    const payload = await response.json().catch(() => ({}));
    setLoading(false);
    if (!response.ok || !payload.securityCode) {
      setError(String(payload.error ?? "This pickup link is not valid."));
      return;
    }
    setCode(String(payload.securityCode));
  }

  return (
    <main className="mx-auto min-h-screen max-w-lg bg-[#f8f7f4] px-5 py-10 text-night-900 dark:bg-night-950 dark:text-sand-50">
      <p className="text-sm font-semibold">Shanah Kids</p>
      <h1 className="mt-2 font-display text-3xl">Pickup details</h1>
      <p className="mt-3 text-sm leading-6 text-night-600 dark:text-sand-200">Enter the mobile number the church has for this family. The code is not stored in the link.</p>
      {code ? (
        <div className="mt-6 rounded-2xl bg-white p-5 dark:bg-night-900">
          <p className="text-sm text-night-600 dark:text-sand-200">Show this code at the Shanah Kids desk.</p>
          <p className="mt-2 font-display text-4xl tracking-widest">{code}</p>
        </div>
      ) : (
        <form className="mt-6 grid gap-3" onSubmit={(event) => void submit(event)}>
          <label className="text-sm font-semibold">Mobile number
            <input className="mt-1 block min-h-11 w-full rounded-xl border border-night-900/15 bg-white px-3 text-base dark:bg-night-900" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required />
          </label>
          <button className="min-h-11 rounded-xl bg-[#10264a] px-4 font-semibold text-[#e7c98a]" type="submit" disabled={loading || !token}>{loading ? "Checking" : "Show pickup code"}</button>
          {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
          {!token ? <p className="text-sm">This pickup link is not valid.</p> : null}
        </form>
      )}
    </main>
  );
}

export default function PickupAccessPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-screen max-w-lg bg-[#f8f7f4] px-5 py-10">Loading pickup details</main>}>
      <PickupAccessForm />
    </Suspense>
  );
}
