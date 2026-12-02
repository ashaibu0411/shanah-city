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
  mode = "prayer",
}: {
  signedIn: boolean;
  defaultName?: string;
  defaultEmail?: string;
  mode?: "prayer" | "testimony";
}) {
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<MiracleWallVisibility>(
    mode === "testimony" ? "anonymous" : "confidential",
  );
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
          kind: mode === "testimony" ? "testimony" : "prayer",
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
      <div className="rounded-2xl bg-[#f7f3ea] p-8">
        <p className="font-display text-2xl text-[#10264a]">
          {mode === "testimony" ? "Testimony received" : "Request received"}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#5c5348]">
          {mode === "testimony"
            ? "Prayer Warriors will review this testimony before it can appear on the wall."
            : visibility === "confidential"
              ? "This stays with the pastoral team. It will not be published on the wall."
              : "Prayer Warriors will review this before anything appears on the wall."}
        </p>
        <Link href="/miracle-wall" className="miracle-btn-primary mt-5">
          Back to the wall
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
        placeholder={
          mode === "testimony"
            ? "Share what God has done. This is reviewed before it appears."
            : "Share what you would like the church family to pray with you about."
        }
      />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-night-900 dark:text-sand-50">Sharing</legend>
        <p className="text-sm text-[#5c5348]">
          {mode === "testimony"
            ? "A testimony for the wall is public or anonymous, and it stays hidden until Prayer Warriors approve it."
            : "New requests default to confidential pastoral care. Choose public sharing only if you want the church family to see your request after Prayer Warrior review."}
        </p>
        {MIRACLE_WALL_VISIBILITIES.filter((option) => mode !== "testimony" || option !== "confidential").map((option) => (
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
          <span>
            I consent to share this {mode === "testimony" ? "testimony" : "request"} publicly on the
            Miracle Wall after review.
          </span>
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
        className="miracle-btn-primary max-lg:sticky max-lg:bottom-[calc(5.75rem+env(safe-area-inset-bottom))] max-lg:z-30"
      >
        {busy ? "Submitting…" : mode === "testimony" ? "Submit testimony" : "Submit request"}
      </button>
    </form>
  );
}