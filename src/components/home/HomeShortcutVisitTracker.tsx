"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { isTrackableShortcutPath } from "@/lib/home-shortcuts";

/** Only record an allowlisted route after it has actually been opened, never query parameters or content. */
export function HomeShortcutVisitTracker() {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const last = useRef("");
  useEffect(() => {
    if (loading || !userId || !pathname || !isTrackableShortcutPath(pathname)) {
      last.current = "";
      return;
    }
    const key = userId + ":" + pathname;
    if (last.current === key) return;
    const timer = window.setTimeout(() => {
      last.current = key;
      void fetch("/api/home/shortcuts", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: pathname, action: "visit" }), credentials: "same-origin", keepalive: true,
      }).catch(() => {});
    }, 800);
    return () => window.clearTimeout(timer);
  }, [pathname, userId, loading]);
  return null;
}
