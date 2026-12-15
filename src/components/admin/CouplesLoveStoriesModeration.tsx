"use client";

import { useEffect, useState } from "react";

type LeaderView = {
  profiles: { id: string; status: string; names: string[]; hasLive: boolean }[];
  reports: { id: string; targetType: string; targetId: string; reason: string }[];
  spotlights: { id: string; profileId: string; status: string }[];
};

export function CouplesLoveStoriesModeration() {
  const [data, setData] = useState<LeaderView | null>(null);
  const [error, setError] = useState("");

  function load() {
    void fetch("/api/admin/couples-content/stories", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not open story moderation.");
        setData(body);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open story moderation."));
  }

  useEffect(() => { load(); }, []);

  async function post(payload: Record<string, unknown>) {
    const response = await fetch("/api/admin/couples-content/stories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) setError(body.error ?? "Could not moderate that story.");
    else load();
  }

  return (
    <section className="mt-10 border-t border-[var(--couples-border)] pt-6">
      <h2 className="font-[family-name:var(--font-couples-display)] text-xl font-semibold">Our Love Stories</h2>
      <p className="mt-2 text-sm text-[var(--couples-muted)]">Published community profiles, reports, and spotlight invitations. Private drafts, love notes, and marriage records are not shown here. A leader cannot publish a couple who has not both approved.</p>
      {error ? <p className="mt-3 text-sm">{error}</p> : null}
      {data ? (
        <>
          <ul className="mt-4 space-y-2 text-sm">
            {data.profiles.map((profile) => (
              <li key={profile.id} className="flex flex-wrap items-center gap-2">
                <span>{profile.names.join(" and ") || "Couple"} · {profile.status}</span>
                {profile.hasLive ? <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "unpublish", profileId: profile.id })}>Withdraw</button> : null}
                {profile.status === "published" ? <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "spotlight-invite", profileId: profile.id, intro: "A couple from Power Couples." })}>Invite to spotlight</button> : null}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 text-sm font-semibold">Reports</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {data.reports.map((report) => (
              <li key={report.id} className="flex flex-wrap items-center gap-2">
                <span>{report.targetType}: {report.reason}</span>
                <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "resolve-report", reportId: report.id })}>Resolve</button>
                {report.targetType === "comment" ? <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "remove-comment", commentId: report.targetId })}>Remove comment</button> : null}
              </li>
            ))}
          </ul>
          <h3 className="mt-4 text-sm font-semibold">Spotlights</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {data.spotlights.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2">
                <span>{item.status}</span>
                {item.status === "accepted" ? <button type="button" className="min-h-11 px-2" onClick={() => void post({ action: "spotlight-schedule", spotlightId: item.id, publishAt: new Date().toISOString() })}>Feature now</button> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
