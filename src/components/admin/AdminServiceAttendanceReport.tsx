"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Card } from "@/components/ui";
import { formatDenverTime, getZonedDateParts } from "@/lib/denver-time";

type AttendanceRow = {
  id: string;
  name: string;
  serviceKey: string;
  checkedInAt: string;
};

type DiagnosticRow = {
  id: string;
  name: string;
  label: string;
  distanceMeters: number | null;
  updatedAt: string;
};

export function AdminServiceAttendanceReport() {
  const { permissions } = useAuth();
  const [dateKey, setDateKey] = useState(() => getZonedDateParts().dateKey);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const canView = permissions.canManageAdmin;

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;
    setError(null);
    fetch(`/api/admin/service-attendance?date=${encodeURIComponent(dateKey)}`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load worship attendance.");
        if (!cancelled) {
          setAttendance(data.attendance ?? []);
          setDiagnostics(data.diagnostics ?? []);
        }
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Could not load worship attendance.");
          setAttendance([]);
          setDiagnostics([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canView, dateKey]);

  if (!canView) return null;

  return (
    <Card className="mt-4 p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold text-night-900">Worship attendance</h2>
          <p className="mt-1 text-sm text-night-600">
            Who checked in, and why a member could not. Locations are not stored.
          </p>
        </div>
        <label className="block shrink-0">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-night-500">
            Service date
          </span>
          <input
            type="date"
            value={dateKey}
            onChange={(event) => setDateKey(event.target.value)}
            className="rounded-xl border border-night-900/10 bg-sand-50 px-3 py-2 text-sm outline-none ring-night-900/5 focus:ring-2"
          />
        </label>
      </div>
      {error ? <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
      <h3 className="mt-5 text-sm font-semibold text-night-900">Checked in</h3>
      {attendance.length === 0 ? (
        <p className="mt-2 text-sm text-night-500">No worship attendance recorded for this date.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm text-night-700">
          {attendance.map((row) => (
            <li key={row.id} className="flex justify-between gap-3 rounded-lg bg-sand-50 px-3 py-2">
              <span>{row.name}</span>
              <span>{formatDenverTime(row.checkedInAt)}</span>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-5 text-sm font-semibold text-night-900">Could not check in</h3>
      {diagnostics.length === 0 ? (
        <p className="mt-2 text-sm text-night-500">No check-in problems recorded for this date.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm text-night-700">
          {diagnostics.map((row) => (
            <li key={row.id} className="rounded-lg bg-sand-50 px-3 py-2">
              <span className="font-medium text-night-900">{row.name}</span>
              <span className="mt-0.5 block text-night-600">
                {row.label}
                {typeof row.distanceMeters === "number" ? ` · about ${row.distanceMeters} m from church` : ""}
                {" · "}
                {formatDenverTime(row.updatedAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
