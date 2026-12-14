"use client";

import { useEffect } from "react";

export function CouplesPushOpenBeacon() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("opened") !== "1") return;
    const path = window.location.pathname;
    void fetch("/api/couples/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "opened", path }),
    }).finally(() => {
      params.delete("opened");
      const query = params.toString();
      window.history.replaceState(null, "", `${path}${query ? `?${query}` : ""}${window.location.hash}`);
    });
  }, []);
  return null;
}
