"use client";

import Link from "next/link";
import { useState } from "react";
import {
  MIRACLE_WALL_VISIBILITY_LABELS,
  MIRACLE_WALL_VISIBILITIES,
  type MiracleWallVisibility,
} from "@/lib/miracle-wall-types";

export function MiracleWallSubmitForm({
  signedIn,
  defaultName,
  defaultEmail,
}: {
  signedIn: boolean;
  defaultName?: string;
  defaultEmail?: string;
}) {
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<MiracleWallVisibility>("confidential");
  const [publicConsent, setPublicConsent] = useState(false);
  const [name, setName] = useState(defaultName ?? "");
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (visibility !== "confidential" && !publicConsent) {
      setMessage("Confirm public sharing consent before submitting.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/miracle-wall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          visibility,
          publicConsent: visibility !== "confidential" && publicConsent,
          name: signedIn ? undefined : name,
          email: signedIn ? undefined : email,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit.");
      setDone(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-night-100 bg-white p-8 dark:border-night-800 dark:bg-night-900">
        <p className="font-display text-xl">Request received</p>
        <Link href="/miracle-wall" className="mt-4 inline-block font-semibold text-clay-700 underline">
          Back to wall
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-6 max-lg:pb-16">
      <textarea
        required
        rows={6}
        maxLength={4000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="w-full rounded-xl border border-night-200 px-4 py-3"
        placeholder="Share what you would like the church family to pray with you about."
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-night-900 dark:text-sand-50">Sharing</legend>
        <p className="text-sm text-night-600 dark:text-sand-300">
          New requests default to confidential pastoral care. Choose public sharing only if you want the church family
          to see your request after Prayer Warrior review.
        </p>
        {MIRACLE_WALL_VISIBILITIES.map((option) => (
          <label
            key={option}
            className="flex gap-3 rounded-xl border border-night-200 p-3 dark:border-night-700"
          >
            <input
              type="radio"
              name="visibility"
              checked={visibility === option}
              onChange={() => {
                setVisibility(option);
                if (option !== "public") setPublicConsent(false);
              }}
            />
            <span className="text-sm text-night-800 dark:text-sand-100">
              {MIRACLE_WALL_VISIBILITY_LABELS[option]}
            </span>
          </label>
        ))}
      </fieldset>
      {visibility !== "confidential" ? (
        <label className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900/40 dark:bg-amber-950/30">
          <input
            type="checkbox"
            checked={publicConsent}
            onChange={(e) => setPublicConsent(e.target.checked)}
          />
          <span>I consent to share this request publicly on the Miracle Wall after review.</span>
        </label>
      ) : null}
      {!signedIn && visibility === "public" ? (
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-xl border px-4 py-2.5"
          placeholder="Your name"
        />
      ) : null}
      {!signedIn ? (
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full max-w-md rounded-xl border px-4 py-2.5"
          placeholder="Email (optional)"
        />
      ) : null}
      {message ? <p className="text-sm text-clay-700">{message}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="min-h-11 rounded-xl bg-clay-600 px-6 py-2.5 font-semibold text-white max-lg:sticky max-lg:bottom-[calc(5.75rem+env(safe-area-inset-bottom))] max-lg:z-30"
      >
        {busy ? "Submitting…" : "Submit request"}
      </button>
    </form>
  );
}