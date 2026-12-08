"use client";

import { Capacitor } from "@capacitor/core";

export function isNativeAppPlatform() {
  if (typeof window === "undefined") return false;

  if (Capacitor.isNativePlatform()) return true;

  const bridge = (window as Window & { Capacitor?: { isNative?: boolean } }).Capacitor;
  return Boolean(bridge?.isNative);
}

export function getNativePlatform() {
  return Capacitor.getPlatform();
}

/** Hosted giving stays in this tab on the web so Back returns to Shanah City. */
export async function openHostedGiving(url: string) {
  if (typeof window === "undefined") return;
  if (Capacitor.isNativePlatform()) {
    await openExternalUrl(url);
    return;
  }
  window.location.assign(url);
}

export async function openExternalUrl(url: string) {
  if (typeof window === "undefined") return;

  if (Capacitor.isNativePlatform()) {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}
