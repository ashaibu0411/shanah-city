"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  attendancePhaseForLocationFailure,
  serviceAttendanceView,
  serviceAttendanceWindow,
  shouldShowServiceAttendanceCard,
} from "@/lib/service-attendance";

type AttendanceChoice = { key: string; label: string; dateKey: string };
import {
  getVolunteerLocation,
  VolunteerLocationError,
} from "@/lib/volunteer-location-client";

type Phase = Parameters<typeof serviceAttendanceView>[0]["phase"];

export function ServiceAttendanceHomeCard() {
  const { user, loading } = useAuth();
  const [serverWindowOpen, setServerWindowOpen] = useState<boolean | null>(null);
  const [service, setService] = useState<AttendanceChoice | null>(null);
  const [choices, setChoices] = useState<AttendanceChoice[]>([]);
  const [serviceKey, setServiceKey] = useState("");
  const [phase, setPhase] = useState<Phase>("loading");
  const [retryMode, setRetryMode] = useState<"check-in" | "reload">("check-in");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/attendance/service", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      const windowOpen = Boolean(data.windowOpen);
      setServerWindowOpen(windowOpen);
      const services = Array.isArray(data.services) ? data.services as AttendanceChoice[] : [];
      setChoices(services);
      if (data.service?.key && data.service?.label && data.service?.dateKey) {
        setService(data.service);
        setServiceKey((current) => current || data.service.key);
      } else if (services[0]) {
        setService(services[0]);
        setServiceKey((current) => current || services[0].key);
      }
      if (!windowOpen) return;
      if (response.status === 401 || data.reason === "signed_out") {
        setPhase("sign_in");
        return;
      }
      if (data.reason === "not_member") {
        setPhase("not_member");
        return;
      }
      if (data.reason === "temporary_error" || response.status >= 500) {
        setRetryMode("reload");
        setPhase("error");
        return;
      }
      if (data.attendance || data.reason === "already_checked_in") {
        setPhase("already");
        return;
      }
      setRetryMode("check-in");
      setPhase("ready");
    } catch {
      setServerWindowOpen(null);
      setRetryMode("reload");
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    void load();
  }, [loading, load, user?.id]);

  async function reportClient(reason: "location_permission" | "location_unavailable" | "temporary_error") {
    await fetch("/api/attendance/service/diagnostic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ reason }),
    }).catch(() => undefined);
  }

  async function checkIn() {
    if (retryMode === "reload") {
      setPhase("loading");
      await load();
      return;
    }

    setPhase("checking");
    let location: { lat: number; lng: number };
    try {
      location = await getVolunteerLocation();
    } catch (error) {
      const reason = error instanceof VolunteerLocationError ? error.reason : "unavailable";
      const nextPhase = attendancePhaseForLocationFailure(reason);
      setPhase(nextPhase);
      await reportClient(nextPhase === "permission" ? "location_permission" : "location_unavailable");
      return;
    }

    try {
      const response = await fetch("/api/attendance/service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ lat: location.lat, lng: location.lng, serviceKey: serviceKey || service?.key || undefined }),
      });
      const data = await response.json().catch(() => ({}));
      if (data.outcome === "recorded") {
        setPhase("saved");
        return;
      }
      if (data.outcome === "already_checked_in") {
        setPhase("already");
        return;
      }
      if (data.outcome === "choose_service") {
        setPhase("ready");
        return;
      }
      if (data.outcome === "outside_premises") {
        setPhase("outside");
        return;
      }
      if (data.outcome === "not_member") {
        setPhase("not_member");
        return;
      }
      if (data.outcome === "location_unavailable" || data.outcome === "location_permission") {
        setPhase(data.outcome === "location_permission" ? "permission" : "unavailable");
        return;
      }
      setRetryMode("check-in");
      setPhase("error");
    } catch {
      setRetryMode("check-in");
      setPhase("error");
      await reportClient("temporary_error");
    }
  }

  const localWindow = serviceAttendanceWindow();
  const show = shouldShowServiceAttendanceCard({
    localWindowOpen: Boolean(localWindow),
    serverWindowOpen,
  });
  if (!show) return null;

  const view = serviceAttendanceView({
    phase: loading ? "loading" : phase,
    serviceLabel: service?.label ?? localWindow?.label ?? "Worship",
  });

  return (
    <section
      className="service-attendance-card mobile-card flex items-center justify-between gap-3 border border-night-900/8 bg-white px-4 py-3.5 dark:border-white/10 dark:bg-[var(--color-surface)]"
      aria-live="polite"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-night-900 dark:text-sand-100">{view.title}</p>
        <p className="mt-1 text-xs text-night-600 dark:text-sand-400">{view.body}</p>
        {choices.length > 1 ? (
          <label className="mt-2 block text-xs font-semibold text-night-700 dark:text-sand-200">
            Service
            <select
              className="mt-1 w-full rounded-xl border border-night-900/10 bg-white px-3 py-2 text-base text-night-900 dark:border-white/10 dark:bg-night-900 dark:text-sand-50"
              value={serviceKey}
              onChange={(event) => {
                const next = choices.find((item) => item.key === event.target.value);
                setServiceKey(event.target.value);
                if (next) setService(next);
              }}
            >
              {choices.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
            </select>
          </label>
        ) : null}
      </div>
      {view.action === "Sign in" ? (
        <Link
          href="/sign-in?next=/"
          className="service-attendance-card__action"
        >
          Sign in
        </Link>
      ) : view.action ? (
        <button
          type="button"
          className="service-attendance-card__action"
          disabled={!view.actionEnabled}
          onClick={() => void checkIn()}
        >
          {view.action}
        </button>
      ) : null}
    </section>
  );
}
