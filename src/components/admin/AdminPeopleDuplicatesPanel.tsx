"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { directoryReturnHref } from "@/lib/people-directory";
import { Card } from "@/components/ui";
import type { DuplicateCluster } from "@/lib/person-duplicate-detect";

const REASON_LABELS: Record<string, string> = {
  same_phone: "Same phone number",
  similar_name_same_campus: "Similar name on same campus",
  similar_email_local: "Similar email address",
};

function reasonCopy(reasons: string[]) {
  return reasons.map((r) => REASON_LABELS[r] ?? r).join(" · ");
}

type MergeAudit = {
  id: string;
  survivorUserId: string;
  mergedUserId: string;
  mergedEmail: string;
  mergedName: string;
  createdAt: string;
};

export function AdminPeopleDuplicatesPanel() {
  const backHref = directoryReturnHref(useSearchParams().get("from"));
  const [clusters, setClusters] = useState<DuplicateCluster[]>([]);
  const [audits, setAudits] = useState<MergeAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [previewSummary, setPreviewSummary] = useState<string | null>(null);
  const [identityConfirm, setIdentityConfirm] = useState<Record<string, boolean>>({});

  const load = useCallback(() => {
    setLoading(true);
    fetch("/api/admin/people/duplicates")
      .then((response) => response.json())
      .then((data) => {
        if (data.clusters) {
          setClusters(data.clusters);
          setAudits(data.audits ?? []);
          setMessage(null);
        } else {
          setMessage(data.error ?? "Could not load duplicate scan.");
        }
        setLoading(false);
      })
      .catch(() => {
        setMessage("Could not load duplicate scan.");
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function dismissPair(userIdA: string, userIdB: string) {
    setBusyKey(`${userIdA}:${userIdB}`);
    const response = await fetch("/api/admin/people/duplicates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "dismiss", userIdA, userIdB }),
    });
    const data = await response.json();
    if (data.clusters) {
      setClusters(data.clusters);
      setMessage("Marked as not a duplicate.");
    } else {
      setMessage(data.error ?? "Could not dismiss pair.");
    }
    setBusyKey(null);
  }

  async function mergePreview(survivorUserId: string, absorbUserId: string) {
    setBusyKey(`preview:${survivorUserId}:${absorbUserId}`);
    const response = await fetch("/api/admin/people/duplicates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "merge_preview", survivorUserId, absorbUserId }),
    });
    const data = await response.json();
    const key = `${survivorUserId}:${absorbUserId}`;
  if (data.result) {
      setPreviewKey(key);
      setPreviewSummary(
        data.result.blockedReason
          ? data.result.blockedReason
          : `Merge impact: reassigns ${data.result.updatedTables.join(", ")}. Relationships and giving follow the survivor login.`,
      );
      setMessage(null);
    } else {
      setMessage(data.error ?? "Preview failed.");
    }
    setBusyKey(null);
  }

  async function mergeAccounts(survivorUserId: string, absorbUserId: string) {
    const survivor = clusters
      .flatMap((cluster) => cluster.members)
      .find((member) => member.id === survivorUserId);
    const absorb = clusters
      .flatMap((cluster) => cluster.members)
      .find((member) => member.id === absorbUserId);
    const confirmKey = `${survivorUserId}:${absorbUserId}`;
    if (!identityConfirm[confirmKey]) {
      setMessage("Confirm identity for both accounts before merging.");
      return;
    }
    const confirmed = window.confirm(
      `Final step: merge "${absorb?.name ?? absorbUserId}" into "${survivor?.name ?? survivorUserId}"? ` +
        "The duplicate login is removed after records move to the survivor. This cannot be undone from the app.",
    );
    if (!confirmed) return;

    setBusyKey(`merge:${survivorUserId}:${absorbUserId}`);
    const response = await fetch("/api/admin/people/duplicates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "merge", survivorUserId, absorbUserId }),
    });
    const data = await response.json();
    if (data.clusters) {
      setClusters(data.clusters);
      setMessage("Accounts merged. Audit recorded.");
      load();
    } else {
      setMessage(data.error ?? data.preview?.blockedReason ?? "Merge failed.");
    }
    setBusyKey(null);
  }

  if (loading) {
    return <Card>Scanning for potential duplicate accounts…</Card>;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-xl border border-night-900/10 bg-sand-50 px-4 py-3 text-sm text-night-800 dark:bg-night-900/30 dark:text-sand-100">
        <p className="font-semibold text-night-900 dark:text-sand-50">Administrator review only</p>
        <p>
          Suggested matches are hints (shared phone, name, or email patterns).{" "}
          <strong>Accounts are never merged automatically.</strong> An authorized administrator must
          preview impact, confirm identity, and choose the survivor login.
        </p>
        <Link href={backHref} className="inline-flex min-h-11 items-center font-semibold text-[#10264a] underline dark:text-[#e7c98a]">
          ← People
        </Link>
      </div>

      {message && (
        <p className="rounded-xl bg-sand-100 px-4 py-3 text-sm text-night-800">{message}</p>
      )}

      {clusters.length === 0 ? (
        <Card>
          <p className="text-sm text-night-600">No potential duplicate clusters at this time.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {clusters.map((cluster) => (
            <Card key={cluster.key} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-night-900">
                  {cluster.members.length} accounts
                </h2>
                <div className="text-right text-xs text-night-600 dark:text-sand-300">
                  <p className="font-semibold uppercase tracking-wide text-night-800 dark:text-sand-100">
                    Why suggested
                  </p>
                  <p className="mt-1">{reasonCopy(cluster.reasons)}</p>
                  <p
                    className={`mt-1 inline-flex rounded-full px-2.5 py-1 font-medium ${
                      cluster.confidence === "high"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-night-900/5 text-night-700"
                    }`}
                  >
                    {cluster.confidence} confidence
                  </p>
                </div>
              </div>
              <ul className="mt-4 space-y-3">
                {cluster.members.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-col gap-2 rounded-xl border border-night-900/8 bg-sand-50/80 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-night-900">
                        <Link href={`/admin/people?person=${encodeURIComponent(member.id)}`} className="underline">
                          {member.name}
                        </Link>
                      </p>
                      <p className="text-xs text-night-600">
                        {member.email}
                        {member.phone ? ` · ${member.phone}` : ""}
                      </p>
                      <p className="text-xs text-night-500">
                        {member.campusId} · joined{" "}
                        {new Date(member.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {cluster.members
                        .filter((other) => other.id !== member.id)
                        .map((other) => (
                          <div key={other.id} className="flex w-full flex-col gap-2 border-t border-night-900/8 pt-2 sm:w-auto sm:border-0 sm:pt-0">
                            <p className="text-xs text-night-600">
                              Merge <span className="font-medium">{other.name}</span> into{" "}
                              <span className="font-medium">{member.name}</span> (keep this login)
                            </p>
                            <label className="flex items-start gap-2 text-xs text-night-700">
                              <input
                                type="checkbox"
                                checked={Boolean(identityConfirm[`${member.id}:${other.id}`])}
                                onChange={(e) =>
                                  setIdentityConfirm((prev) => ({
                                    ...prev,
                                    [`${member.id}:${other.id}`]: e.target.checked,
                                  }))
                                }
                              />
                              I verified both people are the same individual.
                            </label>
                            {previewKey === `${member.id}:${other.id}` && previewSummary ? (
                              <p className="rounded-lg bg-white px-2 py-1.5 text-xs text-night-800 ring-1 ring-night-900/10">
                                {previewSummary}
                              </p>
                            ) : null}
                            <div className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => mergePreview(member.id, other.id)}
                              className="min-h-9 rounded-lg border border-night-900/15 px-3 py-1.5 text-xs font-semibold text-night-800"
                            >
                              Preview impact
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => mergeAccounts(member.id, other.id)}
                              className="min-h-9 rounded-lg bg-[#10264a] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Merge into this account
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => dismissPair(member.id, other.id)}
                              className="min-h-9 rounded-lg px-3 py-1.5 text-xs text-night-600 underline"
                            >
                              Not duplicate
                            </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {audits.length > 0 && (
        <Card className="p-4">
          <h2 className="font-display text-lg font-semibold text-night-900">Recent merges</h2>
          <ul className="mt-3 space-y-2 text-sm text-night-700">
            {audits.map((audit) => (
              <li key={audit.id}>
                {audit.mergedName} ({audit.mergedEmail}) → survivor {audit.survivorUserId} ·{" "}
                {new Date(audit.createdAt).toLocaleString()}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}