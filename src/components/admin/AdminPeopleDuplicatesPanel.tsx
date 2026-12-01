"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui";
import type { DuplicateCluster } from "@/lib/person-duplicate-detect";

type MergeAudit = {
  id: string;
  survivorUserId: string;
  mergedUserId: string;
  mergedEmail: string;
  mergedName: string;
  createdAt: string;
};

export function AdminPeopleDuplicatesPanel() {
  const [clusters, setClusters] = useState<DuplicateCluster[]>([]);
  const [audits, setAudits] = useState<MergeAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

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
    if (data.result) {
      setMessage(
        data.result.blockedReason
          ? data.result.blockedReason
          : `Preview: would reassign ${data.result.updatedTables.join(", ")}`,
      );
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
    const confirmed = window.confirm(
      `Merge "${absorb?.name ?? absorbUserId}" into "${survivor?.name ?? survivorUserId}"? ` +
        "The duplicate login will be removed; giving and groups move to the survivor.",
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
      <p className="text-sm text-night-600">
        Review only — merge writes an audit row and deletes the duplicate login after reassigning
        linked records.{" "}
        <Link href="/admin/people" className="underline decoration-night-400 underline-offset-2">
          Back to directory
        </Link>
      </p>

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
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    cluster.confidence === "high"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-night-900/5 text-night-700"
                  }`}
                >
                  {cluster.confidence} · {cluster.reasons.join(", ")}
                </span>
              </div>
              <ul className="mt-4 space-y-3">
                {cluster.members.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-col gap-2 rounded-xl border border-night-900/8 bg-sand-50/80 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-medium text-night-900">{member.name}</p>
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
                          <div key={other.id} className="flex flex-wrap gap-1">
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => mergePreview(member.id, other.id)}
                              className="rounded-lg border border-night-900/10 px-2.5 py-1.5 text-xs text-night-800"
                            >
                              Preview merge
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => mergeAccounts(member.id, other.id)}
                              className="rounded-lg bg-night-900 px-2.5 py-1.5 text-xs font-medium text-porcelain-50"
                            >
                              Keep this account
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => dismissPair(member.id, other.id)}
                              className="rounded-lg px-2.5 py-1.5 text-xs text-night-600 underline"
                            >
                              Not duplicate
                            </button>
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