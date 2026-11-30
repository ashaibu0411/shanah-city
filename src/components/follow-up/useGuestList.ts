"use client";

import { useCallback, useEffect, useState } from "react";
import type { GuestSubmission } from "@/lib/frontliners-types";

export function useGuestList(enabled: boolean) {
  const [guests, setGuests] = useState<GuestSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/guests", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load guests.");
      setGuests(data.guests ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load guests.");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { guests, loading, error, reload };
}