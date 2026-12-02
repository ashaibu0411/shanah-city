"use client";

import { useState } from "react";
import type { MiracleWallVisibility } from "@/lib/miracle-wall-types";

export function splitPersonName(name?: string | null) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", last: "" };
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

export function MiracleWallSubmitForm({
  signedIn,
  defaultName,
  defaultEmail,
  mode = "prayer",
  variant = "page",
}: {
  signedIn: boolean;
  defaultName?: string;
  defaultEmail?: string;
  mode?: "prayer" | "testimony";
  variant?: "page" | "embedded";
}) {
  const seeded = splitPersonName(defaultName);
  const [firstName, setFirstName] = useState(seeded.first);
  const [lastName, setLastName] = useState(seeded.last);
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [body, setBody] = useState("");
  const [company, setCompany] = useState("");
  const [visibility, setVisibility] = useState<MiracleWallVisibility>(
    mode === "testimony" ? "anonymous" : "confidential",
  );
  const [publicConsent, setPublicConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!firstName.trim()) {
      setMessage("Add your first name so the prayer team knows who this is from.");
      return;
    }
    if (visibility !== "confidential" && !publicConsent) {
      setMessage("Confirm that this may be shared on the public wall after review.");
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
          name: [firstName.trim(), lastName.trim()].filter(Boolean).join(" "),
          email,
          company,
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
      <div className="miracle-confirm" role="status">
        <p className="miracle-confirm-title">
          {mode === "testimony" ? "Testimony received" : "Prayer request received"}
        </p>
        <p>
          {mode === "testimony"
            ? "Thank you. Prayer Warriors will review this testimony before it can appear below."
            : visibility === "confidential"
              ? "This stays with the authorized prayer team. It will not be published on the wall."
              : "Thank you. Prayer Warriors will review this before it can appear on the wall. Your name and email stay private."}
        </p>
        {variant === "embedded" ? (
          <a href={mode === "testimony" ? "#god-did-it" : "#prayer-wall"} className="miracle-send">
            {mode === "testimony" ? "See testimonies" : "Read the prayer wall"}
          </a>
        ) : (
          <a href="/miracle-wall" className="miracle-send">
            Back to Miracle Wall
          </a>
        )}
      </div>
    );
  }

  const publicChoice = visibility !== "confidential";

  return (
    <form className="miracle-form" onSubmit={(event) => void submit(event)}>
      <div className="miracle-hp" aria-hidden="true">
        <label>
          Company
          <input
            tabIndex={-1}
            autoComplete="off"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
          />
        </label>
      </div>
      <div className="miracle-name-row">
        <label className="miracle-field">
          <span>First name</span>
          <input
            required
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
          />
        </label>
        <label className="miracle-field">
          <span>Last name</span>
          <input
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
          />
        </label>
      </div>
      <label className="miracle-field">
        <span>Email address</span>
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Optional"
        />
      </label>
      <label className="miracle-field">
        <span>{mode === "testimony" ? "Your testimony" : "Prayer request"}</span>
        <textarea
          required
          rows={7}
          maxLength={4000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={
            mode === "testimony"
              ? "Tell what God has done. This is reviewed before it appears."
              : "What are you believing God for?"
          }
        />
      </label>
      {mode === "prayer" ? (
        <fieldset className="miracle-privacy">
          <legend>Privacy</legend>
          <label>
            <input
              type="radio"
              name="miracle-privacy"
              checked={visibility === "confidential"}
              onChange={() => {
                setVisibility("confidential");
                setPublicConsent(false);
              }}
            />
            <span>Confidential — authorized prayer team only</span>
          </label>
          <label>
            <input
              type="radio"
              name="miracle-privacy"
              checked={visibility === "anonymous"}
              onChange={() => setVisibility("anonymous")}
            />
            <span>Share anonymously on the public prayer wall</span>
          </label>
          <p>
            Confidential requests never appear on the wall. Anonymous requests are reviewed by Prayer
            Warriors before publication. Your name and email are not shown publicly.
          </p>
        </fieldset>
      ) : (
        <p className="miracle-privacy-note">
          Testimonies are shared anonymously and stay hidden until Prayer Warriors approve them. Your
          name and email are not shown publicly.
        </p>
      )}
      {publicChoice ? (
        <label className="miracle-consent">
          <input
            type="checkbox"
            checked={publicConsent}
            onChange={(event) => setPublicConsent(event.target.checked)}
          />
          <span>
            I consent to share this {mode === "testimony" ? "testimony" : "request"} on the public
            Miracle Wall after it is reviewed.
          </span>
        </label>
      ) : null}
      {message ? <p className="miracle-form-error">{message}</p> : null}
      {signedIn ? <p className="miracle-signed-note">Signed in. You can still edit the name we have on file.</p> : null}
      <button type="submit" className="miracle-send" disabled={busy}>
        {busy ? "Sending…" : mode === "testimony" ? "Share Your Testimony" : "Send Prayer Request"}
      </button>
    </form>
  );
}
