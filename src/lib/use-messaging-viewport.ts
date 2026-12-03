"use client";

import { useLayoutEffect, type RefObject } from "react";

/** One viewport source for an open conversation. Keyboard movement comes only from visualViewport. */
export function bindMessagingViewport(root: HTMLElement) {
  const viewport = window.visualViewport;

  function sync() {
    const height = viewport?.height ?? window.innerHeight;
    const top = viewport?.offsetTop ?? 0;
    const scale = viewport?.scale ?? 1;
    root.style.setProperty("--messaging-viewport-height", `${Math.round(height)}px`);
    root.style.setProperty("--messaging-viewport-top", `${Math.round(top)}px`);
    const keyboardOpen = scale === 1 && window.innerHeight - height > 80;
    root.toggleAttribute("data-keyboard", keyboardOpen);
  }

  sync();
  viewport?.addEventListener("resize", sync);
  viewport?.addEventListener("scroll", sync);
  return () => {
    viewport?.removeEventListener("resize", sync);
    viewport?.removeEventListener("scroll", sync);
    root.style.removeProperty("--messaging-viewport-height");
    root.style.removeProperty("--messaging-viewport-top");
    root.removeAttribute("data-keyboard");
  };
}

export function useMessagingViewport(ref: RefObject<HTMLElement | null>, active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    return bindMessagingViewport(root);
  }, [active, ref]);
}
