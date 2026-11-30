"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";

export const CHAT_LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 14;

const INTERACTIVE_SKIP =
  "a,button:not([data-chat-picture]),textarea,input,select,video,audio";

function shouldStartLongPress(target: EventTarget | null) {
  const element = target instanceof HTMLElement ? target : null;
  if (!element?.closest("[data-chat-bubble-surface]")) return false;
  if (element.closest(INTERACTIVE_SKIP)) return false;
  return true;
}

type UseChatBubbleLongPressOptions = {
  disabled?: boolean;
  onLongPress: () => void;
};

export function useChatBubbleLongPress({ disabled = false, onLongPress }: UseChatBubbleLongPressOptions) {
  const timerRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);
  const suppressClickRef = useRef(false);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function beginPress(clientX: number, clientY: number) {
    if (disabled) return;
    clearTimer();
    longPressFiredRef.current = false;
    suppressClickRef.current = false;
    originRef.current = { x: clientX, y: clientY };
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      longPressFiredRef.current = true;
      suppressClickRef.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(12);
      }
      onLongPress();
    }, CHAT_LONG_PRESS_MS);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (disabled || !shouldStartLongPress(event.target)) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    beginPress(event.clientX, event.clientY);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const origin = originRef.current;
    if (!origin || longPressFiredRef.current || timerRef.current === null) return;
    const distance = Math.hypot(event.clientX - origin.x, event.clientY - origin.y);
    if (distance > MOVE_TOLERANCE_PX) {
      clearTimer();
      originRef.current = null;
    }
  }

  function finishPress() {
    clearTimer();
    originRef.current = null;
  }

  function onContextMenu(event: React.MouseEvent<HTMLElement>) {
    if (disabled || !shouldStartLongPress(event.target)) return;
    event.preventDefault();
    clearTimer();
    suppressClickRef.current = true;
    onLongPress();
  }

  function consumeSuppressedClick(): boolean {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    return true;
  }

  return {
    suppressClickRef,
    longPressFiredRef,
    bubblePointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishPress,
      onPointerCancel: finishPress,
      onPointerLeave: finishPress,
      onContextMenu,
    },
    consumeSuppressedClick,
  };
}