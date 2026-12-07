"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminGivingHubMethod } from "@/lib/giving-hub-types";

export function FinancePaymentMethods() {
  const [methods, setMethods] = useState<AdminGivingHubMethod[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    void fetch("/api/admin/giving/hub/methods", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Payment methods could not be loaded.");
        setMethods((body.methods ?? []) as AdminGivingHubMethod[]);
        setError("");
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Payment methods could not be loaded."));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function verify(id: string, publish: boolean) {
    const response = await fetch("/api/admin/giving/hub/methods/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, publish }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setError(body.error || "Could not verify that recipient.");
      return;
    }
    load();
  }

  async function togglePublished(id: string, published: boolean) {
    const response = await fetch("/api/admin/giving/hub/methods", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, published }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setError(body.error || "Could not update that method.");
      return;
    }
    load();
  }

  return (
    <section className="fin-panel">
      <h2>Giving Hub payment methods</h2>
      <p className="fin-meta">Verify Zelle, Cash App, and Venmo recipients before they appear on Give. Stripe stays on its own checkout. Anedot stays off until support enables it.</p>
      {error ? <p className="fin-status" role="alert">{error}</p> : null}
      {methods.map((method) => (
        <div key={method.id} className="fin-fund">
          <p><strong>{method.displayName}</strong></p>
          <p className="fin-meta">{method.description}</p>
          <p className="fin-meta">Recipient {method.recipientValue || "not set"} · {method.verified ? "Verified" : "Not verified"} · {method.published ? "Published" : "Hidden"}</p>
          <div className="fin-actions-row">
            {!method.verified ? (
              <>
                <button type="button" className="fin-secondary" onClick={() => void verify(method.id, false)}>Verify recipient</button>
                <button type="button" className="fin-primary" onClick={() => void verify(method.id, true)}>Verify and publish</button>
              </>
            ) : (
              <button type="button" className="fin-secondary" onClick={() => void togglePublished(method.id, !method.published)}>
                {method.published ? "Unpublish" : "Publish"}
              </button>
            )}
          </div>
        </div>
      ))}
      <p className="fin-meta">Anedot is awaiting support and is not offered as a giving option.</p>
    </section>
  );
}
