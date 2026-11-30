"use client";

import { useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";

const event = "shanah:devotion-music";
const key = "shanah-devotion-music";
const source = process.env.NEXT_PUBLIC_DEVOTION_LICENSED_MUSIC_URL?.trim() ?? "";

export function devotionMusicSource() {
  if (Capacitor.isNativePlatform()) return "";
  return /^(?:https:\/\/[^\s]+|\/(?!\/)[^\s]+)$/.test(source) ? source : "";
}

function subscribe(listener: () => void) {
  window.addEventListener(event, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(event, listener);
    window.removeEventListener("storage", listener);
  };
}

function snapshot() {
  try { return localStorage.getItem(key) ?? "off:25"; }
  catch { return "off:25"; }
}

export function useDevotionMusicPreferences() {
  const [enabled, level] = useSyncExternalStore(subscribe, snapshot, () => "off:25").split(":");
  const volume = Math.max(0, Math.min(100, Number(level) || 0));
  function save(on: boolean, next: number) {
    try {
      localStorage.setItem(key, `${on ? "on" : "off"}:${next}`);
      window.dispatchEvent(new Event(event));
    } catch { /* browser storage can be unavailable */ }
  }
  return { enabled: enabled === "on", volume, save };
}
