"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { COUPLE_NOTIFY_CATEGORIES, describeProviderStatus, type CoupleNotifyCategory } from "@/lib/couple-notify-types";
import { isNativeAppPlatform } from "@/lib/native-app";

type Health = {
  configured: boolean;
  publicKey: string;
  pushEnabled: boolean;
  devices: { web: number; native: number };
  preferences: {
    devicePush: boolean;
    categories: Record<CoupleNotifyCategory, boolean>;
    quietEnabled: boolean;
    quietStart: string;
    quietEnd: string;
  };
  latest: {
    kind: string;
    providerStatus: string;
    attempted: boolean;
    pushEnabled: boolean;
    hasWebSubscription: boolean;
    hasNativeToken: boolean;
    createdAt: string;
  } | null;
  lastOpenedAt: string | null;
};

function isIosBrowser() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function isHomeScreenApp() {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = "standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return standalone || iosStandalone || isNativeAppPlatform();
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export function CouplesNotifySettings() {
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [homeScreen, setHomeScreen] = useState(true);

  const load = useCallback(async () => {
    const response = await fetch("/api/couples/notifications");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Could not open notification preferences.");
    setHealth(data);
    setError("");
  }, []);

  useEffect(() => {
    setHomeScreen(isHomeScreenApp());
    setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    void load()
      .catch((err) => setError(err instanceof Error ? err.message : "Could not open notification preferences."))
      .finally(() => setLoading(false));
  }, [load]);

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/couples/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save.");
      setHealth((current) => (current ? { ...current, preferences: data.preferences } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      return false;
    } finally {
      setBusy(false);
    }
    return true;
  }

  async function enable(repair = false) {
    setBusy(true);
    setStatus("");
    setError("");
    try {
      if (isNativeAppPlatform()) {
        const { registerNativePush } = await import("@/lib/native-push-client");
        const result = await registerNativePush();
        if (!result.ok) {
          const message = "error" in result && result.error ? result.error : "Could not enable notifications on this phone.";
          throw new Error(message);
        }
        if (!(await save({ devicePush: true }))) return;
        await load();
        setStatus("This phone is registered. A test alert can confirm the push service accepted it.");
        return;
      }
      if (isIosBrowser() && !isHomeScreenApp()) {
        setStatus("On iPhone, add Shanah City to the Home Screen, open it from that icon, then tap Enable Notifications. Safari in a browser tab cannot receive these alerts.");
        return;
      }
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setStatus("This browser cannot receive phone alerts. Use the installed Shanah City app.");
        return;
      }
      if (Notification.permission === "denied") {
        setPermission("denied");
        setStatus("Notifications are off for Shanah City. Turn them on in the phone settings, then return here and tap Repair registration. This page will not ask again.");
        return;
      }
      if (!health?.configured || !health.publicKey) {
        setStatus("Phone alerts are not ready on the server yet.");
        return;
      }
      const nextPermission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      setPermission(nextPermission);
      if (nextPermission !== "granted") {
        setStatus("Notification permission was not granted. Shanah City will not ask again unless you turn it on in phone settings.");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js?v=2026-11-30-chat-actions");
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (repair && subscription) {
        await subscription.unsubscribe();
        subscription = null;
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(health.publicKey),
        });
      }
      const response = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "subscribe", subscription: subscription.toJSON() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save this device.");
      if (!(await save({ devicePush: true }))) return;
      await load();
      setStatus("This device is registered. Send a test alert to ask the push service to deliver one to this phone.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enable notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setStatus("");
    setError("");
    try {
      const response = await fetch("/api/couples/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not send a test.");
      setStatus(data.note ?? "Test finished.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a test.");
    } finally {
      setBusy(false);
    }
  }

  const prefs = health?.preferences;
  const registered = (health?.devices.web ?? 0) + (health?.devices.native ?? 0);

  return (
    <div className="couples-hub-page couples-hub-typography min-h-full">
      <header className="sticky top-0 z-30 flex min-h-[3.25rem] items-center gap-2 bg-[var(--couples-midnight)] px-[var(--couples-page-padding)] text-white couples-page-header">
        <Link href="/couples/marriage" className="flex h-11 w-11 items-center justify-center text-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label="Back">
          ‹
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-center text-[1.05rem] font-semibold">Notifications</h1>
        <span className="h-11 w-11" aria-hidden />
      </header>
      <main className="px-[var(--couples-page-padding)] py-5 pb-28">
        <p className="text-base leading-relaxed text-[var(--couples-muted)]">
          These choices belong to you. Your spouse has a separate set. Lock-screen alerts stay general and open the matching page after you sign in.
        </p>
        {loading ? <p className="mt-3 text-base">Loading your notification choices.</p> : null}
        {error ? <p className="mt-3 text-base">{error}</p> : null}
        {status ? <p className="mt-3 text-base leading-relaxed">{status}</p> : null}
        {!loading && !health && error === "Sign in required." ? (
          <p className="mt-4">
            <Link href="/sign-in" className="inline-flex min-h-11 items-center text-base font-semibold underline">
              Sign in to choose alerts
            </Link>
          </p>
        ) : null}

        {health ? <section className="mt-6" aria-labelledby="device-heading">
          <h2 id="device-heading" className="text-base font-semibold">This phone</h2>
          <p className="mt-2 text-base leading-relaxed text-[var(--couples-muted)]">
            Permission: {permission === "unsupported" ? "not available in this browser" : permission}. Registered devices on this account: {registered}. Server phone delivery: {health?.configured ? "ready" : "not ready"}.
          </p>
          <p className="mt-2 text-base leading-relaxed text-[var(--couples-muted)]">
            Shanah City phone alerts are {health?.pushEnabled ? "on" : "off"} for this account. Couples Hub uses that switch and does not change devotion, prayer, or church topic choices.
          </p>
          {isIosBrowser() && !homeScreen ? (
            <p className="mt-3 text-base leading-relaxed">
              Install Shanah City on the Home Screen first. In Safari, tap Share, then Add to Home Screen. Open Shanah City from that icon before enabling alerts.
            </p>
          ) : null}
          <div className="mt-4 flex flex-col gap-3">
            <button type="button" className="min-h-11 rounded-full bg-[var(--couples-midnight)] px-4 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" disabled={busy} onClick={() => void enable(false)}>
              Enable Notifications
            </button>
            <button type="button" className="min-h-11 rounded-full bg-[var(--couples-surface)] px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" disabled={busy} onClick={() => void enable(true)}>
              Repair registration
            </button>
            <button type="button" className="min-h-11 rounded-full bg-[var(--couples-surface)] px-4 text-sm font-semibold ring-1 ring-[var(--couples-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50" disabled={busy || !prefs?.devicePush} onClick={() => void sendTest()}>
              Send a test notification
            </button>
          </div>
        </section> : null}

        {prefs ? (
          <section className="mt-8" aria-labelledby="prefs-heading">
            <h2 id="prefs-heading" className="text-base font-semibold">Couples Hub alerts</h2>
            <label className="mt-4 flex min-h-11 items-center justify-between gap-3 text-base">
              <span>Phone alerts for Couples Hub</span>
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={prefs.devicePush}
                disabled={busy}
                onChange={(event) => void save({ devicePush: event.target.checked })}
              />
            </label>
            <ul className="mt-2 divide-y divide-[var(--couples-border)]">
              {COUPLE_NOTIFY_CATEGORIES.map((item) => (
                <li key={item.id} className="py-3">
                  <label className="flex min-h-11 items-start justify-between gap-3">
                    <span>
                      <span className="block text-base">{item.label}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-[var(--couples-muted)]">{item.hint}</span>
                    </span>
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5"
                      checked={prefs.categories[item.id]}
                      disabled={busy}
                      onChange={(event) => void save({ categories: { [item.id]: event.target.checked } })}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {prefs ? (
          <section className="mt-8" aria-labelledby="quiet-heading">
            <h2 id="quiet-heading" className="text-base font-semibold">Quiet hours</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--couples-muted)]">
              During quiet hours the phone stays quiet. The alert can still appear inside the app. Times use Denver time.
            </p>
            <label className="mt-3 flex min-h-11 items-center justify-between gap-3 text-base">
              <span>Use quiet hours</span>
              <input type="checkbox" className="h-5 w-5" checked={prefs.quietEnabled} disabled={busy} onChange={(event) => void save({ quietEnabled: event.target.checked })} />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-sm">
                Start
                <input type="time" value={prefs.quietStart} disabled={busy} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" onChange={(event) => void save({ quietStart: event.target.value })} />
              </label>
              <label className="text-sm">
                End
                <input type="time" value={prefs.quietEnd} disabled={busy} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--couples-border)] bg-[var(--couples-surface)] px-3 text-base" onChange={(event) => void save({ quietEnd: event.target.value })} />
              </label>
            </div>
          </section>
        ) : null}

        {health ? <section className="mt-8" aria-labelledby="health-heading">
          <h2 id="health-heading" className="text-base font-semibold">Delivery health</h2>
          <p className="mt-2 text-base leading-relaxed text-[var(--couples-muted)]">
            {health?.latest
              ? `${describeProviderStatus(health.latest.providerStatus)} Last attempt ${new Date(health.latest.createdAt).toLocaleString()}. Subscription on file: ${health.latest.hasWebSubscription || health.latest.hasNativeToken ? "yes" : "no"}. Phone permission in that record: ${health.latest.pushEnabled ? "on" : "off"}. Transmission attempted: ${health.latest.attempted ? "yes" : "no"}.`
              : "No Couples Hub phone delivery has been recorded for this account yet."}
          </p>
          <p className="mt-2 text-base leading-relaxed text-[var(--couples-muted)]">
            {health?.lastOpenedAt ? `A Couples Hub alert was last opened ${new Date(health.lastOpenedAt).toLocaleString()}.` : "No Couples Hub alert has been opened on this account yet."}
          </p>
        </section> : null}
      </main>
    </div>
  );
}
