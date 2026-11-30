"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { messagingUi } from "@/lib/messaging-ui";
import { QUICK_CHAT_EMOJIS } from "@/lib/chat-utils";

type ChatMessageActionSheetProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  showQuickReactions?: boolean;
  onQuickReaction?: (emoji: string) => void;
};

export function ChatMessageActionSheet({
  open,
  onClose,
  children,
  showQuickReactions = false,
  onQuickReaction,
}: ChatMessageActionSheetProps) {
  const pressStartedInDialog = useRef(false);
  const backdropPress = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    pressStartedInDialog.current = false;
    backdropPress.current = false;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  function outsidePanel(panel: HTMLDialogElement, x: number, y: number) {
    const bounds = panel.getBoundingClientRect();
    return x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom;
  }

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-label="Message actions"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        pressStartedInDialog.current = true;
        backdropPress.current = event.target === event.currentTarget &&
          outsidePanel(event.currentTarget, event.clientX, event.clientY);
      }}
      onPointerCancel={() => { pressStartedInDialog.current = false; }}
      onClickCapture={(event) => {
        // A hold begins on a bubble, but its compatibility click can land in the new top layer.
        if (event.detail > 0 && !pressStartedInDialog.current) {
          event.preventDefault();
          event.stopPropagation();
        }
        pressStartedInDialog.current = false;
      }}
      onClick={(event) => {
        if (backdropPress.current && event.target === event.currentTarget &&
            outsidePanel(event.currentTarget, event.clientX, event.clientY)) onClose();
        backdropPress.current = false;
      }}
      className="fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 mt-auto w-[calc(100%-1.5rem)] max-w-md max-h-[75dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-0 bg-[var(--color-surface)] p-1.5 text-[var(--color-ink)] shadow-app-md backdrop:bg-night-900/40"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      {showQuickReactions && onQuickReaction ? (
        <div className={`${messagingUi.reactionBar} mx-auto mb-2 w-fit dark:bg-white/10`} role="toolbar" aria-label="Quick reactions">
          {QUICK_CHAT_EMOJIS.slice(0, 6).map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={messagingUi.reactionEmoji}
              onClick={() => {
                onClose();
                onQuickReaction(emoji);
              }}
              aria-label={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
      {children}
    </dialog>,
    document.body,
  );
}
