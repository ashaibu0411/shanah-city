"use client";

import { useCallback, useEffect, useState } from "react";
import { useOnAppRefresh } from "@/hooks/useOnAppRefresh";
import { LiveStreamCountdown } from "@/components/live/LiveStreamCountdown";
import type { LiveStreamSchedule } from "@/lib/live-schedule-types";
import type { LiveStreamPhase } from "@/lib/live-schedule-utils";

export function useUpcomingLiveStreamSchedule() {
  const [schedule, setSchedule] = useState<LiveStreamSchedule | null>(null);
  const [livePhase, setLivePhase] = useState<LiveStreamPhase | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/live/schedule", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return;
      const data = await response.json();
      setSchedule(data.schedule ?? null);
      setLivePhase(data.livePhase ?? null);
    } catch {
      // Keep the last known schedule until the next refresh succeeds.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useOnAppRefresh(() => {
    void refresh();
  });

  useEffect(() => {
    const id = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(id);
  }, [refresh]);

  return {
    schedule,
    livePhase,
    loading,
    refresh,
    clearSchedule: refresh,
  };
}

type LiveStreamCountdownBannerProps = {
  variant?: "card" | "inline" | "on-dark" | "home-flyer" | "desktop-flyer";
};

export function LiveStreamCountdownBanner({ variant = "card" }: LiveStreamCountdownBannerProps) {
  const { schedule, livePhase, loading, refresh } = useUpcomingLiveStreamSchedule();

  if (loading || !schedule || livePhase !== "upcoming") return null;

  return (
    <LiveStreamCountdown schedule={schedule} variant={variant} onComplete={refresh} />
  );
}

export function LiveStreamCountdownInline() {
  const { schedule, livePhase, loading, refresh } = useUpcomingLiveStreamSchedule();

  if (loading || !schedule || livePhase !== "upcoming") return null;

  return (
    <LiveStreamCountdown
      schedule={schedule}
      variant="home-flyer"
      onComplete={refresh}
    />
  );
}
