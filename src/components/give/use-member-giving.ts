"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  clearGivingHistoryRefreshMarker,
  GIVING_HISTORY_AFTER_AUTH_POLL_MS,
  GIVING_HISTORY_REFRESH_STORAGE_KEY,
  parseGivingHistoryRefreshStamp,
} from "@/lib/giving-history-client";
import type { GivingRecord } from "@/lib/giving-types";

export type HistoryRecord = GivingRecord & { fundLabel: string; giftStatus?: string };

export type OffPlatformIntent = {
  id: string;
  methodKey: string;
  amount: number;
  fund: string;
  status: string;
  createdAt: string;
};

export function useMemberGiving() {
  const { user, loading } = useAuth();
  const [records, setRecords] = useState<HistoryRecord[]>([]);
  const [offPlatform, setOffPlatform] = useState<OffPlatformIntent[]>([]);
  const [total, setTotal] = useState(0);
  const [fetching, setFetching] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const fetchInFlight = useRef(false);

  const loadHistory = useCallback(() => {
    if (!user || fetchInFlight.current) return;

    fetchInFlight.current = true;
    setFetching(true);
    setLoadError(null);

    fetch("/api/giving/history", { cache: "no-store", credentials: "include" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          setLoadError(data.error ?? "Could not load giving history.");
          return;
        }
        if (data.records) {
          setRecords(data.records);
          setTotal(data.summary?.totalAmount ?? 0);
          setOffPlatform(Array.isArray(data.offPlatformIntents) ? data.offPlatformIntents : []);
          setLoadError(null);
        }
        const recovered =
          (data.stripeSync?.lastRun?.recorded ?? 0) + (data.stripeSync?.lastRun?.linked ?? 0);
        if (recovered > 0) {
          clearGivingHistoryRefreshMarker();
        }
      })
      .catch(() => {
        setRecords((current) => {
          if (current.length === 0) {
            setLoadError("Could not load giving history. Try again in a moment.");
          }
          return current;
        });
      })
      .finally(() => {
        fetchInFlight.current = false;
        setFetching(false);
      });
  }, [user]);

  useEffect(() => {
    if (loading || !user) return;
    loadHistory();
  }, [user, loading, loadHistory]);

  useEffect(() => {
    if (!user) return;

    const stamp = window.sessionStorage.getItem(GIVING_HISTORY_REFRESH_STORAGE_KEY);
    const parsed = parseGivingHistoryRefreshStamp(stamp);
    if (parsed.expired || parsed.invalid) {
      clearGivingHistoryRefreshMarker();
    }

    const pollTimers: number[] = [];
    if (parsed.shouldPoll) {
      GIVING_HISTORY_AFTER_AUTH_POLL_MS.forEach((delayMs, index) => {
        const timer = window.setTimeout(() => {
          if (!window.sessionStorage.getItem(GIVING_HISTORY_REFRESH_STORAGE_KEY)) return;
          loadHistory();
          if (index === GIVING_HISTORY_AFTER_AUTH_POLL_MS.length - 1) {
            clearGivingHistoryRefreshMarker();
          }
        }, delayMs);
        pollTimers.push(timer);
      });
    }

    function onVisible() {
      if (document.visibilityState === "visible" && !fetchInFlight.current) loadHistory();
    }
    function onFocus() {
      if (!fetchInFlight.current) loadHistory();
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      pollTimers.forEach((timer) => window.clearTimeout(timer));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [user, loadHistory]);

  return { user, loading, records, offPlatform, total, fetching, loadError, loadHistory };
}
